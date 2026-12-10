import { useCallback, useEffect, useMemo } from 'react'
import { choiceOrder, explainSearchUrl } from '../choices'
import { BY_ID, CHOICE_LABELS, FIELDS, shuffle } from '../data'
import type { Session } from '../storage'
import { Explanation, ExternalLink, GlobalRate, Icon, pct, QuestionBody, ReportButton, TopBar } from '../ui'

/** 「わからない」を選んだときの解答（不正解として記録し、復習に回す） */
export const DONT_KNOW = -1

export const isFinished = (s: Session) => s.answers.every((a) => a !== null)
export const answeredCount = (s: Session) => s.answers.filter((a) => a !== null).length
export const sessionCorrect = (s: Session) =>
  s.ids.filter((id, i) => s.answers[i] === BY_ID.get(id)!.answer).length

/** セッション内の最大連続正解数 */
function sessionMaxCombo(s: Session) {
  let best = 0
  let run = 0
  s.ids.forEach((id, i) => {
    if (s.answers[i] === null) return
    run = s.answers[i] === BY_ID.get(id)!.answer ? run + 1 : 0
    best = Math.max(best, run)
  })
  return best
}

export function Quiz(props: {
  session: Session
  shuffleChoices: boolean
  bookmarked: boolean
  onBookmark: () => void
  onAnswer: (choice: number) => void
  onNext: () => void
  onQuit: () => void
  /** みんなの正答率 [解答数, 正解数] */
  globalStat?: [number, number]
}) {
  const { session, onAnswer, onNext } = props
  const q = BY_ID.get(session.ids[session.index])!
  /** 表示順 → 元の選択肢番号 */
  const order = useMemo(
    () => choiceOrder(q.id, session.startedAt, props.shuffleChoices),
    [q.id, session.startedAt, props.shuffleChoices],
  )
  const label = (original: number) => CHOICE_LABELS[order.indexOf(original)]
  const chosen = session.answers[session.index]
  const answered = chosen !== null
  const isLast = session.index + 1 >= session.ids.length
  const gain = session.gains[session.index] ?? 0

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const n = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase())
      if (!answered && n >= 0 && e.key.length === 1) onAnswer(order[n])
      else if (!answered && (e.key === '0' || e.key === '?')) onAnswer(DONT_KNOW)
      else if (answered && (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ')) {
        e.preventDefault()
        onNext()
      }
    },
    [answered, onAnswer, onNext, order],
  )
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onKey])

  const progress = (answeredCount(session) / session.ids.length) * 100

  return (
    <main className="page quiz">
      <header className="topbar">
        <button className="icon" onClick={props.onQuit} aria-label="中断してホームへ">
          <Icon name="close" />
        </button>
        <div className="progress-wrap">
          <div className="progress-text">
            <span>
              {session.index + 1} / {session.ids.length}
            </span>
            {session.combo >= 2 && (
              <span key={session.combo} className="combo">
                {session.combo} コンボ
              </span>
            )}
          </div>
          <div className="progress">
            <div className="progress-bar" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <button
          className={`icon bookmark ${props.bookmarked ? 'on' : ''}`}
          onClick={props.onBookmark}
          aria-pressed={props.bookmarked}
          aria-label={props.bookmarked ? 'ブックマークを外す' : 'ブックマークする'}
        >
          <Icon name="bookmark" fill={props.bookmarked} />
        </button>
      </header>

      <QuestionBody q={q} />

      <ol className="choices">
        {order.map((i, pos) => {
          let state = ''
          if (answered) {
            if (i === q.answer) state = 'correct'
            else if (i === chosen) state = 'wrong'
            else state = 'dim'
          }
          return (
            <li key={i}>
              <button className={`choice ${state}`} disabled={answered} onClick={() => onAnswer(i)}>
                <span className="choice-label">{CHOICE_LABELS[pos]}</span>
                <span className="choice-text">{q.choices[i]}</span>
                {state === 'correct' && <Icon name="check_circle" fill className="choice-mark" />}
                {state === 'wrong' && <Icon name="cancel" fill className="choice-mark" />}
              </button>
            </li>
          )
        })}
      </ol>

      {!answered && (
        <button className="dont-know" onClick={() => onAnswer(DONT_KNOW)}>
          <Icon name="help" />
          わからない（正解を見る）
        </button>
      )}

      {answered && (
        <div className={`verdict ${chosen === q.answer ? 'ok' : 'ng'}`} role="status">
          <div className="verdict-head">
            <strong>
              <Icon name={chosen === q.answer ? 'check_circle' : chosen === DONT_KNOW ? 'help' : 'cancel'} fill />
              {chosen === q.answer ? '正解' : chosen === DONT_KNOW ? 'わからない' : '不正解'}
            </strong>
            <span className="xp-gain">+{gain} XP</span>
          </div>
          <GlobalRate stat={props.globalStat} />
          <span>
            正解は「{label(q.answer)}」
            {chosen !== q.answer && chosen !== DONT_KNOW && `（あなたの解答：${label(chosen)}）`}
            {chosen === DONT_KNOW && '。間違い復習と今日の復習に入れました'}
          </span>
          <Explanation
            qid={q.id}
            fallback={
              <>
                <span className="muted small">
                  解説は未収録です。
                  <ExternalLink href={explainSearchUrl(q.exam, q.no)}>解説を検索</ExternalLink>
                </span>
                <ReportButton qid={q.id} />
              </>
            }
          />
        </div>
      )}

      <div className="bottom-bar">
        <button className="primary" disabled={!answered} onClick={onNext}>
          {answered ? (isLast ? '結果を見る' : '次の問題へ') : '選択肢を選んでください'}
        </button>
      </div>
    </main>
  )
}

export function Result(props: { session: Session; onRetry: (ids: string[]) => void; onHome: () => void }) {
  const { session } = props
  const rows = session.ids.map((id, i) => ({ q: BY_ID.get(id)!, a: session.answers[i] }))
  const done = rows.filter((r) => r.a !== null)
  const ok = done.filter((r) => r.a === r.q.answer)
  const wrong = done.filter((r) => r.a !== r.q.answer)
  const xp = session.gains.reduce((s, g) => s + g, 0)

  return (
    <main className="page">
      <TopBar title="結果" onBack={props.onHome} />
      <section className="score">
        <div className="score-title">{session.title}</div>
        <div className="score-big">
          {ok.length}
          <small> / {done.length}問</small>
        </div>
        <div className="score-rate">正答率 {pct(ok.length, done.length)}</div>
        <div className="score-sub">
          <span>獲得 {xp} XP</span>
          <span>最大 {sessionMaxCombo(session)} コンボ</span>
        </div>
      </section>

      <table className="field-table">
        <thead>
          <tr>
            <th>分野</th>
            <th>正解</th>
            <th>正答率</th>
          </tr>
        </thead>
        <tbody>
          {FIELDS.map((f) => {
            const d = done.filter((r) => r.q.field === f)
            if (d.length === 0) return null
            const c = d.filter((r) => r.a === r.q.answer).length
            return (
              <tr key={f}>
                <th>{f}</th>
                <td>
                  {c} / {d.length}
                </td>
                <td>{pct(c, d.length)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {wrong.length > 0 && (
        <section className="wrong-list">
          <h2>間違えた問題（{wrong.length}問）</h2>
          <ul>
            {wrong.map(({ q, a }) => (
              <li key={q.id}>
                <div className="q-meta">
                  <span>
                    {q.exam} 問{q.no}
                  </span>
                  <span className="tag">{q.field}</span>
                </div>
                <p className="wrong-q">{q.question}</p>
                <p className="small">
                  正解：{q.choices[q.answer]}
                  <br />
                  <span className="muted">あなた：{a === DONT_KNOW ? 'わからない' : q.choices[a!]}</span>
                </p>
                <ExternalLink className="small" href={explainSearchUrl(q.exam, q.no)}>
                  解説を検索
                </ExternalLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        {wrong.length > 0 && (
          <button className="primary" onClick={() => props.onRetry(shuffle(wrong.map((r) => r.q.id)))}>
            間違えた{wrong.length}問を解き直す
          </button>
        )}
        <button className="secondary" onClick={props.onHome}>
          ホームへ
        </button>
      </div>
    </main>
  )
}
