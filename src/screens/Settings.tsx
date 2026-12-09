import { useEffect, useRef, useState } from 'react'
import { downloadBackup, restoreBackup } from '../backup'
import { OFFICIAL_URL } from '../data'
import { DAILY_GOALS, type Settings } from '../storage'
import { ExternalLink, Icon, TopBar } from '../ui'
import type { SyncStatus } from '../App'

function Segmented<T extends string>(props: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="setting">
      <span className="setting-label">{props.label}</span>
      <div className="segmented" role="radiogroup" aria-label={props.label}>
        {props.options.map((o) => (
          <button
            key={o.value}
            role="radio"
            aria-checked={props.value === o.value}
            className={props.value === o.value ? 'on' : ''}
            onClick={() => props.onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const formatTime = (t: number) =>
  new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function SyncCard(props: { sync: SyncStatus; onSync: () => void; onDisconnect: () => void }) {
  const { sync } = props
  return (
    <section className="card" aria-busy={sync.busy}>
      <div className="card-head">
        <h2>Google ドライブと同期</h2>
      </div>
      <p className="small muted">
        学習記録（解いた問題・経験値・実績・しおり）を、あなたの Google ドライブのアプリ専用の場所に保存し、スマホとパソコンで同じ記録を使えます。ドライブのほかのファイルは見ません。
      </p>
      {sync.connected && (
        <p className="small sync-state">
          <Icon name="cloud_done" fill />
          {sync.busy ? '同期しています…' : sync.lastAt ? `最後の同期：${formatTime(sync.lastAt)}` : 'つながっています'}
        </p>
      )}
      {sync.error && (
        <div className="nl-alert nl-alert-danger" role="alert">
          <Icon name="error" fill />
          <p>{sync.error}</p>
        </div>
      )}
      {sync.connected ? (
        <div className="typing-sub">
          <button className="secondary" onClick={props.onSync} disabled={sync.busy}>
            今すぐ同期
          </button>
          <button className="secondary" onClick={props.onDisconnect} disabled={sync.busy}>
            接続を解除
          </button>
        </div>
      ) : (
        <button className="secondary wide" onClick={props.onSync} disabled={sync.busy}>
          {sync.busy ? 'つないでいます…' : 'Google アカウントでつなぐ'}
        </button>
      )}
      {sync.connected && (
        <p className="small muted">ログイン中は、問題を解き終えてホームに戻るたびに自動で同期します。アプリを開き直したら、ホームの同期ボタンを押してください。</p>
      )}
    </section>
  )
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

export function SettingsScreen(props: {
  settings: Settings
  onChange: (s: Settings) => void
  onReset: () => void
  onBack: () => void
  sync: SyncStatus
  onSync: () => void
  onDisconnect: () => void
}) {
  const { settings, onChange } = props
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null))
  }, [])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const n = restoreBackup(await file.text())
      setMessage(`${n}件の記録を読み込みました。再読み込みします…`)
      setTimeout(() => location.reload(), 800)
    } catch (e) {
      setMessage(`読み込めませんでした：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return (
    <main className="page">
      <TopBar title="設定" onBack={props.onBack} />

      <section className="card">
        <Segmented
          label="テーマ"
          value={settings.theme}
          options={[
            { value: 'auto', label: '端末に合わせる' },
            { value: 'light', label: 'ライト' },
            { value: 'dark', label: 'ダーク' },
          ]}
          onChange={(theme) => onChange({ ...settings, theme })}
        />
        <Segmented
          label="文字の大きさ"
          value={settings.fontSize}
          options={[
            { value: 's', label: '小' },
            { value: 'm', label: '中' },
            { value: 'l', label: '大' },
          ]}
          onChange={(fontSize) => onChange({ ...settings, fontSize })}
        />
        <Segmented
          label="1日の目標"
          value={String(settings.dailyGoal)}
          options={DAILY_GOALS.map((n) => ({ value: String(n), label: n === 0 ? 'なし' : `${n}問` }))}
          onChange={(v) => onChange({ ...settings, dailyGoal: Number(v) })}
        />
        <label className="setting toggle">
          <span>
            <span className="setting-label">選択肢を並べ替える</span>
            <span className="setting-desc">選択肢の位置で答えを覚えてしまうのを防ぎます（模擬試験は本番どおりの並び）</span>
          </span>
          <input
            type="checkbox"
            checked={settings.shuffleChoices}
            onChange={(e) => onChange({ ...settings, shuffleChoices: e.target.checked })}
          />
        </label>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>ホーム画面に追加（オフラインで使う）</h2>
        </div>
        {isStandalone() ? (
          <p className="small">アプリとしてインストール済みです。電波のない場所でも使えます。</p>
        ) : isIOS() ? (
          <p className="small">
            Safari の共有ボタンから「ホーム画面に追加」を選ぶと、アプリとして起動でき、電波がなくても使えます。ホーム画面から使うと、記録も消えにくくなります。
          </p>
        ) : (
          <p className="small">
            ブラウザのメニューから「アプリをインストール」または「ホーム画面に追加」を選ぶと、アプリとして起動でき、オフラインでも使えます。
          </p>
        )}
        {persisted !== null && (
          <p className="small muted">記録の保護：{persisted ? 'ブラウザが自動で消さない設定になっています' : 'ブラウザの判断で消える可能性があります。ときどきバックアップしてください'}</p>
        )}
      </section>

      {props.sync.available && <SyncCard sync={props.sync} onSync={props.onSync} onDisconnect={props.onDisconnect} />}

      <section className="card">
        <div className="card-head">
          <h2>バックアップ</h2>
        </div>
        <p className="small muted">
          記録はこの端末のブラウザにだけ保存されています。機種変更のときや、念のための控えにファイルで書き出せます。
        </p>
        <div className="typing-sub">
          <button className="secondary" onClick={downloadBackup}>
            書き出す
          </button>
          <button className="secondary" onClick={() => fileRef.current?.click()}>
            読み込む
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        {message && <p className="small">{message}</p>}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>このアプリについて</h2>
        </div>
        <p className="small">
          問題は IPA（情報処理推進機構）が公開している「ITパスポート試験 公開問題」です。問題冊子からOCRで起こしたため、誤字を含むことがあります。図表はデータに含まれていません。
          <ExternalLink href={OFFICIAL_URL}>公式の公開問題</ExternalLink>
          {' ・ '}
          <a href="/privacy.html">プライバシーポリシー</a>
        </p>
        <p className="small muted">
          バージョン：{new Date(__APP_BUILD__).toLocaleString('ja-JP')}（新しい版は自動で取り込まれます）
        </p>
        <button className="link danger" onClick={props.onReset}>
          記録をすべて消去
        </button>
      </section>
    </main>
  )
}
