import { useMemo, useState } from 'react'
import { EXAMS, FIELDS, OFFICIAL_URL, QUESTIONS, type Field } from '../data'
import { ACHIEVEMENTS, currentStreak, dayKey, examCleared, levelInfo, type GameState } from '../game'
import type { History, Session } from '../storage'
import { ExternalLink, Icon, TopBar } from '../ui'
import { answeredCount, isFinished } from './Quiz'
import type { SyncStatus } from '../App'

/** 今日の目標（解いた問題数）の進み具合 */
function DailyGoal({ done, goal }: { done: number; goal: number }) {
  const reached = done >= goal
  return (
    <div className="daily-goal">
      <div className="daily-goal-head">
        <span className="daily-goal-label">
          {reached ? <Icon name="check_circle" fill className="goal-done" /> : <Icon name="flag" />}
          {reached ? '今日の目標を達成' : '今日の目標'}
        </span>
        <span className="daily-goal-count">
          {done} / {goal}問
        </span>
      </div>
      <div
        className="goal-bar"
        role="progressbar"
        aria-label="今日の目標"
        aria-valuenow={Math.min(done, goal)}
        aria-valuemax={goal}
      >
        <div style={{ width: `${Math.min(1, done / goal) * 100}%` }} />
      </div>
    </div>
  )
}

export function Home(props: {
  game: GameState
  session: Session | null
  counts: { review: number; due: number; unseen: number; bookmarks: number }
  hasMock: boolean
  dailyGoal: number
  sync: SyncStatus
  onSync: () => void
  onResume: () => void
  onExams: () => void
  onFields: () => void
  onRandom: () => void
  onReview: () => void
  onDue: () => void
  onUnseen: () => void
  onBookmarks: () => void
  onMock: () => void
  onRecall: () => void
  onCopy: () => void
  onSearch: () => void
  onStats: () => void
  onRanking: () => void
  onAchievements: () => void
  onSettings: () => void
}) {
  const { game, session, counts } = props
  const unfinished = session && !isFinished(session)
  const lv = levelInfo(game.xp)
  const streak = currentStreak(game)
  const today = game.daily[dayKey()]

  return (
    <main className="page">
      <header className="home-head">
        <div>
          <h1>PassQuest</h1>
          <p className="sub">ITパスポート 公開問題 {QUESTIONS.length}問</p>
        </div>
        <div className="home-actions">
          {props.sync.available && props.sync.account && (
            <button
              className={`icon ${props.sync.busy ? 'spinning' : ''} ${props.sync.error ? 'sync-error' : ''}`}
              onClick={props.onSync}
              disabled={props.sync.busy}
              aria-label={props.sync.busy ? '同期中' : props.sync.error ? '同期できませんでした。もう一度同期する' : '記録を同期する'}
              title={props.sync.error ?? undefined}
            >
              <Icon name={props.sync.error ? 'sync_problem' : 'sync'} />
            </button>
          )}
          <button className="icon" onClick={props.onSettings} aria-label="設定">
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <section className="level-card" aria-label="レベル">
        <div className="level-top">
          <span className="level">
            <small>Lv</small> {lv.level}
          </span>
          <span className="streak">
            {streak > 0 && <Icon name="local_fire_department" fill />}
            {streak > 0 ? `${streak}日連続` : '今日はまだ解いていません'}
          </span>
        </div>
        <div className="xp-bar" role="progressbar" aria-valuenow={lv.into} aria-valuemax={lv.need}>
          <div style={{ width: `${(lv.into / lv.need) * 100}%` }} />
        </div>
        <div className="level-meta">
          <span>次のレベルまで {lv.need - lv.into} XP</span>
          {props.dailyGoal === 0 && <span>今日 {today?.n ?? 0}問</span>}
        </div>
        {props.dailyGoal > 0 && <DailyGoal done={today?.n ?? 0} goal={props.dailyGoal} />}
      </section>

      {session && unfinished && (
        <button className="resume" onClick={props.onResume}>
          <span className="resume-label">続きから</span>
          <span className="resume-title">{session.title}</span>
          <span className="resume-meta">
            {answeredCount(session)} / {session.ids.length} 問 解答済み
          </span>
        </button>
      )}
      {!unfinished && counts.unseen === QUESTIONS.length && (
        <button className="resume" onClick={props.onRandom}>
          <span className="resume-label">はじめての方へ</span>
          <span className="resume-title">まずは10問、気軽に解いてみる</span>
          <span className="resume-meta">選ぶとすぐ正解が分かります。間違えた問題は自動で復習に回ります</span>
        </button>
      )}
      {!unfinished && counts.due > 0 && (
        <button className="resume" onClick={props.onDue}>
          <span className="resume-label">今日の復習</span>
          <span className="resume-title">{counts.due}問 が復習のタイミングです</span>
          <span className="resume-meta">間をあけて解き直すと記憶に残りやすくなります</span>
        </button>
      )}

      <h2 className="section-title">4択で解く</h2>
      <section className="modes">
        <ModeButton title="年度別" desc="1回分を番号順に通しで" onClick={props.onExams} />
        <ModeButton title="分野別" desc="3分野から選ぶ" onClick={props.onFields} />
        <ModeButton title="ランダム10問" desc={`全${QUESTIONS.length}問から`} onClick={props.onRandom} />
        <ModeButton
          title="未解答から10問"
          desc={counts.unseen > 0 ? `まだ解いていない ${counts.unseen}問` : '全問解答済み'}
          disabled={counts.unseen === 0}
          onClick={props.onUnseen}
        />
        <ModeButton
          title="今日の復習"
          desc={counts.due > 0 ? `復習日が来た ${counts.due}問` : '今日の復習は完了'}
          disabled={counts.due === 0}
          onClick={props.onDue}
        />
        <ModeButton
          title="間違い復習"
          desc={counts.review > 0 ? `直近で間違えた ${counts.review}問` : '間違えた問題はなし'}
          disabled={counts.review === 0}
          onClick={props.onReview}
        />
        <ModeButton
          title="ブックマーク"
          desc={counts.bookmarks > 0 ? `保存した ${counts.bookmarks}問` : '問題画面のしおりで保存'}
          disabled={counts.bookmarks === 0}
          onClick={props.onBookmarks}
        />
        <ModeButton
          title="模擬試験"
          desc="本番形式 100問・120分"
          meta={props.hasMock ? '受験中' : game.mocks.length > 0 ? `前回 ${game.mocks[game.mocks.length - 1].score}点` : undefined}
          onClick={props.onMock}
        />
      </section>

      <h2 className="section-title">タイピング</h2>
      <section className="modes">
        <ModeButton
          title="用語タイピング"
          desc="問題文から用語を思い出して打つ"
          meta={game.best.recall > 0 ? `ベスト ${game.best.recall}点` : undefined}
          onClick={props.onRecall}
        />
        <ModeButton
          title="写して打つ"
          desc="用語を60秒で打てるだけ"
          meta={game.best.copy > 0 ? `ベスト ${game.best.copy}文字` : undefined}
          onClick={props.onCopy}
        />
      </section>

      <ul className="list menu-list">
        <li>
          <button className="row" onClick={props.onStats}>
            <span className="row-title">学習記録</span>
            <span className="row-meta">日ごとの解答数・分野別の正答率・模擬試験の記録</span>
          </button>
        </li>
        {props.sync.available && (
          <li>
            <button className="row" onClick={props.onRanking}>
              <span className="row-title">ランキング</span>
              <span className="row-meta">今週の正解数・累計経験値で、ほかの人と競う</span>
            </button>
          </li>
        )}
        <li>
          <button className="row" onClick={props.onAchievements}>
            <span className="row-title">実績</span>
            <span className="row-meta">
              {game.unlocked.length} / {ACHIEVEMENTS.length} 解除 ・ 最大 {game.maxCombo} コンボ ・ 最長 {game.maxStreak}日連続
            </span>
          </button>
        </li>
        <li>
          <button className="row" onClick={props.onSearch}>
            <span className="row-title">問題を探す</span>
            <span className="row-meta">用語や言葉で問題文・選択肢を検索</span>
          </button>
        </li>
      </ul>

      <footer className="foot">
        <p>
          出典：IPA 情報処理推進機構「ITパスポート試験 公開問題」。問題文は問題冊子を文字認識で起こし、公式の解答と照合したものです。誤字に気づいたら、解答後の「誤りを報告」から教えてください。解説は AI が作成しています。
          <ExternalLink href={OFFICIAL_URL}>公式の公開問題</ExternalLink>
        </p>
      </footer>
    </main>
  )
}

function ModeButton(props: { title: string; desc: string; meta?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button className="mode" disabled={props.disabled} onClick={props.onClick}>
      <span className="mode-title">{props.title}</span>
      <span className="mode-desc">{props.desc}</span>
      {props.meta && <span className="mode-meta">{props.meta}</span>}
    </button>
  )
}

export function ExamList(props: { history: History; onBack: () => void; onPick: (exam: string) => void }) {
  return (
    <main className="page">
      <TopBar title="年度別" onBack={props.onBack} />
      <ul className="list">
        {EXAMS.map((exam) => {
          const qs = QUESTIONS.filter((q) => q.exam === exam)
          const done = qs.filter((q) => props.history[q.id]).length
          const ok = qs.filter((q) => (props.history[q.id]?.correct ?? 0) > 0).length
          const cleared = examCleared(props.history, exam)
          return (
            <li key={exam}>
              <button className="row" onClick={() => props.onPick(exam)}>
                <span className="row-title">
                  {exam}
                  {cleared && <span className="badge">クリア</span>}
                </span>
                <span className="row-meta">
                  {qs.length}問{done > 0 && ` ・ 解答済み ${done} ・ 正解済み ${ok}`}
                </span>
                {done > 0 && (
                  <span className="mini-bar">
                    <span style={{ width: `${(ok / qs.length) * 100}%` }} />
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="note">
        各回100問を収録しています。全て1回以上正解するとクリアです。
      </p>
    </main>
  )
}

export function FieldList(props: {
  history: History
  onBack: () => void
  onPick: (field: Field, count: number | null) => void
}) {
  return (
    <main className="page">
      <TopBar title="分野別" onBack={props.onBack} />
      <ul className="list">
        {FIELDS.map((f) => {
          const qs = QUESTIONS.filter((q) => q.field === f)
          const done = qs.filter((q) => props.history[q.id]).length
          return (
            <li key={f} className="field-card">
              <div className="row-title">{f}</div>
              <div className="row-meta">
                {qs.length}問 ・ 解答済み {done}
              </div>
              <div className="count-buttons">
                <button onClick={() => props.onPick(f, 10)}>10問</button>
                <button onClick={() => props.onPick(f, 20)}>20問</button>
                <button onClick={() => props.onPick(f, null)}>全{qs.length}問</button>
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}

export function Achievements(props: { game: GameState; onBack: () => void }) {
  const unlocked = new Set(props.game.unlocked)
  return (
    <main className="page">
      <TopBar title={`実績 ${unlocked.size} / ${ACHIEVEMENTS.length}`} onBack={props.onBack} />
      <ul className="achievements">
        {ACHIEVEMENTS.map((a) => (
          <li key={a.id} className={unlocked.has(a.id) ? 'got' : 'locked'}>
            <span className="ach-mark" aria-hidden>
              <Icon name={unlocked.has(a.id) ? 'workspace_premium' : 'lock'} fill={unlocked.has(a.id)} />
            </span>
            <span className="ach-title">{a.title}</span>
            <span className="ach-desc">{a.desc}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}

export function Search(props: { history: History; bookmarks: string[]; onBack: () => void; onStart: (title: string, ids: string[]) => void }) {
  const [query, setQuery] = useState('')
  const hits = useMemo(() => {
    const words = query
      .normalize('NFKC')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
    if (words.length === 0) return []
    return QUESTIONS.filter((q) => {
      const text = `${q.question} ${q.choices.join(' ')}`.normalize('NFKC').toLowerCase()
      return words.every((w) => text.includes(w))
    })
  }, [query])
  const shown = hits.slice(0, 50)
  return (
    <main className="page">
      <TopBar title="問題を探す" onBack={props.onBack} />
      <div className="search-field">
        <Icon name="search" className="search-icon" />
        <input
          className="typing-input"
          type="search"
          value={query}
          autoFocus
          placeholder="例：ディープラーニング、RPA、ISMS"
          aria-label="検索する言葉"
          onChange={(e) => setQuery(e.target.value)}
        />
        {query !== '' && (
          <button type="button" className="icon search-clear" aria-label="入力を消す" onClick={() => setQuery('')}>
            <Icon name="close" />
          </button>
        )}
      </div>
      {query.trim() !== '' && hits.length > 0 && (
        <div className="search-head">
          <span className="muted small">{hits.length}問 見つかりました{hits.length > 50 && '（先頭50問を表示）'}</span>
          {hits.length > 0 && (
            <button className="link" onClick={() => props.onStart(`検索：${query.trim()}`, hits.map((q) => q.id))}>
              この{hits.length}問を解く
            </button>
          )}
        </div>
      )}
      {query.trim() !== '' && hits.length === 0 && (
        <div className="empty-message">
          <Icon name="search_off" className="empty-icon" />
          <p className="empty-title">見つかりませんでした</p>
          <p className="empty-text">言葉を短くするか、別の言い方（略語・カタカナなど）で探してください。</p>
        </div>
      )}
      <ul className="list search-list">
        {shown.map((q) => {
          const r = props.history[q.id]
          return (
            <li key={q.id}>
              <button className="row" onClick={() => props.onStart(`${q.exam} 問${q.no}`, [q.id])}>
                <span className="row-meta">
                  {q.exam} 問{q.no} ・ {q.field}
                  {props.bookmarks.includes(q.id) && ' ・ 保存済み'}
                  {r && (r.lastCorrect ? ' ・ 前回 正解' : ' ・ 前回 不正解')}
                </span>
                <span className="search-q">{q.question}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
