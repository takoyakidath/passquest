import { useEffect, useRef, useState } from 'react'
import { downloadBackup, restoreBackup } from '../backup'
import { OFFICIAL_URL } from '../data'
import { DAILY_GOALS, type Settings } from '../storage'
import { ExternalLink, Icon, TopBar } from '../ui'
import type { SyncStatus } from '../App'
import { renderGoogleButton, type Account } from '../api'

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

function AccountCard(props: {
  sync: SyncStatus
  onLogin: (credential: string) => void
  onSync: () => void
  onLogout: () => void
  onDelete: () => void
  onUpdate: (patch: Partial<Account>) => void
}) {
  const { sync } = props
  const buttonRef = useRef<HTMLDivElement>(null)
  const [nickname, setNickname] = useState(sync.account?.nickname ?? '')
  const [gisError, setGisError] = useState<string | null>(null)
  const { onLogin } = props
  const loggedIn = !!sync.account

  useEffect(() => {
    if (loggedIn || !buttonRef.current) return
    renderGoogleButton(buttonRef.current, onLogin).catch((e) =>
      setGisError(e instanceof Error ? e.message : 'Google のログインを読み込めませんでした'),
    )
  }, [loggedIn, onLogin])

  return (
    <section className="card" aria-busy={sync.busy}>
      <div className="card-head">
        <h2>アカウントと同期</h2>
      </div>
      {!sync.account ? (
        <>
          <p className="small muted">
            Google でログインすると、学習記録（解いた問題・経験値・実績・しおり）をサーバーに保存し、スマホとパソコンで自動で同期します。ランキングにも参加できます。Google から受け取るのは、あなたを見分けるための番号だけです（名前やメールアドレスは保存しません）。
          </p>
          <div ref={buttonRef} className="google-button" />
          {sync.busy && <p className="small">ログインしています…</p>}
        </>
      ) : (
        <>
          <p className="small sync-state">
            <Icon name="cloud_done" fill />
            {sync.busy ? '同期しています…' : sync.lastAt ? `最後の同期：${formatTime(sync.lastAt)}` : 'ログインしています'}
          </p>
          <form
            className="nickname-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (nickname.trim() !== sync.account?.nickname) props.onUpdate({ nickname })
            }}
          >
            <label className="setting-label" htmlFor="nickname">
              ニックネーム（ランキングに出る名前）
            </label>
            <div className="nickname-row">
              <input
                id="nickname"
                className="typing-input"
                value={nickname}
                maxLength={16}
                onChange={(e) => setNickname(e.target.value)}
              />
              <button className="secondary" type="submit" disabled={nickname.trim() === '' || nickname.trim() === sync.account.nickname}>
                変更
              </button>
            </div>
          </form>
          <label className="setting toggle">
            <span>
              <span className="setting-label">ランキングに参加する</span>
              <span className="small muted">ニックネームと、今週の正解数・累計の経験値が表示されます</span>
            </span>
            <input type="checkbox" checked={sync.account.ranked} onChange={(e) => props.onUpdate({ ranked: e.target.checked })} />
          </label>
          <div className="typing-sub">
            <button className="secondary" onClick={props.onSync} disabled={sync.busy}>
              今すぐ同期
            </button>
            <button className="secondary" onClick={props.onLogout} disabled={sync.busy}>
              ログアウト
            </button>
          </div>
          <p className="small muted">アプリを開いたとき、ホームに戻ったときに自動で同期します。</p>
          <button className="link danger-link small" onClick={props.onDelete}>
            アカウントを削除
          </button>
        </>
      )}
      {(sync.error || gisError) && (
        <div className="nl-alert nl-alert-danger" role="alert">
          <Icon name="error" fill />
          <p>{sync.error ?? gisError}</p>
        </div>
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
  onLogin: (credential: string) => void
  onSync: () => void
  onLogout: () => void
  onDeleteAccount: () => void
  onUpdateAccount: (patch: Partial<Account>) => void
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

      {props.sync.available && (
        <AccountCard
          key={props.sync.account?.nickname ?? 'guest'}
          sync={props.sync}
          onLogin={props.onLogin}
          onSync={props.onSync}
          onLogout={props.onLogout}
          onDelete={props.onDeleteAccount}
          onUpdate={props.onUpdateAccount}
        />
      )}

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
          問題は IPA（情報処理推進機構）が公開している「ITパスポート試験 公開問題」です。問題冊子から文字認識で起こし、公式の正解と照合しています。誤字を含むことがあります。図は問題冊子から切り出したものです。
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
