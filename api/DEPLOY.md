# PassQuest API 公開手順（ロリポップ PHP 8.3 + MySQL）

## いまの状態（2026-12-09）

| 項目 | 状態 |
|---|---|
| サブドメイン `passquest-api.pkopko.jp` → 公開フォルダ `web/passquest-api` | 作成済み |
| PHP 8.3 | 設定済み |
| DNS（Cloudflare `pkopko.jp`）A `passquest-api` → ロリポップのサーバーの IP、プロキシなし | 追加済み |
| `web/passquest-api/.htaccess`, `index.php` | アップロード済み |
| `web/passquest-api-private/.htaccess`, `schema.sql` | アップロード済み |
| `web/passquest-api-private/app.php` | **古い版がある。最新の `api/private/app.php` で上書きする** |
| `web/passquest-api-private/qids.json` | **未アップロード**（`api/private/qids.json`） |
| MySQL データベース | **未作成** |
| `web/passquest-api-private/config.php` | **未作成** |
| SSL（無料独自SSL） | **未設定**（DNS 反映後に申請） |
| テーブル作成（`/setup`） | **未実行** |
| アプリ（Vercel）の本番反映・コミット | **未実施** |

フォルダの配置（FTP/SFTP のホームから見たパス）:

```
web/
  passquest-api/            ← 公開フォルダ（サブドメインの docroot）
    .htaccess               ← すべて index.php へ。Authorization ヘッダーを PHP に渡す
    index.php               ← ../passquest-api-private/app.php を読むだけ
  passquest-api-private/    ← Web から読めない（Require all denied）
    .htaccess
    app.php                 ← API 本体
    schema.sql              ← テーブル定義
    qids.json               ← 実在する問題IDの一覧
    config.php              ← ★これから作る（Git に入れない）
```

ソースはリポジトリの `api/public/`（→ `web/passquest-api/`）と `api/private/`（→ `web/passquest-api-private/`）。
**`api/private/config.php` は手元テスト用（127.0.0.1 の root）なので、絶対にアップロードしない。**

---

## 手順

### 1. MySQL データベースを作る（ロリポップのユーザー専用ページ）

1. https://user.lolipop.jp/ にログイン
2. 「サーバーの管理・設定」→「データベース」→「作成する」
3. 作成するサーバー：既定のまま／データベース名：`passquest`／パスワード：任意（強いもの）
4. 作成後、一覧の「パスワード確認する」を開き、次の4つを控える
   - サーバー（例 `mysql327.phy.lolipop.lan`）
   - データベース名（例 `LAA1234567-passquest`）
   - ユーザー名（例 `LAA1234567`）
   - パスワード

### 1.5 最新の API をアップロードする

`api/private/app.php` と `api/private/qids.json` を `web/passquest-api-private/` にアップロードする（`app.php` は上書き）。

### 2. 鍵を2つ作る（手元のターミナル）

```sh
openssl rand -hex 32   # setup_key 用
openssl rand -hex 32   # ip_salt 用
```

### 3. `web/passquest-api-private/config.php` を作る

下の内容の `★` を、手順1・2の値に置き換えてアップロードする（FTP か、ロリポップの「ロリポップ！FTP」で新規ファイル作成）。

```php
<?php
return [
    'db_host' => '★サーバー（mysqlXXX.phy.lolipop.lan）',
    'db_name' => '★データベース名（LAA0000000-passquest）',
    'db_user' => '★ユーザー名（LAA0000000）',
    'db_pass' => '★パスワード',
    'google_client_id' => '712442131388-qmj64628veci2i5u3erqn91k6gnrh0f0.apps.googleusercontent.com',
    'allowed_origins' => [
        'https://passquest-gray.vercel.app',
        'http://localhost:5173',
        'http://localhost:4317',
    ],
    'setup_key' => '★手順2の1つ目',
    'ip_salt' => '★手順2の2つ目',
];
```

パーミッションは 600（または 400）にする。

### 4. SSL を設定する

ユーザー専用ページ「セキュリティ」→「独自SSL証明書導入」→「独自SSL（無料）」で `passquest-api.pkopko.jp` にチェックして申請。
（DNS 反映前だと `a_record_not_lolipop` で失敗する。`dig +short passquest-api.pkopko.jp` がロリポップのサーバーの IP（ユーザー専用ページの「サーバーの情報」で確認）を返してから行う。発行まで数分〜1時間ほど）

### 5. テーブルを作る

ブラウザで開く（`★` は setup_key）:

```
https://passquest-api.pkopko.jp/setup?key=★
```

`{"ok":true}` が出れば成功。何度実行しても安全。

### 6. 動作確認

```sh
curl -s https://passquest-api.pkopko.jp/                  # {"app":"passquest-api","ok":true}
curl -s https://passquest-api.pkopko.jp/stats/questions   # {"questions":{}} か {"questions":[]}
curl -s "https://passquest-api.pkopko.jp/ranking?kind=week"  # {"kind":"week","rows":[],"me":null}
curl -s -o /dev/null -w "%{http_code}\n" https://passquest-api.pkopko.jp/../passquest-api-private/config.php  # 404 など（中身が見えないこと）
curl -sI -H "Origin: https://passquest-gray.vercel.app" https://passquest-api.pkopko.jp/ | grep -i access-control-allow-origin
```

`サーバーでエラーが起きました`（500）なら、DB の値の打ち間違いが多い。ロリポップの「アクセスログ」/ PHP エラーログで `[passquest-api]` を探す。

### 7. アプリを本番に出す（リポジトリ）

`.env` に `VITE_API_BASE=https://passquest-api.pkopko.jp` は入れてある。

```sh
pnpm test --run && pnpm build
git add -A && git commit -m "学習記録をサーバー（ロリポップ）で同期し、ランキング・みんなの正答率・誤り報告を追加"
git push
vercel deploy --prod --yes
```

（`api/private/config.php` は `.gitignore` 済み。`git status` に出ないことを確認してからコミット）

### 8. 本番で確かめる

https://passquest-gray.vercel.app/ で：

1. 設定 →「Google でログイン」→ アカウントを選ぶ →「最後の同期：…」が出る
2. 問題を数問解いてホームに戻る → 同期アイコンが回って止まる
3. 別の端末（またはシークレットウィンドウ）で同じアカウントにログイン → 記録が同じになる
4. 設定で「ランキングに参加する」をオン → ホーム「ランキング」に自分が出る
5. 問題の答え合わせ画面の「誤りを報告」→ 送信 →「報告を受け付けました」
6. 誤り報告は DB の `pq_reports` テーブルで読む（phpMyAdmin：ユーザー専用ページ「データベース」→「操作する」）

---

## API 一覧（参考）

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/` | 生存確認 |
| GET | `/setup?key=` | テーブル作成 |
| POST | `/auth/google` `{credential}` | Google の ID トークンを確認し `{token, user}` を返す（180日） |
| POST | `/auth/logout` | セッション削除 |
| GET / PATCH / DELETE | `/me` | アカウント取得 / ニックネーム・ランキング参加の変更 / 削除 |
| GET / PUT | `/sync` | 記録の取得 / 保存（`version` が違えば 409 と最新を返す） |
| POST | `/answers` `{answers:[{q,c}]}` | みんなの正答率用（匿名・50件まで） |
| GET | `/stats/questions` | 問題ごとの `[解答数, 正解数]` |
| GET | `/ranking?kind=week\|total` | 上位30人と自分の順位 |
| POST | `/reports` `{qid, kind, message}` | 誤り報告 |

保存するのは Google の `sub`（番号）だけで、名前・メールアドレスは保存しない（`public/privacy.html` に記載済み）。

## セキュリティ指摘（2026-12-09）

- 対応済み：レート制限の掃除が、別の種類の記録まで消していた。
- 対応済み：問題IDを実在する一覧（`api/private/qids.json`、`questions.json` から生成）と照合する。`/stats/questions` も一覧の問題だけ返す。
- 一部対応：今週の正解数は、直近7日〜今日の日付だけを数え、1日300問までにする。経験値はまだ端末の値を信じているため、改ざんすれば水増しできる（ランキングは遊び用と割り切る）。

問題を追加したら `qids.json` を作り直してアップロードする：

```sh
python3 -c "import json; d=json.load(open('questions.json')); json.dump(sorted(f\"{q['exam']}-{q['no']}\" for q in d), open('api/private/qids.json','w'), ensure_ascii=False)"
```

## ハマりどころ（2026-12-10）

- **ロリポップは `Authorization` ヘッダーを PHP に渡さない**（.htaccess の書き換えや `getallheaders()` でも見えない）。そのためアプリはログイントークンを `X-PassQuest-Token` ヘッダーで送る。
- `passquest-api.pkopko.jp` は Cloudflare のプロキシ経由。公開データ（`/stats/questions`）は Cloudflare とロリポップの両方にキャッシュされるので、レスポンスを変えたら URL の `?v=` を上げる。
- アプリのドメインを増やしたら、(1) サーバーの `config.php` の `allowed_origins`、(2) Google Cloud の OAuth クライアントの「承認済みの JavaScript 生成元」の両方に足す。今は `passquest-gray.vercel.app` と `passquest.pkopko.jp`。

## まだ手を付けていないこと

- AI 作成の解説（図のない527問）。`questions.json` は変えず、別ファイル（例 `src/explanations.json`）に置き、「AI作成のため誤りを含む可能性あり」と表示して「誤りを報告」（kind=`explanation`）を付ける予定。
