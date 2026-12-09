import { useState } from 'react'
import { BY_ID, EXAMS, FIELDS, QUESTIONS } from '../data'
import { recentDays, type GameState } from '../game'
import { MAX_BOX, type History } from '../storage'
import { Icon, pct, TopBar } from '../ui'

const DAYS = 14

const shortDay = (day: string) => {
  const [, m, d] = day.split('-').map(Number)
  return `${m}/${d}`
}

/** 日ごとの解答数（1系列の棒グラフ）。棒をタップすると値を表示 */
function DailyChart({ game }: { game: GameState }) {
  const days = recentDays(game, DAYS)
  const max = Math.max(5, ...days.map((d) => d.n))
  const [sel, setSel] = useState(days.length - 1)
  const cur = days[sel]
  const total = days.reduce((s, d) => s + d.n, 0)
  return (
    <section className="card">
      <div className="card-head">
        <h2>直近{DAYS}日の解答数</h2>
        <span className="muted small">合計 {total}問</span>
      </div>
      <div className="chart-readout" aria-live="polite">
        <strong>{shortDay(cur.day)}</strong> {cur.n}問
        {cur.n > 0 && <span className="muted">（正解 {cur.c}・{pct(cur.c, cur.n)}）</span>}
      </div>
      <div className="bar-chart" role="list" aria-label={`直近${DAYS}日の解答数`}>
        {days.map((d, i) => (
          <button
            key={d.day}
            role="listitem"
            className={`bar-col ${i === sel ? 'sel' : ''}`}
            onClick={() => setSel(i)}
            onMouseEnter={() => setSel(i)}
            aria-label={`${shortDay(d.day)} ${d.n}問 正解${d.c}`}
          >
            <span className="bar" style={{ height: `${(d.n / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="bar-axis muted small">
        <span>{shortDay(days[0].day)}</span>
        <span>今日</span>
      </div>
    </section>
  )
}

/** 分野・年度ごとの正答率（横棒） */
function RateBars(props: { title: string; rows: { label: string; c: number; a: number; sub?: string }[] }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{props.title}</h2>
      </div>
      <table className="rate-table">
        <tbody>
          {props.rows.map((r) => (
            <tr key={r.label}>
              <th>{r.label}</th>
              <td className="rate-cell">
                <span className="rate-track">
                  <span className="rate-fill" style={{ width: r.a ? `${(r.c / r.a) * 100}%` : 0 }} />
                </span>
              </td>
              <td className="rate-num">{pct(r.c, r.a)}</td>
              {r.sub !== undefined && <td className="muted small rate-sub">{r.sub}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function Stats(props: { history: History; game: GameState; onBack: () => void }) {
  const { history, game } = props
  const records = Object.entries(history).filter(([id]) => BY_ID.has(id))
  const attempts = records.reduce((s, [, r]) => s + r.attempts, 0)
  const correct = records.reduce((s, [, r]) => s + r.correct, 0)
  const mastered = records.filter(([, r]) => (r.box ?? 0) >= 3).length

  const fieldRows = FIELDS.map((f) => {
    const rs = records.filter(([id]) => BY_ID.get(id)!.field === f)
    return {
      label: f,
      c: rs.reduce((s, [, r]) => s + r.correct, 0),
      a: rs.reduce((s, [, r]) => s + r.attempts, 0),
    }
  })
  const weakest = fieldRows.filter((r) => r.a >= 10).sort((x, y) => x.c / x.a - y.c / y.a)[0]

  const examRows = EXAMS.map((exam) => {
    const qs = QUESTIONS.filter((q) => q.exam === exam)
    const ok = qs.filter((q) => (history[q.id]?.correct ?? 0) > 0).length
    return { label: exam, c: ok, a: qs.length, sub: `${ok}/${qs.length}` }
  })

  return (
    <main className="page">
      <TopBar title="学習記録" onBack={props.onBack} />

      <div className="stat-row">
        <div className="stat">
          <span className="stat-label">解いた問題</span>
          <span className="stat-value">
            {records.length}
            <small> / {QUESTIONS.length}</small>
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">正答率</span>
          <span className="stat-value">
            {pct(correct, attempts)}
            <small> {attempts}回中</small>
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">定着した問題</span>
          <span className="stat-value">
            {mastered}
            <small> 問</small>
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">模擬試験</span>
          <span className="stat-value">
            {game.mocks.length > 0 ? game.mocks[game.mocks.length - 1].score : '—'}
            <small> {game.mocks.length > 0 ? '点（前回）' : '未受験'}</small>
          </span>
        </div>
      </div>

      {weakest && (
        <div className="nl-alert advice">
          <Icon name="lightbulb" fill />
          <p>
            いちばん正答率が低いのは<strong>{weakest.label}</strong>（{pct(weakest.c, weakest.a)}
            ）です。分野別モードで重点的に解くのがおすすめです。
          </p>
        </div>
      )}

      <DailyChart game={game} />
      <RateBars title="分野別の正答率" rows={fieldRows} />
      <RateBars title="年度別の正解済み" rows={examRows} />

      {game.mocks.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>模擬試験の記録</h2>
          </div>
          <table className="field-table plain">
            <tbody>
              {[...game.mocks]
                .reverse()
                .slice(0, 10)
                .map((m) => (
                  <tr key={m.at}>
                    <th>{new Date(m.at).toLocaleDateString('ja-JP')}</th>
                    <td>{m.score}点</td>
                    <td>
                      {m.correct}/{m.total}
                    </td>
                    <td className={m.pass ? 'ok-text' : 'ng-text'}>{m.pass ? '目安到達' : '未達'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}

      <p className="note">
        「定着した問題」は、続けて3回以上正解し、次の復習まで8日以上あいた問題です（最長{MAX_BOX + 1}段階）。
      </p>
    </main>
  )
}
