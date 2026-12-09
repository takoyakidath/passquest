import { describe, expect, it } from 'vitest'
import { choiceOrder } from './choices'
import { QUESTIONS } from './data'
import { initialGame, recentDays, recordDay } from './game'
import { composeMock, MOCK_LAYOUT, scoreMock } from './mock'
import { dueIds, recordAnswer, startOfDay } from './storage'

const DAY = 86400000
const T0 = new Date(2026, 11, 9, 10, 0).getTime()

describe('間隔反復', () => {
  it('正解するたびに次の復習が延び、間違えると翌日に戻る', () => {
    let h = recordAnswer({}, 'x', true, T0)
    expect(h.x.box).toBe(1)
    expect(h.x.due).toBe(startOfDay(T0) + 2 * DAY)
    h = recordAnswer(h, 'x', true, T0)
    expect(h.x.box).toBe(2)
    h = recordAnswer(h, 'x', false, T0)
    expect(h.x.box).toBe(0)
    expect(h.x.due).toBe(startOfDay(T0) + DAY)
  })

  it('復習日が来た問題だけを返す', () => {
    const h = recordAnswer(recordAnswer({}, 'wrong', false, T0), 'ok', true, T0)
    expect(dueIds(h, T0)).toEqual([])
    expect(dueIds(h, T0 + DAY)).toEqual(['wrong'])
    expect(dueIds(h, T0 + 2 * DAY).sort()).toEqual(['ok', 'wrong'])
  })

  it('古い形式の記録は、間違えたものだけを復習対象にする', () => {
    const h = {
      a: { attempts: 1, correct: 0, lastCorrect: false, lastAt: 0 },
      b: { attempts: 1, correct: 1, lastCorrect: true, lastAt: 0 },
    }
    expect(dueIds(h, T0)).toEqual(['a'])
  })
})

describe('模擬試験', () => {
  it('本番と同じ分野構成で100問', () => {
    const m = composeMock(T0)
    expect(m.ids.length).toBe(100)
    expect(new Set(m.ids).size).toBe(100)
    const byField = (f: string) => m.ids.filter((id) => QUESTIONS.find((q) => q.id === id)!.field === f).length
    for (const [f, n] of Object.entries(MOCK_LAYOUT)) expect(byField(f)).toBe(n)
    expect(m.endsAt - m.startedAt).toBe(120 * 60 * 1000)
  })

  it('総合600点以上かつ各分野300点以上で合格の目安', () => {
    const m = composeMock(T0)
    const answerAll = (rate: (field: string) => number) => {
      const seen: Record<string, number> = {}
      return m.ids.map((id) => {
        const q = QUESTIONS.find((x) => x.id === id)!
        seen[q.field] = (seen[q.field] ?? 0) + 1
        return seen[q.field] <= Math.round(rate(q.field) * MOCK_LAYOUT[q.field as keyof typeof MOCK_LAYOUT])
          ? q.answer
          : (q.answer + 1) % 4
      })
    }
    expect(scoreMock({ ids: m.ids, answers: answerAll(() => 0.7) }).pass).toBe(true)
    // 総合は足りていても、1分野が300点未満なら不合格
    const weak = scoreMock({ ids: m.ids, answers: answerAll((f) => (f === 'マネジメント系' ? 0.2 : 0.9)) })
    expect(weak.score).toBeGreaterThanOrEqual(600)
    expect(weak.pass).toBe(false)
    expect(scoreMock({ ids: m.ids, answers: m.ids.map(() => null) }).score).toBe(0)
  })
})

describe('選択肢の並べ替え', () => {
  it('無効なら元の順、有効なら同じ問題・同じシードで同じ順', () => {
    expect(choiceOrder('q', 1, false)).toEqual([0, 1, 2, 3])
    const a = choiceOrder('q', 1, true)
    expect([...a].sort()).toEqual([0, 1, 2, 3])
    expect(choiceOrder('q', 1, true)).toEqual(a)
  })
  it('いろいろな並びになる', () => {
    const firsts = new Set(Array.from({ length: 40 }, (_, i) => choiceOrder(`q${i}`, 7, true)[0]))
    expect(firsts.size).toBe(4)
  })
})

describe('日ごとの記録', () => {
  it('直近の日数分を古い順に返す', () => {
    let g = recordDay(initialGame(), 1, 2, '2026-12-08')
    g = recordDay(g, 3, 3, '2026-12-09')
    g = recordDay(g, 0, 1, '2026-12-09')
    const r = recentDays(g, 3, '2026-12-09')
    expect(r).toEqual([
      { day: '2026-12-07', n: 0, c: 0 },
      { day: '2026-12-08', n: 2, c: 1 },
      { day: '2026-12-09', n: 4, c: 3 },
    ])
  })
})
