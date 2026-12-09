import { useEffect } from 'react'
import { OFFICIAL_URL, type Question } from './data'

export const pct = (n: number, d: number) => (d === 0 ? '—' : `${Math.round((n / d) * 100)}%`)

export function TopBar(props: { title: string; onBack: () => void; backLabel?: string; children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <button className="icon" onClick={props.onBack} aria-label={props.backLabel ?? '戻る'}>
        {props.backLabel ? '×' : '‹'}
      </button>
      <h1>{props.title}</h1>
      {props.children && <div className="topbar-extra">{props.children}</div>}
    </header>
  )
}

export function QuestionBody({ q }: { q: Question }) {
  return (
    <section className="question">
      <div className="q-meta">
        <span>
          {q.exam} 問{q.no}
        </span>
        <span className="tag">{q.field}</span>
      </div>
      {q.hasFigure && (
        <div className="figure-note">
          この問題には図・表があります。図表はデータに含まれていないため、
          <a href={OFFICIAL_URL} target="_blank" rel="noreferrer">
            公式の問題冊子（PDF）
          </a>
          を参照してください。
        </div>
      )}
      <p className="q-text">{q.question}</p>
    </section>
  )
}

/** 画面上部に数秒だけ出る通知（実績解除・レベルアップ） */
export function Toasts(props: { items: string[]; onDone: () => void }) {
  const { items, onDone } = props
  useEffect(() => {
    if (items.length === 0) return
    const t = setTimeout(onDone, 3200)
    return () => clearTimeout(t)
  }, [items, onDone])
  if (items.length === 0) return null
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t, i) => (
        <div key={`${t}-${i}`} className="toast">
          {t}
        </div>
      ))}
    </div>
  )
}
