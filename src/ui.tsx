import { useEffect, useState } from 'react'
import { apiAvailable, sendReport, type ReportKind } from './api'
import { type Figure, type Question } from './data'
import { splitListItems } from './text'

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
      <p className="q-text">{splitListItems(q.question)}</p>
      {q.figure && <QuestionFigure figure={q.figure} />}
      {q.supplement && <pre className="q-supplement">{q.supplement}</pre>}
    </section>
  )
}

/** 問題冊子から切り出した図。タップすると原寸で開く */
function QuestionFigure({ figure }: { figure: Figure }) {
  const url = `/figures/${figure.src}`
  return (
    <figure className="q-figure">
      <a href={url} target="_blank" rel="noreferrer" aria-label="図を原寸で開く">
        <img
          src={url}
          width={figure.w}
          height={figure.h}
          loading="lazy"
          decoding="async"
          alt="問題の図（IPA 公開問題の問題冊子より）"
        />
      </a>
    </figure>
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

const REPORT_KINDS: { value: ReportKind; label: string }[] = [
  { value: 'question', label: '問題文・選択肢の誤字' },
  { value: 'answer', label: '正解が違う' },
  { value: 'explanation', label: '解説の誤り' },
  { value: 'other', label: 'その他' },
]

/** 問題の誤りを報告する。押すと下からフォームが出る */
export function ReportButton({ qid, defaultKind = 'question' }: { qid: string; defaultKind?: ReportKind }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<ReportKind>(defaultKind)
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done' | string>('idle')
  if (!apiAvailable) return null
  const send = async () => {
    setState('sending')
    try {
      await sendReport(qid, kind, message)
      setState('done')
      setMessage('')
    } catch (e) {
      setState(e instanceof Error ? e.message : '送れませんでした')
    }
  }
  const close = () => {
    setOpen(false)
    setState('idle')
  }
  return (
    <>
      <button type="button" className="link small report-link" onClick={() => setOpen(true)}>
        誤りを報告
      </button>
      {open && (
        <>
          <div className="scrim" onClick={close} />
          <div className="sheet report-sheet" role="dialog" aria-label="誤りを報告">
            <div className="sheet-head">
              <strong>誤りを報告</strong>
              <button className="icon" onClick={close} aria-label="閉じる">
                <Icon name="close" />
              </button>
            </div>
            {state === 'done' ? (
              <div className="nl-alert report-done" role="status">
                <Icon name="check_circle" fill />
                <p>報告を受け付けました。ありがとうございます。</p>
              </div>
            ) : (
              <>
                <fieldset className="report-kinds">
                  <legend className="small muted">どこが違いますか</legend>
                  {REPORT_KINDS.map((k) => (
                    <label key={k.value} className="report-kind">
                      <input type="radio" name="kind" checked={kind === k.value} onChange={() => setKind(k.value)} />
                      {k.label}
                    </label>
                  ))}
                </fieldset>
                <label className="small muted" htmlFor="report-message">
                  くわしく（任意・500文字まで）
                </label>
                <textarea
                  id="report-message"
                  className="typing-input report-message"
                  rows={3}
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                {state !== 'idle' && state !== 'sending' && (
                  <div className="nl-alert nl-alert-danger" role="alert">
                    <Icon name="error" fill />
                    <p>{state}</p>
                  </div>
                )}
                <button className="primary wide-primary" onClick={send} disabled={state === 'sending'}>
                  {state === 'sending' ? '送信中…' : '送信する'}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </>
  )
}

/** みんなの正答率（5人以上が解いた問題だけ） */
export function GlobalRate({ stat }: { stat?: [number, number] }) {
  if (!stat || stat[0] < 5) return null
  return (
    <span className="global-rate">
      みんなの正答率 {Math.round((stat[1] / stat[0]) * 100)}%（{stat[0]}回答）
    </span>
  )
}

/** AI が書いた解説（別ファイル。初めて使うときに読み込む） */
let explanations: Record<string, string> | null = null
let loading: Promise<Record<string, string>> | null = null
const loadExplanations = () =>
  (loading ??= import('./explanations.json').then((m) => (explanations = m.default as Record<string, string>)))

export function useExplanation(qid: string): string | null | undefined {
  const [, setLoaded] = useState(!!explanations)
  useEffect(() => {
    if (!explanations) loadExplanations().then(() => setLoaded(true), () => {})
  }, [])
  // undefined：読み込み中、null：この問題には解説がない
  return explanations ? (explanations[qid] ?? null) : undefined
}

/** 解説。AI 作成であることをはっきり示し、誤りを報告できるようにする */
export function Explanation({ qid, fallback }: { qid: string; fallback: React.ReactNode }) {
  const text = useExplanation(qid)
  if (text === undefined) return null
  if (text === null) return <>{fallback}</>
  return (
    <section className="explanation" aria-label="解説">
      <h3 className="explanation-head">
        <Icon name="lightbulb" fill />
        解説
        <span className="tag">AI作成</span>
      </h3>
      <p className="explanation-text">{text}</p>
      <p className="small muted explanation-note">
        AI が作成したため、誤りを含む可能性があります。
        <ReportButton qid={qid} defaultKind="explanation" />
      </p>
    </section>
  )
}

/** 結果画面の一覧用。解説があれば折りたたみで見せ、なければ検索リンクを出す */
export function ReviewExplanation({ qid, searchUrl }: { qid: string; searchUrl: string }) {
  const text = useExplanation(qid)
  if (text === undefined) return null
  if (text === null)
    return (
      <ExternalLink className="small" href={searchUrl}>
        解説を検索
      </ExternalLink>
    )
  return (
    <details className="review-expl">
      <summary>
        <Icon name="lightbulb" fill />
        解説を見る
        <span className="tag">AI作成</span>
      </summary>
      <Explanation qid={qid} fallback={null} />
    </details>
  )
}
