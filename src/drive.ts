// Google ドライブとのやり取り。サーバーを持たず、ブラウザから直接 Drive API を呼ぶ。
// 保存先は「アプリ専用の隠しフォルダ（appDataFolder）」で、利用者のほかのファイルには触れない。
// ログインは Google Identity Services のトークン方式（アクセストークンは約1時間で切れる）。
import type { SyncData, SyncFile } from './sync'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const FILE_NAME = 'passquest-sync.json'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

/** クライアントIDが設定されているときだけ同期機能を出す */
export const driveAvailable = !!CLIENT_ID

type TokenResponse = { access_token?: string; expires_in?: number; error?: string }
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void }
type GoogleOAuth = {
  initTokenClient: (c: {
    client_id: string
    scope: string
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type?: string; message?: string }) => void
  }) => TokenClient
  revoke: (token: string, done?: () => void) => void
}
declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth } }
  }
}

let token: { value: string; expiresAt: number } | null = null
let gisLoading: Promise<void> | null = null

/** Google のログイン用スクリプトを読み込む。ボタンを押す前に読んでおくと、ポップアップが止められにくい */
export function preloadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gisLoading = null
      reject(new Error('Google のログイン画面を読み込めませんでした（オフラインかもしれません）'))
    }
    document.head.appendChild(s)
  })
  return gisLoading
}

export const hasToken = () => !!token && token.expiresAt - 60_000 > Date.now()

/** アクセストークンを得る。interactive なら必要に応じて Google のログイン画面を出す */
export async function getToken(interactive: boolean): Promise<string> {
  if (hasToken()) return token!.value
  if (!interactive) throw new Error('Google にログインしていません')
  if (!CLIENT_ID) throw new Error('同期の設定がされていません')
  await preloadGis()
  const oauth = window.google!.accounts.oauth2
  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (!r.access_token) return reject(new Error('Google へのログインができませんでした'))
        token = { value: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 }
        resolve(r.access_token)
      },
      error_callback: (e) =>
        reject(new Error(e.type === 'popup_closed' ? 'ログインが取り消されました' : 'Google へのログインができませんでした')),
    })
    client.requestAccessToken()
  })
}

export function signOut() {
  if (token) window.google?.accounts.oauth2.revoke(token.value)
  token = null
}

async function api(url: string, init: RequestInit = {}): Promise<Response> {
  const t = await getToken(false)
  const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${t}` } })
  if (res.status === 401) {
    token = null
    throw new Error('Google のログインが切れました。もう一度同期してください')
  }
  if (!res.ok) throw new Error(`Google ドライブとの通信に失敗しました（${res.status}）`)
  return res
}

/** ドライブにある同期ファイルを読む。まだなければ null */
export async function downloadSync(): Promise<{ fileId: string; data: SyncData } | null> {
  const q = encodeURIComponent(`name='${FILE_NAME}'`)
  const list = await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)`)
  const files = ((await list.json()) as { files: { id: string }[] }).files
  if (files.length === 0) return null
  const fileId = files[0].id
  const body = (await (await api(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`)).json()) as SyncFile
  if (body.app !== 'passquest-sync' || !body.data) throw new Error('ドライブの同期ファイルが壊れています')
  return { fileId, data: body.data }
}

/** 同期ファイルを書き込む（なければ作る） */
export async function uploadSync(data: SyncData, fileId: string | null) {
  const file: SyncFile = { app: 'passquest-sync', version: 1, updatedAt: new Date().toISOString(), data }
  const json = JSON.stringify(file)
  if (fileId) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: json,
    })
    return
  }
  const boundary = `passquest${Math.random().toString(36).slice(2)}`
  const meta = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] })
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`
  await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
}
