// ゲーム要素：経験値・レベル・連続日数・実績。localStorage に保存する。
import { EXAMS, QUESTIONS } from './data'
import type { History } from './storage'

const GAME_KEY = 'passquest:v1:game'

export type GameState = {
  xp: number
  maxCombo: number
  streak: number
  maxStreak: number
  /** 最後に解いた日（端末のローカル日付 YYYY-MM-DD） */
  lastDay: string | null
  best: { recall: number; copy: number }
  /** 解除済み（通知済み）の実績ID */
  unlocked: string[]
  /** 日ごとの解答数と正解数（学習記録のグラフ用） */
  daily: Record<string, { n: number; c: number }>
  /** 模擬試験の結果 */
  mocks: MockRecord[]
}

export type MockRecord = { at: number; correct: number; total: number; score: number; pass: boolean }

export const initialGame = (): GameState => ({
  xp: 0,
  maxCombo: 0,
  streak: 0,
  maxStreak: 0,
  lastDay: null,
  best: { recall: 0, copy: 0 },
  unlocked: [],
  daily: {},
  mocks: [],
})

export function loadGame(): GameState {
  try {
    const v = localStorage.getItem(GAME_KEY)
    return v ? { ...initialGame(), ...(JSON.parse(v) as Partial<GameState>) } : initialGame()
  } catch {
    return initialGame()
  }
}

export function saveGame(g: GameState) {
  try {
    localStorage.setItem(GAME_KEY, JSON.stringify(g))
  } catch {
    // 保存できなくても続行
  }
}

export const clearGame = () => localStorage.removeItem(GAME_KEY)

/* ---------- 日付と連続日数 ---------- */

export function dayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function prevDayKey(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d - 1))
}

/** 今日解いたことを記録して連続日数を更新する */
export function touchDay(g: GameState, today = dayKey()): GameState {
  if (g.lastDay === today) return g
  const streak = g.lastDay === prevDayKey(today) ? g.streak + 1 : 1
  return { ...g, lastDay: today, streak, maxStreak: Math.max(g.maxStreak, streak) }
}

/** 今日の解答数・正解数を記録する */
export function recordDay(g: GameState, correct: number, total: number, today = dayKey()): GameState {
  const prev = g.daily[today] ?? { n: 0, c: 0 }
  return { ...g, daily: { ...g.daily, [today]: { n: prev.n + total, c: prev.c + correct } } }
}

/** 直近 days 日分の記録（古い順） */
export function recentDays(g: GameState, days: number, today = dayKey()) {
  const out: { day: string; n: number; c: number }[] = []
  let d = today
  for (let i = 0; i < days; i++) {
    out.unshift({ day: d, ...(g.daily[d] ?? { n: 0, c: 0 }) })
    d = prevDayKey(d)
  }
  return out
}

/** 表示用の連続日数（昨日までに途切れていれば0） */
export function currentStreak(g: GameState, today = dayKey()): number {
  if (g.lastDay === today || g.lastDay === prevDayKey(today)) return g.streak
  return 0
}

/* ---------- 経験値とレベル ---------- */

/** レベル L から L+1 に上がるのに必要な経験値 */
const needFor = (level: number) => 50 + 25 * (level - 1)

export function levelInfo(xp: number) {
  let level = 1
  let rest = xp
  while (rest >= needFor(level)) {
    rest -= needFor(level)
    level++
  }
  return { level, into: rest, need: needFor(level) }
}

/** 4択で得る経験値。正解は10＋コンボボーナス（最大+10）、不正解でも1 */
export const quizXp = (correct: boolean, combo: number) =>
  correct ? 10 + Math.min(Math.max(combo - 1, 0), 10) : 1

/* ---------- 実績 ---------- */

export type Achievement = { id: string; title: string; desc: string }

export type AchievementContext = { history: History; game: GameState }

type Def = Achievement & { test: (c: AchievementContext) => boolean }

const answered = (h: History) => QUESTIONS.filter((q) => h[q.id]).length

export const examCleared = (h: History, exam: string) =>
  QUESTIONS.filter((q) => q.exam === exam).every((q) => (h[q.id]?.correct ?? 0) > 0)

const DEFS: Def[] = [
  { id: 'first', title: 'はじめの一歩', desc: '1問解く', test: ({ history }) => answered(history) >= 1 },
  { id: 'q100', title: '100問突破', desc: '100問解く', test: ({ history }) => answered(history) >= 100 },
  { id: 'q300', title: '折り返し', desc: '300問解く', test: ({ history }) => answered(history) >= 300 },
  {
    id: 'all',
    title: '全問踏破',
    desc: `全${QUESTIONS.length}問を解く`,
    test: ({ history }) => answered(history) >= QUESTIONS.length,
  },
  { id: 'combo10', title: '10コンボ', desc: '10問連続で正解', test: ({ game }) => game.maxCombo >= 10 },
  { id: 'combo30', title: '30コンボ', desc: '30問連続で正解', test: ({ game }) => game.maxCombo >= 30 },
  { id: 'streak3', title: '三日坊主卒業', desc: '3日続けて解く', test: ({ game }) => game.maxStreak >= 3 },
  { id: 'streak7', title: '一週間皆勤', desc: '7日続けて解く', test: ({ game }) => game.maxStreak >= 7 },
  { id: 'lv10', title: 'レベル10', desc: 'レベル10に到達', test: ({ game }) => levelInfo(game.xp).level >= 10 },
  { id: 'recall1000', title: '用語マスター', desc: '用語タイピングで1000点', test: ({ game }) => game.best.recall >= 1000 },
  { id: 'mock', title: '模擬試験デビュー', desc: '模擬試験を最後まで受ける', test: ({ game }) => game.mocks.length > 0 },
  { id: 'mockpass', title: '合格圏', desc: '模擬試験で合格の目安に届く', test: ({ game }) => game.mocks.some((m) => m.pass) },
  { id: 'copy100', title: '速打ち', desc: '写して打つで100文字', test: ({ game }) => game.best.copy >= 100 },
  ...EXAMS.map((exam) => ({
    id: `clear:${exam}`,
    title: `${exam} クリア`,
    desc: `${exam}の収録問題を全て1回以上正解`,
    test: ({ history }: AchievementContext) => examCleared(history, exam),
  })),
]

export const ACHIEVEMENTS: Achievement[] = DEFS.map(({ id, title, desc }) => ({ id, title, desc }))

export const earnedIds = (c: AchievementContext) => DEFS.filter((d) => d.test(c)).map((d) => d.id)
