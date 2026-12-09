// 端末どうしの記録の同期（マージ）。
// 前回同期したときの内容（base）を覚えておき、「base から増えた分」を相手の記録に足す 3-way マージにする。
// こうすると、2台で別々に解いた分の経験値・解答数が二重にも欠けにもならない。
// 途中のセッション・模擬試験・設定は端末ごとのものとして同期しない。
import type { GameState, MockRecord } from './game'
import type { History, QuestionRecord } from './storage'

export type SyncData = { history: History; game: GameState; bookmarks: string[] }
export type SyncFile = { app: 'passquest-sync'; version: 1; updatedAt: string; data: SyncData }

/** バックアップや「記録をすべて消去」の対象にしないため、別の接頭辞にする */
const BASE_KEY = 'passquest-sync:base'
const VERSION_KEY = 'passquest-sync:version'
const LAST_KEY = 'passquest-sync:last'

export function loadBase(): SyncData | null {
  try {
    const v = localStorage.getItem(BASE_KEY)
    return v ? (JSON.parse(v) as SyncData) : null
  } catch {
    return null
  }
}

export function markSynced(data: SyncData, version: number, at = Date.now()) {
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify(data))
    localStorage.setItem(VERSION_KEY, String(version))
    localStorage.setItem(LAST_KEY, String(at))
  } catch {
    // 保存できなくても、次回は base なしでマージされるだけ
  }
}

export const loadVersion = () => Number(localStorage.getItem(VERSION_KEY)) || 0
export const lastSyncedAt = (): number | null => Number(localStorage.getItem(LAST_KEY)) || null

export function forgetSync() {
  for (const k of [BASE_KEY, VERSION_KEY, LAST_KEY, 'passquest-sync:connected']) localStorage.removeItem(k)
}

/* ---------- マージ ---------- */

/** 相手の値に、こちらで base から増えた分を足す */
const addDelta = (remote: number, local: number, base: number) => remote + Math.max(0, local - base)

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function mergeRecord(
  l: QuestionRecord | undefined,
  r: QuestionRecord | undefined,
  b: QuestionRecord | undefined,
): QuestionRecord | undefined {
  if (!l) return r
  if (!r) return l
  if (same(l, b)) return r
  if (same(r, b)) return l
  // 両方で解いていた：回数は足し、正誤・復習日は最後に解いたほうに合わせる
  const latest = l.lastAt >= r.lastAt ? l : r
  return {
    ...latest,
    attempts: addDelta(r.attempts, l.attempts, b?.attempts ?? 0),
    correct: addDelta(r.correct, l.correct, b?.correct ?? 0),
  }
}

export function mergeHistory(l: History, r: History, b: History = {}): History {
  const out: History = {}
  for (const id of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const m = mergeRecord(l[id], r[id], b[id])
    if (m) out[id] = m
  }
  return out
}

export function mergeGame(l: GameState, r: GameState, b: GameState | null): GameState {
  const daily: GameState['daily'] = {}
  for (const day of new Set([...Object.keys(l.daily), ...Object.keys(r.daily)])) {
    const ld = l.daily[day] ?? { n: 0, c: 0 }
    const rd = r.daily[day] ?? { n: 0, c: 0 }
    const bd = b?.daily[day] ?? { n: 0, c: 0 }
    daily[day] = { n: addDelta(rd.n, ld.n, bd.n), c: addDelta(rd.c, ld.c, bd.c) }
  }
  const mocks = new Map<number, MockRecord>()
  for (const m of [...r.mocks, ...l.mocks]) mocks.set(m.at, m)
  // 連続日数は、最後に解いた日が新しいほうに合わせる
  const lDay = l.lastDay ?? ''
  const rDay = r.lastDay ?? ''
  const streakFrom = lDay === rDay ? (l.streak >= r.streak ? l : r) : lDay > rDay ? l : r
  return {
    xp: addDelta(r.xp, l.xp, b?.xp ?? 0),
    maxCombo: Math.max(l.maxCombo, r.maxCombo),
    streak: streakFrom.streak,
    maxStreak: Math.max(l.maxStreak, r.maxStreak),
    lastDay: streakFrom.lastDay,
    best: { recall: Math.max(l.best.recall, r.best.recall), copy: Math.max(l.best.copy, r.best.copy) },
    unlocked: [...new Set([...r.unlocked, ...l.unlocked])],
    daily,
    mocks: [...mocks.values()].sort((a, c) => a.at - c.at),
  }
}

/** 追加・削除を両方から取り込む（片方で外したしおりは、もう片方でも外れる） */
export function mergeBookmarks(l: string[], r: string[], b: string[] = []): string[] {
  const base = new Set(b)
  const local = new Set(l)
  const added = l.filter((id) => !base.has(id))
  const removed = new Set(b.filter((id) => !local.has(id)))
  return [...new Set([...r, ...added])].filter((id) => !removed.has(id))
}

export function mergeSync(local: SyncData, remote: SyncData, base: SyncData | null): SyncData {
  return {
    history: mergeHistory(local.history, remote.history, base?.history),
    game: mergeGame(local.game, remote.game, base?.game ?? null),
    bookmarks: mergeBookmarks(local.bookmarks, remote.bookmarks, base?.bookmarks),
  }
}
