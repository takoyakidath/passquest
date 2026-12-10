<?php
// PassQuest API（PHP 8.3 + MySQL）。
// ・Google ログイン（ID トークンを確認し、180日有効の独自セッションを発行）
// ・学習記録の同期（端末側で 3-way マージし、version で上書き事故を防ぐ）
// ・みんなの正答率、ランキング、誤りの報告
declare(strict_types=1);

date_default_timezone_set('Asia/Tokyo');

const SESSION_DAYS = 180;
const MAX_SYNC_BYTES = 1_000_000;
const QID_PATTERN = '/^(令和|平成)[^\s\-]{1,12}-\d{1,3}$/u';
const REPORT_KINDS = ['question', 'answer', 'explanation', 'other'];
// 1日に正解できる数の上限（これを超える記録はランキングでは上限で数える）
const MAX_DAILY_CORRECT = 300;

$config = require __DIR__ . '/config.php';

/* ---------- 共通 ---------- */

function respond(mixed $data, int $status = 200, bool $cache = false): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header($cache ? 'Cache-Control: public, max-age=600' : 'Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $status): never
{
    respond(['error' => $message], $status);
}

function input(): array
{
    $raw = file_get_contents('php://input', false, null, 0, MAX_SYNC_BYTES + 1000);
    if ($raw === false || $raw === '') return [];
    $data = json_decode($raw, true);
    if (!is_array($data)) fail('JSON の形が正しくありません', 400);
    return $data;
}

function db(): PDO
{
    global $config;
    static $pdo = null;
    return $pdo ??= new PDO(
        "mysql:host={$config['db_host']};" . (isset($config['db_port']) ? "port={$config['db_port']};" : '') . "dbname={$config['db_name']};charset=utf8mb4",
        $config['db_user'],
        $config['db_pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ],
    );
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

function cors(): void
{
    global $config;
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (in_array($origin, $config['allowed_origins'], true)) {
        header("Access-Control-Allow-Origin: $origin");
        header('Vary: Origin');
        header('Access-Control-Allow-Headers: Authorization, Content-Type, X-PassQuest-Token');
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Max-Age: 86400');
    }
}

/** 同じ IP からの書き込みを時間あたり limit 回までにする（IP はソルト付きハッシュで保存） */
function rate_limit(string $name, int $limit, int $amount = 1): void
{
    global $config;
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $hash = hash('sha256', $config['ip_salt'] . $ip);
    $bucket = $name . ':' . date('YmdH');
    q(
        'INSERT INTO pq_rate (ip_hash, bucket, count) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE count = count + VALUES(count)',
        [$hash, $bucket, $amount],
    );
    $count = (int) q('SELECT count FROM pq_rate WHERE ip_hash = ? AND bucket = ?', [$hash, $bucket])->fetchColumn();
    if ($count > $limit) fail('しばらく時間をおいてから試してください', 429);
    // 古い記録はときどき掃除する
    if (random_int(1, 200) === 1) q("DELETE FROM pq_rate WHERE bucket LIKE CONCAT(?, ':%') AND bucket < ?", [$name, $name . ':' . date('YmdH', time() - 86400)]);
}

/** 実在する問題ID（questions.json から作った qids.json） */
function known_qid(mixed $qid): bool
{
    static $set = null;
    if ($set === null) {
        $list = is_file(__DIR__ . '/qids.json') ? json_decode((string) file_get_contents(__DIR__ . '/qids.json'), true) : null;
        // 一覧が無い・壊れているときは、どの問題IDも受け付けない
        if (!is_array($list) || $list === []) error_log('[passquest-api] qids.json がありません');
        $set = is_array($list) ? array_flip($list) : [];
    }
    return is_string($qid) && preg_match(QID_PATTERN, $qid) === 1 && isset($set[$qid]);
}

/* ---------- ログイン ---------- */

function bearer(): ?string
{
    // ロリポップは Authorization ヘッダーを落とすので、アプリは X-PassQuest-Token で送る
    $custom = $_SERVER['HTTP_X_PASSQUEST_TOKEN'] ?? '';
    if (is_string($custom) && preg_match('/^[A-Za-z0-9_\-]{20,}$/', $custom)) return $custom;
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($h === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp($k, 'Authorization') === 0) $h = $v;
        }
    }
    return preg_match('/^Bearer\s+([A-Za-z0-9_\-]{20,})$/', $h, $m) ? $m[1] : null;
}

/** ログイン中なら利用者ID。使うたびに有効期限を延ばす（1日に1回まで） */
function current_user_id(): ?int
{
    $token = bearer();
    if ($token === null) return null;
    $row = q(
        'SELECT user_id, last_used_at FROM pq_sessions WHERE token_hash = ? AND expires_at > NOW()',
        [hash('sha256', $token)],
    )->fetch();
    if (!$row) return null;
    if (strtotime($row['last_used_at']) < time() - 86400) {
        q(
            'UPDATE pq_sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?',
            [now(), date('Y-m-d H:i:s', time() + SESSION_DAYS * 86400), hash('sha256', $token)],
        );
    }
    return (int) $row['user_id'];
}

function require_user(): int
{
    return current_user_id() ?? fail('ログインが必要です', 401);
}

function verify_google(string $idToken): array
{
    global $config;
    $ch = curl_init('https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($idToken));
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $t = is_string($res) ? json_decode($res, true) : null;
    $ok = $code === 200 && is_array($t)
        && ($t['aud'] ?? '') === $config['google_client_id']
        && in_array($t['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)
        && (int) ($t['exp'] ?? 0) > time()
        && !empty($t['sub']);
    if (!$ok) fail('Google アカウントを確認できませんでした', 401);
    return $t;
}

function user_json(int $id): array
{
    $u = q('SELECT nickname, ranked FROM pq_users WHERE id = ?', [$id])->fetch();
    if (!$u) fail('アカウントが見つかりません', 404);
    return ['nickname' => $u['nickname'], 'ranked' => (bool) $u['ranked']];
}

function clean_nickname(mixed $v): string
{
    $s = is_string($v) ? trim(preg_replace('/[\p{C}]/u', '', $v) ?? '') : '';
    $len = mb_strlen($s);
    if ($len < 1 || $len > 16) fail('ニックネームは1〜16文字にしてください', 400);
    return $s;
}

/* ---------- 同期 ---------- */

/** 記録から、ランキング用の数（経験値・今週の正解数・解いた問題数）を取り出す */
function sync_stats(array $data): array
{
    $game = is_array($data['game'] ?? null) ? $data['game'] : [];
    $daily = is_array($game['daily'] ?? null) ? $game['daily'] : [];
    // 直近7日（今日を含む）の日付だけを数え、1日あたりの上限をかける
    $from = date('Y-m-d', time() - 6 * 86400);
    $today = date('Y-m-d');
    $week = 0;
    foreach ($daily as $day => $v) {
        if (is_string($day) && $day >= $from && $day <= $today && is_array($v)) {
            $week += min(MAX_DAILY_CORRECT, max(0, (int) ($v['c'] ?? 0)));
        }
    }
    return [
        'xp' => max(0, (int) ($game['xp'] ?? 0)),
        'week' => $week,
        'solved' => is_array($data['history'] ?? null) ? count($data['history']) : 0,
    ];
}

function validate_sync(mixed $data): array
{
    if (
        !is_array($data)
        || !is_array($data['history'] ?? null)
        || !is_array($data['game'] ?? null)
        || !is_array($data['bookmarks'] ?? null)
    ) fail('記録の形が正しくありません', 400);
    return ['history' => $data['history'], 'game' => $data['game'], 'bookmarks' => array_values($data['bookmarks'])];
}

/* ---------- ルーティング ---------- */

cors();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
$path = '/' . trim(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/', '/');

try {
    switch ("$method $path") {
        case 'GET /':
            respond(['app' => 'passquest-api', 'ok' => true]);

        case 'GET /setup':
            if ($config['setup_key'] === '' || !hash_equals($config['setup_key'], (string) ($_GET['key'] ?? ''))) fail('not found', 404);
            foreach (array_filter(array_map('trim', explode(';', file_get_contents(__DIR__ . '/schema.sql')))) as $sql) {
                if (!str_starts_with(ltrim(preg_replace('/^--.*$/m', '', $sql)), 'CREATE')) continue;
                db()->exec($sql);
            }
            respond(['ok' => true]);

        case 'POST /auth/google':
            rate_limit('login', 30);
            $t = verify_google((string) (input()['credential'] ?? ''));
            q(
                'INSERT INTO pq_users (google_sub, nickname, created_at, updated_at) VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE updated_at = VALUES(updated_at)',
                [$t['sub'], '学習者' . random_int(1000, 9999), now(), now()],
            );
            $uid = (int) q('SELECT id FROM pq_users WHERE google_sub = ?', [$t['sub']])->fetchColumn();
            $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
            q(
                'INSERT INTO pq_sessions (token_hash, user_id, expires_at, last_used_at) VALUES (?, ?, ?, ?)',
                [hash('sha256', $token), $uid, date('Y-m-d H:i:s', time() + SESSION_DAYS * 86400), now()],
            );
            respond(['token' => $token, 'user' => user_json($uid)]);

        case 'POST /auth/logout':
            if ($token = bearer()) q('DELETE FROM pq_sessions WHERE token_hash = ?', [hash('sha256', $token)]);
            respond(['ok' => true]);

        case 'GET /me':
            respond(['user' => user_json(require_user())]);

        case 'PATCH /me':
            $uid = require_user();
            $in = input();
            if (array_key_exists('nickname', $in)) q('UPDATE pq_users SET nickname = ?, updated_at = ? WHERE id = ?', [clean_nickname($in['nickname']), now(), $uid]);
            if (array_key_exists('ranked', $in)) q('UPDATE pq_users SET ranked = ?, updated_at = ? WHERE id = ?', [$in['ranked'] ? 1 : 0, now(), $uid]);
            respond(['user' => user_json($uid)]);

        case 'DELETE /me':
            // アカウントと記録をすべて消す（報告は内容を残し、誰のものかだけ外す）
            $uid = require_user();
            q('DELETE FROM pq_sync WHERE user_id = ?', [$uid]);
            q('DELETE FROM pq_sessions WHERE user_id = ?', [$uid]);
            q('UPDATE pq_reports SET user_id = NULL WHERE user_id = ?', [$uid]);
            q('DELETE FROM pq_users WHERE id = ?', [$uid]);
            respond(['ok' => true]);

        case 'GET /sync':
            $row = q('SELECT data, version FROM pq_sync WHERE user_id = ?', [require_user()])->fetch();
            respond($row ? ['version' => (int) $row['version'], 'data' => json_decode($row['data'], true)] : ['version' => 0, 'data' => null]);

        case 'PUT /sync':
            $uid = require_user();
            $in = input();
            $data = validate_sync($in['data'] ?? null);
            $json = json_encode($data, JSON_UNESCAPED_UNICODE);
            if (strlen($json) > MAX_SYNC_BYTES) fail('記録が大きすぎます', 413);
            $base = (int) ($in['version'] ?? -1);
            $s = sync_stats($data);
            if ($base === 0) {
                $st = q(
                    'INSERT IGNORE INTO pq_sync (user_id, data, version, xp, week_correct, solved, updated_at) VALUES (?, ?, 1, ?, ?, ?, ?)',
                    [$uid, $json, $s['xp'], $s['week'], $s['solved'], now()],
                );
            } else {
                $st = q(
                    'UPDATE pq_sync SET data = ?, version = version + 1, xp = ?, week_correct = ?, solved = ?, updated_at = ? WHERE user_id = ? AND version = ?',
                    [$json, $s['xp'], $s['week'], $s['solved'], now(), $uid, $base],
                );
            }
            if ($st->rowCount() === 0) {
                // ほかの端末が先に書き込んでいた：最新を返し、端末側でマージし直してもらう
                $row = q('SELECT data, version FROM pq_sync WHERE user_id = ?', [$uid])->fetch();
                respond(['error' => 'conflict', 'version' => (int) ($row['version'] ?? 0), 'data' => $row ? json_decode($row['data'], true) : null], 409);
            }
            respond(['version' => $base + 1]);

        case 'POST /answers':
            $answers = input()['answers'] ?? null;
            if (!is_array($answers) || count($answers) > 50) fail('answers は50件まで', 400);
            $valid = array_values(array_filter(
                $answers,
                fn ($a) => is_array($a) && known_qid($a['q'] ?? null),
            ));
            if ($valid === []) respond(['ok' => true]);
            rate_limit('answers', 600, count($valid));
            $st = db()->prepare(
                'INSERT INTO pq_question_stats (qid, attempts, correct) VALUES (?, 1, ?)
                 ON DUPLICATE KEY UPDATE attempts = attempts + 1, correct = correct + VALUES(correct)',
            );
            foreach ($valid as $a) $st->execute([$a['q'], empty($a['c']) ? 0 : 1]);
            respond(['ok' => true]);

        case 'GET /stats/questions':
            // 誰でも読める公開データ。CDN にキャッシュされても CORS が効くよう、常に * を付ける
            header_remove('Access-Control-Allow-Origin');
            header_remove('Vary');
            header('Access-Control-Allow-Origin: *');
            $out = [];
            foreach (q('SELECT qid, attempts, correct FROM pq_question_stats')->fetchAll() as $r) {
                if (known_qid($r['qid'])) $out[$r['qid']] = [(int) $r['attempts'], (int) $r['correct']];
            }
            respond(['questions' => $out], 200, true);

        case 'GET /ranking':
            $kind = ($_GET['kind'] ?? 'week') === 'total' ? 'total' : 'week';
            $col = $kind === 'total' ? 's.xp' : 's.week_correct';
            // 今週の正解数は、1週間以内に同期した人だけを数える
            $fresh = $kind === 'week' ? 'AND s.updated_at >= NOW() - INTERVAL 7 DAY' : '';
            $rows = q(
                "SELECT u.nickname, $col AS value, s.solved FROM pq_sync s JOIN pq_users u ON u.id = s.user_id
                 WHERE u.ranked = 1 AND $col > 0 $fresh ORDER BY $col DESC, s.updated_at ASC LIMIT 30",
            )->fetchAll();
            $me = null;
            if ($uid = current_user_id()) {
                $mine = q("SELECT $col AS value, s.updated_at FROM pq_sync s WHERE s.user_id = ?", [$uid])->fetch();
                if ($mine) {
                    $value = (int) $mine['value'];
                    if ($kind === 'week' && strtotime($mine['updated_at']) < time() - 7 * 86400) $value = 0;
                    $ahead = (int) q(
                        "SELECT COUNT(*) FROM pq_sync s JOIN pq_users u ON u.id = s.user_id WHERE u.ranked = 1 AND $col > ? $fresh",
                        [$value],
                    )->fetchColumn();
                    $me = ['value' => $value, 'rank' => $value > 0 ? $ahead + 1 : null];
                }
            }
            respond([
                'kind' => $kind,
                'rows' => array_map(fn ($r) => ['nickname' => $r['nickname'], 'value' => (int) $r['value'], 'solved' => (int) $r['solved']], $rows),
                'me' => $me,
            ]);

        case 'POST /reports':
            $in = input();
            $qid = (string) ($in['qid'] ?? '');
            $kind = (string) ($in['kind'] ?? '');
            $message = trim((string) ($in['message'] ?? ''));
            if (!known_qid($qid) || !in_array($kind, REPORT_KINDS, true)) fail('報告の内容が正しくありません', 400);
            if (mb_strlen($message) > 500) fail('500文字以内で書いてください', 400);
            rate_limit('reports', 20);
            q('INSERT INTO pq_reports (qid, kind, message, user_id, created_at) VALUES (?, ?, ?, ?, ?)', [$qid, $kind, $message, current_user_id(), now()]);
            respond(['ok' => true]);

        default:
            fail('not found', 404);
    }
} catch (Throwable $e) {
    error_log('[passquest-api] ' . $e->getMessage());
    fail('サーバーでエラーが起きました', 500);
}
