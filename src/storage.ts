// localStorage への保存。回答履歴、解いている途中のセッション、ブックマーク、設定を持つ。
// 「間違えた問題」は、履歴のうち直近の回答が不正解だった問題とする
// （どのモードでも、次に正解すれば復習リストから外れる）。
// 「今日の復習」は間隔反復（ライトナー方式）：正解するたびに次の復習までの間隔が延び、
// 間違えると翌日に戻る。

export const KEY_PREFIX = 'passquest:'
const HISTORY_KEY = 'passquest:v1:history'
const SESSION_KEY = 'passquest:v1:session'
const BOOKMARK_KEY = 'passquest:v1:bookmarks'
const SETTINGS_KEY = 'passquest:v1:settings'

export type QuestionRecord = {
  attempts: number
  correct: number
  lastCorrect: boolean
  lastAt: number
  /** 間隔反復の段階（0〜5）。古い記録にはない */
  box?: number
  /** 次に復習する時刻（ミリ秒） */
  due?: number
}

export type History = Record<string, QuestionRecord>

export type Session = {
  title: string
  ids: string[]
  /** 各問題で選んだ選択肢（元の並びでの番号。未回答は null） */
  answers: (number | null)[]
  index: number
  startedAt: number
  /** 現在の連続正解数 */
  combo: number
  /** 各問題で得た経験値 */
  gains: number[]
}

export function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 容量超過やプライベートモードでは保存できないが、アプリは動かし続ける
  }
}

export const loadHistory = () => read<History>(HISTORY_KEY, {})
export const saveHistory = (h: History) => write(HISTORY_KEY, h)

export const loadSession = (): Session | null => {
  const s = read<Session | null>(SESSION_KEY, null)
  // 古い形式のセッションには combo / gains がない
  return s ? { ...s, combo: s.combo ?? 0, gains: s.gains ?? s.ids.map(() => 0) } : null
}
export const saveSession = (s: Session | null) =>
  s ? write(SESSION_KEY, s) : localStorage.removeItem(SESSION_KEY)

/* ---------- 間隔反復 ---------- */

const DAY = 24 * 60 * 60 * 1000
/** 段階ごとの次の復習までの日数（段階0＝間違えた直後は翌日） */
export const INTERVAL_DAYS = [1, 2, 4, 8, 16, 32]
export const MAX_BOX = INTERVAL_DAYS.length - 1

/** その日の0時（端末のローカル時刻） */
export function startOfDay(t: number) {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function recordAnswer(h: History, id: string, correct: boolean, now = Date.now()): History {
  const prev = h[id] ?? { attempts: 0, correct: 0, lastCorrect: false, lastAt: 0 }
  const box = correct ? Math.min((prev.box ?? 0) + 1, MAX_BOX) : 0
  return {
    ...h,
    [id]: {
      attempts: prev.attempts + 1,
      correct: prev.correct + (correct ? 1 : 0),
      lastCorrect: correct,
      lastAt: now,
      box,
      // 日単位で管理する：n日後の0時から復習対象になる
      due: startOfDay(now) + INTERVAL_DAYS[box] * DAY,
    },
  }
}

/** 復習日が今日までに来ている問題（古い記録で due がないものは、間違えたものだけ） */
export function dueIds(h: History, now = Date.now()): string[] {
  const limit = startOfDay(now) + DAY
  return Object.entries(h)
    .filter(([, r]) => (r.due === undefined ? !r.lastCorrect : r.due < limit))
    .sort((a, b) => (a[1].due ?? 0) - (b[1].due ?? 0))
    .map(([id]) => id)
}

export const wrongIds = (h: History) =>
  Object.entries(h)
    .filter(([, r]) => !r.lastCorrect)
    .map(([id]) => id)

/* ---------- ブックマーク ---------- */

export const loadBookmarks = () => read<string[]>(BOOKMARK_KEY, [])
export const saveBookmarks = (b: string[]) => write(BOOKMARK_KEY, b)

/* ---------- 設定 ---------- */

export type Settings = {
  theme: 'auto' | 'light' | 'dark'
  fontSize: 's' | 'm' | 'l'
  /** 4択の選択肢の並びを問題ごとに入れ替える（位置で覚えてしまうのを防ぐ） */
  shuffleChoices: boolean
  /** 1日に解く問題数の目標（0 なら目標なし） */
  dailyGoal: number
}

export const DAILY_GOALS = [0, 10, 20, 30, 50] as const

export const defaultSettings = (): Settings => ({ theme: 'auto', fontSize: 'm', shuffleChoices: false, dailyGoal: 20 })
export const loadSettings = (): Settings => ({ ...defaultSettings(), ...read<Partial<Settings>>(SETTINGS_KEY, {}) })
export const saveSettings = (s: Settings) => write(SETTINGS_KEY, s)

/** 記録をすべて消す（設定は残す） */
export function clearAll() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(KEY_PREFIX) && key !== SETTINGS_KEY) localStorage.removeItem(key)
  }
}
