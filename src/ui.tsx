import { useEffect } from 'react'
import { OFFICIAL_URL, type Question } from './data'

/** Material Symbols（Outlined）のアイコン。飾りなので読み上げない */
export function Icon(props: { name: string; fill?: boolean; className?: string }) {
  return (
    <span className={`nl-icon ${props.fill ? 'nl-icon-fill' : ''} ${props.className ?? ''}`} aria-hidden="true">
      {props.name}
    </span>
  )
}

/** 外部サイトへのリンク（印を付ける） */
export function ExternalLink(props: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a className={`ext-link ${props.className ?? ''}`} href={props.href} target="_blank" rel="noreferrer">
      {props.children}
      <Icon name="open_in_new" />
    </a>
  )
}

export const pct = (n: number, d: number) => (d === 0 ? '—' : `${Math.round((n / d) * 100)}%`)

export function TopBar(props: { title: string; onBack: () => void; backLabel?: string; children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <button className="icon" onClick={props.onBack} aria-label={props.backLabel ?? '戻る'}>
        <Icon name={props.backLabel ? 'close' : 'arrow_back'} />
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
        <div className="nl-alert nl-alert-warning figure-note" role="note">
          <Icon name="image" fill />
          <div>
            <strong className="nl-alert-label">図表あり</strong>
            この問題の図・表はデータに含まれていません。
            <ExternalLink href={OFFICIAL_URL}>公式の問題冊子（PDF）</ExternalLink>
            を参照してください。
          </div>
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
          <Icon name={t.startsWith('レベル') ? 'arrow_upward' : t.startsWith('今日の目標') ? 'check_circle' : t.includes('同期') ? 'cloud_done' : 'workspace_premium'} fill />
          {t}
        </div>
      ))}
    </div>
  )
}
