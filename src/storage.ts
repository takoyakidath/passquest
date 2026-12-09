// localStorage への保存。回答履歴と、解いている途中のセッションを持つ。
// 「間違えた問題」は、履歴のうち直近の回答が不正解だった問題とする
// （どのモードでも、次に正解すれば復習リストから外れる）。

const HISTORY_KEY = 'passquest:v1:history'
const SESSION_KEY = 'passquest:v1:session'

export type QuestionRecord = {
  attempts: number
  correct: number
  lastCorrect: boolean
  lastAt: number
}

export type History = Record<string, QuestionRecord>

export type Session = {
  title: string
  ids: string[]
  /** 各問題で選んだ選択肢（未回答は null） */
  answers: (number | null)[]
  index: number
  startedAt: number
  /** 現在の連続正解数 */
  combo: number
  /** 各問題で得た経験値 */
  gains: number[]
}

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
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

export function recordAnswer(h: History, id: string, correct: boolean, now = Date.now()): History {
  const prev = h[id] ?? { attempts: 0, correct: 0, lastCorrect: false, lastAt: 0 }
  return {
    ...h,
    [id]: {
      attempts: prev.attempts + 1,
      correct: prev.correct + (correct ? 1 : 0),
      lastCorrect: correct,
      lastAt: now,
    },
  }
}

export const wrongIds = (h: History) =>
  Object.entries(h)
    .filter(([, r]) => !r.lastCorrect)
    .map(([id]) => id)

export function clearAll() {
  localStorage.removeItem(HISTORY_KEY)
  localStorage.removeItem(SESSION_KEY)
}
