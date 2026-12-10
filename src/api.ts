// PassQuest API（ロリポップの PHP + MySQL）とのやり取り。
// ログインは「Google でログイン」の ID トークンをサーバーで確認し、180日有効の合言葉（セッション）をもらう。
// 合言葉は端末に保存するので、アプリを開き直してもログインしたまま自動で同期できる。
import type { SyncData } from './sync'

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
const GIS_SRC = 'https://accounts.google.com/gsi/client?hl=ja'

const TOKEN_KEY = 'passquest-sync:token'
const USER_KEY = 'passquest-sync:user'
const QUEUE_KEY = 'passquest-sync:answers'
const STATS_KEY = 'passquest-sync:stats'

/** API とクライアントIDが設定されているときだけ、ログイン関係の機能を出す */
export const apiAvailable = !!API_BASE && !!CLIENT_ID

export type Account = { nickname: string; ranked: boolean }

export class ApiError extends Error {
  status: number
  body: unknown
  constructor(message: string, status: number, body: unknown) {
    super(message)
    this.status = status
    this.body = body
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export function loadAccount(): Account | null {
  try {
    const v = localStorage.getItem(USER_KEY)
    return v && getToken() ? (JSON.parse(v) as Account) : null
  } catch {
    return null
  }
}
function saveAccount(a: Account | null, token?: string) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  if (a) localStorage.setItem(USER_KEY, JSON.stringify(a))
  else {
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem(TOKEN_KEY)
  }
}

async function request<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  // ロリポップは Authorization ヘッダーを PHP に渡さないため、独自ヘッダーで送る
  if (auth && token) headers['X-PassQuest-Token'] = token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError('サーバーにつながりません（オフラインかもしれません）', 0, null)
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok) {
    if (res.status === 401 && auth && token) saveAccount(null)
    throw new ApiError(json?.error ?? `通信に失敗しました（${res.status}）`, res.status, json)
  }
  return json as T
}

/* ---------- Google ログイン ---------- */

type GoogleId = {
  initialize: (c: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: string }) => void
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void
  disableAutoSelect: () => void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

let gisLoading: Promise<void> | null = null
function loadGis(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gisLoading = null
      reject(new ApiError('Google のログインを読み込めませんでした（オフラインかもしれません）', 0, null))
    }
    document.head.appendChild(s)
  })
  return gisLoading
}

/** Google 公式の「Google でログイン」ボタンを el に描く。押されたら onCredential に ID トークンを渡す */
export async function renderGoogleButton(el: HTMLElement, onCredential: (credential: string) => void) {
  await loadGis()
  const id = window.google!.accounts.id
  id.initialize({ client_id: CLIENT_ID!, callback: (r) => r.credential && onCredential(r.credential) })
  id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', locale: 'ja', width: el.clientWidth || 320 })
}

export async function login(credential: string): Promise<Account> {
  const r = await request<{ token: string; user: Account }>('POST', '/auth/google', { credential }, false)
  saveAccount(r.user, r.token)
  return r.user
}

export async function logout() {
  await request('POST', '/auth/logout').catch(() => {})
  window.google?.accounts.id.disableAutoSelect()
  saveAccount(null)
}

export async function updateAccount(patch: Partial<Account>): Promise<Account> {
  const r = await request<{ user: Account }>('PATCH', '/me', patch)
  saveAccount(r.user)
  return r.user
}

export async function deleteAccount() {
  await request('DELETE', '/me')
  saveAccount(null)
}

/* ---------- 同期 ---------- */

export type Remote = { version: number; data: SyncData | null }

export const fetchSync = () => request<Remote>('GET', '/sync')

/** 書き込む。ほかの端末が先に書いていたら、最新の内容を Remote として投げ返す */
export async function pushSync(data: SyncData, version: number): Promise<number> {
  return (await request<{ version: number }>('PUT', '/sync', { version, data })).version
}

export const isConflict = (e: unknown): e is ApiError & { body: Remote } => e instanceof ApiError && e.status === 409

/* ---------- みんなの正答率 ---------- */

type Queued = { q: string; c: boolean }

/** 解答を（ログインしていなくても）ためておき、まとめて匿名で送る */
export function queueAnswer(q: string, c: boolean) {
  if (!API_BASE) return
  try {
    const list = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as Queued[]
    list.push({ q, c })
    localStorage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-500)))
  } catch {
    // 送れなくても学習には関係ない
  }
}

export async function flushAnswers() {
  if (!API_BASE || !navigator.onLine) return
  let list: Queued[]
  try {
    list = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as Queued[]
  } catch {
    list = []
  }
  while (list.length > 0) {
    const batch = list.slice(0, 50)
    await request('POST', '/answers', { answers: batch }, false)
    list = list.slice(batch.length)
    localStorage.setItem(QUEUE_KEY, JSON.stringify(list))
  }
}

export type QuestionStats = Record<string, [attempts: number, correct: number]>

/** 問題ごとのみんなの正答率。1日1回だけ取りに行き、端末に置いておく */
export async function loadQuestionStats(): Promise<QuestionStats> {
  try {
    const cached = JSON.parse(localStorage.getItem(STATS_KEY) ?? 'null') as { at: number; data: QuestionStats } | null
    if (cached && Date.now() - cached.at < 24 * 60 * 60 * 1000) return cached.data
    if (!API_BASE || !navigator.onLine) return cached?.data ?? {}
    const r = await request<{ questions: QuestionStats }>('GET', '/stats/questions?v=2', undefined, false)
    localStorage.setItem(STATS_KEY, JSON.stringify({ at: Date.now(), data: r.questions }))
    return r.questions
  } catch {
    return {}
  }
}

/* ---------- ランキング・報告 ---------- */

export type RankingKind = 'week' | 'total'
export type Ranking = {
  kind: RankingKind
  rows: { nickname: string; value: number; solved: number }[]
  me: { value: number; rank: number | null } | null
}

export const fetchRanking = (kind: RankingKind) => request<Ranking>('GET', `/ranking?kind=${kind}`)

export type ReportKind = 'question' | 'answer' | 'explanation' | 'other'
export const sendReport = (qid: string, kind: ReportKind, message: string) =>
  request('POST', '/reports', { qid, kind, message })
