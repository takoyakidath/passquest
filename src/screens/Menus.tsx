import { BY_ID, EXAMS, FIELDS, OFFICIAL_URL, QUESTIONS, type Field } from '../data'
import { ACHIEVEMENTS, currentStreak, examCleared, levelInfo, type GameState } from '../game'
import type { History, Session } from '../storage'
import { TERM_QUESTIONS } from '../typing'
import { pct, TopBar } from '../ui'
import { answeredCount, isFinished, sessionCorrect } from './Quiz'

export function Home(props: {
  history: History
  game: GameState
  session: Session | null
  reviewCount: number
  onResume: () => void
  onExams: () => void
  onFields: () => void
  onRandom: () => void
  onReview: () => void
  onRecall: () => void
  onCopy: () => void
  onAchievements: () => void
  onReset: () => void
}) {
  const { history, game, session, reviewCount } = props
  const records = Object.entries(history).filter(([id]) => BY_ID.has(id))
  const attempts = records.reduce((s, [, r]) => s + r.attempts, 0)
  const correct = records.reduce((s, [, r]) => s + r.correct, 0)
  const unfinished = session && !isFinished(session)
  const lv = levelInfo(game.xp)
  const streak = currentStreak(game)

  return (
    <main className="page">
      <header className="home-head">
        <h1>PassQuest</h1>
        <p className="sub">ITパスポート 公開問題 {QUESTIONS.length}問</p>
      </header>

      <section className="level-card" aria-label="レベル">
        <div className="level-top">
          <span className="level">
            <small>Lv</small> {lv.level}
          </span>
          <span className="streak">{streak > 0 ? `${streak}日連続` : '今日はまだ解いていません'}</span>
        </div>
        <div className="xp-bar" role="progressbar" aria-valuenow={lv.into} aria-valuemax={lv.need}>
          <div style={{ width: `${(lv.into / lv.need) * 100}%` }} />
        </div>
        <div className="level-meta">
          <span>次のレベルまで {lv.need - lv.into} XP</span>
          <span>累計 {game.xp} XP</span>
        </div>
      </section>

      {session && (
        <button className="resume" onClick={props.onResume}>
          <span className="resume-label">{unfinished ? '続きから' : '前回の結果'}</span>
          <span className="resume-title">{session.title}</span>
          <span className="resume-meta">
            {unfinished
              ? `${answeredCount(session)} / ${session.ids.length} 問 解答済み`
              : `${session.ids.length}問中 ${sessionCorrect(session)}問 正解`}
          </span>
        </button>
      )}

      <h2 className="section-title">4択で解く</h2>
      <section className="modes">
        <ModeButton title="年度別" desc="1回分を番号順に通しで" onClick={props.onExams} />
        <ModeButton title="分野別" desc="3分野から選ぶ" onClick={props.onFields} />
        <ModeButton title="ランダム10問" desc={`全${QUESTIONS.length}問から`} onClick={props.onRandom} />
        <ModeButton
          title="間違い復習"
          desc={reviewCount > 0 ? `間違えた ${reviewCount}問` : '間違えた問題はなし'}
          disabled={reviewCount === 0}
          onClick={props.onReview}
        />
      </section>

      <h2 className="section-title">タイピング</h2>
      <section className="modes">
        <ModeButton
          title="用語タイピング"
          desc={`問題文から用語を思い出して打つ（${TERM_QUESTIONS.length}問から10問）`}
          meta={game.best.recall > 0 ? `ベスト ${game.best.recall}点` : undefined}
          onClick={props.onRecall}
        />
        <ModeButton
          title="写して打つ"
          desc="表示された用語を60秒で打てるだけ"
          meta={game.best.copy > 0 ? `ベスト ${game.best.copy}文字` : undefined}
          onClick={props.onCopy}
        />
      </section>

      <button className="row achievements-row" onClick={props.onAchievements}>
        <span className="row-title">実績</span>
        <span className="row-meta">
          {game.unlocked.length} / {ACHIEVEMENTS.length} 解除 ・ 最大 {game.maxCombo} コンボ ・ 最長 {game.maxStreak}日連続
        </span>
      </button>

      <section className="stats">
        <h2>これまでの成績</h2>
        <div className="stat-row">
          <Stat label="解いた問題" value={`${records.length}`} unit={`/ ${QUESTIONS.length}`} />
          <Stat label="正答率" value={pct(correct, attempts)} unit={`${attempts}回中`} />
        </div>
        <table className="field-table">
          <tbody>
            {FIELDS.map((f) => {
              const rs = records.filter(([id]) => BY_ID.get(id)!.field === f)
              const a = rs.reduce((s, [, r]) => s + r.attempts, 0)
              const c = rs.reduce((s, [, r]) => s + r.correct, 0)
              return (
                <tr key={f}>
                  <th>{f}</th>
                  <td>{pct(c, a)}</td>
                  <td className="muted">{a}回</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <footer className="foot">
        <p>
          出典：IPA 情報処理推進機構「ITパスポート試験 公開問題」。問題文はOCRで起こしたもので、誤字を含むことがあります。
          <a href={OFFICIAL_URL} target="_blank" rel="noreferrer">
            公式の公開問題
          </a>
        </p>
        <button className="link danger" onClick={props.onReset}>
          記録をすべて消去
        </button>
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

function Stat(props: { label: string; value: string; unit?: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{props.label}</span>
      <span className="stat-value">
        {props.value}
        {props.unit && <small> {props.unit}</small>}
      </span>
    </div>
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
        図表の読み取りが必要な問題などを除いた収録分のみです（各回100問ではありません）。収録問題を全て1回以上正解するとクリアです。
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
              {unlocked.has(a.id) ? '★' : '☆'}
            </span>
            <span className="ach-title">{a.title}</span>
            <span className="ach-desc">{a.desc}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}
