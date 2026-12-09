import { describe, expect, it } from 'vitest'
import { initialGame } from './game'
import type { QuestionRecord } from './storage'
import { mergeBookmarks, mergeGame, mergeHistory, mergeSync, type SyncData } from './sync'

const rec = (attempts: number, correct: number, lastAt: number, lastCorrect = true): QuestionRecord => ({
  attempts,
  correct,
  lastCorrect,
  lastAt,
})

describe('mergeHistory', () => {
  it('片方だけで解いた問題はそのまま取り込む', () => {
    const m = mergeHistory({ a: rec(1, 1, 10) }, { b: rec(2, 0, 20, false) })
    expect(m).toEqual({ a: rec(1, 1, 10), b: rec(2, 0, 20, false) })
  })

  it('片方で変わらなければ、変わったほうを使う', () => {
    const base = { a: rec(1, 1, 10) }
    expect(mergeHistory(base, { a: rec(2, 1, 30, false) }, base).a).toEqual(rec(2, 1, 30, false))
    expect(mergeHistory({ a: rec(2, 2, 30) }, base, base).a).toEqual(rec(2, 2, 30))
  })

  it('両方で解いたら回数を足し、正誤は最後に解いたほうに合わせる', () => {
    const base = { a: rec(1, 1, 10) }
    const m = mergeHistory({ a: rec(2, 1, 50, false) }, { a: rec(3, 3, 40) }, base)
    expect(m.a).toEqual({ ...rec(4, 3, 50, false) })
  })
})

describe('mergeGame', () => {
  it('経験値と日ごとの解答数は、増えた分を足す（二重に数えない）', () => {
    const base = { ...initialGame(), xp: 100, daily: { d1: { n: 10, c: 5 } } }
    const local = { ...base, xp: 130, daily: { d1: { n: 13, c: 7 } } }
    const remote = { ...base, xp: 150, daily: { d1: { n: 10, c: 5 }, d2: { n: 4, c: 4 } } }
    const m = mergeGame(local, remote, base)
    expect(m.xp).toBe(180)
    expect(m.daily).toEqual({ d1: { n: 13, c: 7 }, d2: { n: 4, c: 4 } })
  })

  it('初めての同期（base なし）は両方を足す', () => {
    const m = mergeGame({ ...initialGame(), xp: 30 }, { ...initialGame(), xp: 50 }, null)
    expect(m.xp).toBe(80)
  })

  it('実績と模擬試験の結果は合わせ、連続日数は新しい日のほうに合わせる', () => {
    const mock = { at: 1, correct: 60, total: 100, score: 600, pass: true }
    const local = { ...initialGame(), unlocked: ['first'], streak: 2, lastDay: '2026-12-08' }
    const remote = { ...initialGame(), unlocked: ['mock'], mocks: [mock], streak: 3, lastDay: '2026-12-09' }
    const m = mergeGame(local, remote, null)
    expect(m.unlocked.sort()).toEqual(['first', 'mock'])
    expect(m.mocks).toEqual([mock])
    expect(m.streak).toBe(3)
    expect(m.lastDay).toBe('2026-12-09')
  })
})

describe('mergeBookmarks', () => {
  it('追加は両方から取り込み、外したものは外す', () => {
    expect(mergeBookmarks(['a', 'c'], ['a', 'b'], ['a', 'b']).sort()).toEqual(['a', 'c'])
  })
})

describe('mergeSync', () => {
  it('同じ内容どうしなら変わらない', () => {
    const d: SyncData = { history: { a: rec(1, 1, 10) }, game: { ...initialGame(), xp: 10 }, bookmarks: ['a'] }
    expect(mergeSync(d, d, d)).toEqual(d)
  })
})
