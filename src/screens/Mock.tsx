import { useEffect, useState } from 'react'
import { explainSearchUrl } from '../choices'
import { BY_ID, CHOICE_LABELS } from '../data'
import { MOCK_LAYOUT, MOCK_MINUTES, PASS_FIELD, PASS_TOTAL, scoreMock, type MockSession } from '../mock'
import { ExternalLink, Icon, QuestionBody, TopBar } from '../ui'

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function MockIntro(props: { hasSaved: boolean; onStart: () => void; onResume: () => void; onBack: () => void }) {
  return (
    <main className="page">
      <TopBar title="模擬試験" onBack={props.onBack} />
      <section className="intro">
        <p>
          本番と同じ<strong>100問・{MOCK_MINUTES}分</strong>で解きます。分野の内訳も本番と同じです（ストラテジ系
          {MOCK_LAYOUT['ストラテジ系']}問・マネジメント系{MOCK_LAYOUT['マネジメント系']}問・テクノロジ系
          {MOCK_LAYOUT['テクノロジ系']}問）。
        </p>
        <ul className="small muted">
          <li>正誤は最後まで表示されません。解答はあとから変えられ、見直し用の旗も立てられます</li>
          <li>
            合格の目安：総合{PASS_TOTAL}点以上、かつ各分野{PASS_FIELD}点以上（1000点満点）。本番はIRT方式で採点されるため、正答率を換算した目安です
          </li>
          <li>途中で閉じても続きから再開できます。時間は閉じている間も進みます</li>
        </ul>
      </section>
      <div className="actions">
        {props.hasSaved && (
          <button className="primary" onClick={props.onResume}>
            受験中の模擬試験を再開
          </button>
        )}
        <button className={props.hasSaved ? 'secondary' : 'primary'} onClick={props.onStart}>
          {props.hasSaved ? '破棄して新しく始める' : '開始する'}
        </button>
      </div>
    </main>
  )
}

export function MockExam(props: {
  mock: MockSession
  onChange: (m: MockSession) => void
  onSubmit: () => void
  onQuit: () => void
}) {
  const { mock, onChange } = props
  const [now, setNow] = useState(() => Date.now())
  const [showMap, setShowMap] = useState(false)
  const q = BY_ID.get(mock.ids[mock.index])!
  const chosen = mock.answers[mock.index]
  const remaining = mock.endsAt - now
  const answeredN = mock.answers.filter((a) => a !== null).length

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const { onSubmit } = props
  useEffect(() => {
    if (remaining <= 0) onSubmit()
  }, [remaining, onSubmit])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [mock.index])

  const go = (index: number) => {
    onChange({ ...mock, index: Math.max(0, Math.min(mock.ids.length - 1, index)) })
    setShowMap(false)
  }
  const choose = (i: number) => {
    const answers = [...mock.answers]
    answers[mock.index] = answers[mock.index] === i ? null : i
    onChange({ ...mock, answers })
  }
  const toggleFlag = () => {
    const flags = [...mock.flags]
    flags[mock.index] = !flags[mock.index]
    onChange({ ...mock, flags })
  }
  const submit = () => {
    const left = mock.ids.length - answeredN
    const msg = left > 0 ? `未解答が${left}問あります。解答を終了して採点しますか？` : '解答を終了して採点しますか？'
    if (window.confirm(msg)) onSubmit()
  }

  return (
    <main className="page quiz">
      <header className="topbar">
        <button className="icon" onClick={props.onQuit} aria-label="中断してホームへ">
          <Icon name="close" />
        </button>
        <div className="progress-wrap">
          <div className="progress-text">
            <span>
              問{mock.index + 1} / {mock.ids.length}（解答 {answeredN}）
            </span>
            <span className={`mock-timer ${remaining < 10 * 60 * 1000 ? 'low' : ''}`}>残り {fmt(remaining)}</span>
          </div>
          <div className="progress">
            <div className="progress-bar" style={{ width: `${(answeredN / mock.ids.length) * 100}%` }} />
          </div>
        </div>
        <button
          className={`icon flag ${mock.flags[mock.index] ? 'on' : ''}`}
          onClick={toggleFlag}
          aria-pressed={mock.flags[mock.index]}
          aria-label="見直し用の旗"
        >
          <Icon name="flag" fill={mock.flags[mock.index]} />
        </button>
      </header>

      <QuestionBody q={q} />

      <ol className="choices">
        {q.choices.map((c, i) => (
          <li key={i}>
            <button className={`choice ${chosen === i ? 'selected' : ''}`} onClick={() => choose(i)} aria-pressed={chosen === i}>
              <span className="choice-label">{CHOICE_LABELS[i]}</span>
              <span className="choice-text">{c}</span>
            </button>
          </li>
        ))}
      </ol>

      {showMap && (
        <div className="sheet" role="dialog" aria-label="問題一覧">
          <div className="sheet-head">
            <strong>問題一覧</strong>
            <button className="icon" onClick={() => setShowMap(false)} aria-label="閉じる">
              <Icon name="close" />
            </button>
          </div>
          <div className="map-legend small muted">
            <span><span className="legend-box done" /> 解答済み</span>
            <span><span className="legend-box" /> 未解答</span>
            <span><Icon name="flag" fill className="legend-flag" /> 見直し</span>
          </div>
          <div className="map-grid">
            {mock.ids.map((id, i) => (
              <button
                key={id}
                className={`map-cell ${mock.answers[i] !== null ? 'done' : ''} ${i === mock.index ? 'current' : ''}`}
                onClick={() => go(i)}
                aria-label={`問${i + 1}${mock.answers[i] !== null ? ' 解答済み' : ' 未解答'}${mock.flags[i] ? ' 見直し' : ''}`}
              >
                {i + 1}
                {mock.flags[i] && <Icon name="flag" fill className="map-flag" />}
              </button>
            ))}
          </div>
          <button className="primary" onClick={submit}>
            解答を終了して採点
          </button>
        </div>
      )}

      <div className="bottom-bar mock-nav">
        <button className="secondary" disabled={mock.index === 0} onClick={() => go(mock.index - 1)}>
          前へ
        </button>
        <button className="secondary" onClick={() => setShowMap(true)}>
          一覧
        </button>
        {mock.index + 1 < mock.ids.length ? (
          <button className="primary" onClick={() => go(mock.index + 1)}>
            次へ
          </button>
        ) : (
          <button className="primary" onClick={submit}>
            採点
          </button>
        )}
      </div>
    </main>
  )
}

export function MockResult(props: { mock: Pick<MockSession, 'ids' | 'answers' | 'startedAt'>; onHome: () => void; onRetryWrong: (ids: string[]) => void }) {
  const s = scoreMock(props.mock)
  const wrong = props.mock.ids
    .map((id, i) => ({ q: BY_ID.get(id)!, a: props.mock.answers[i] }))
    .filter((r) => r.a !== r.q.answer)
  return (
    <main className="page">
      <TopBar title="模擬試験 結果" onBack={props.onHome} />
      <section className="score">
        <div className={`pass-badge ${s.pass ? 'ok' : 'ng'}`}>
          <Icon name={s.pass ? 'check_circle' : 'cancel'} fill />
          {s.pass ? '合格の目安に到達' : '合格の目安に届かず'}
        </div>
        <div className="score-big">
          {s.score}
          <small> / 1000点</small>
        </div>
        <div className="score-rate">
          {s.correct} / {s.total} 問正解
        </div>
      </section>
      <table className="field-table">
        <thead>
          <tr>
            <th>分野</th>
            <th>正解</th>
            <th>換算点</th>
            <th>基準</th>
          </tr>
        </thead>
        <tbody>
          {s.fields.map((f) => (
            <tr key={f.field}>
              <th>{f.field}</th>
              <td>
                {f.correct} / {f.total}
              </td>
              <td>{f.score}</td>
              <td className={f.pass ? 'ok-text' : 'ng-text'}><Icon name={f.pass ? 'check_circle' : 'cancel'} fill />
                {f.pass ? '300以上' : '300未満'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">
        合格基準（総合{PASS_TOTAL}点以上かつ各分野{PASS_FIELD}点以上）に正答率を当てはめた目安です。本番はIRT方式のため、実際の点数とは異なります。
      </p>
      {wrong.length > 0 && (
        <section className="wrong-list">
          <h2>間違えた・未解答の問題（{wrong.length}問）</h2>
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
                  正解：{CHOICE_LABELS[q.answer]} {q.choices[q.answer]}
                  <br />
                  <span className="muted">あなた：{a === null ? '未解答' : `${CHOICE_LABELS[a]} ${q.choices[a]}`}</span>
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
          <button className="primary" onClick={() => props.onRetryWrong(wrong.map((r) => r.q.id))}>
            間違えた{wrong.length}問を4択で解き直す
          </button>
        )}
        <button className="secondary" onClick={props.onHome}>
          ホームへ
        </button>
      </div>
    </main>
  )
}
