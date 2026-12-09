import { describe, expect, it } from 'vitest'
import { currentStreak, initialGame, levelInfo, quizXp, touchDay } from './game'
import { acceptableAnswers, isCorrectTyping, normalizeTyping, TERM_QUESTIONS } from './typing'

describe('連続日数', () => {
  it('翌日に解くと伸び、1日空くとリセット', () => {
    let g = touchDay(initialGame(), '2026-12-08')
    expect(g.streak).toBe(1)
    g = touchDay(g, '2026-12-08')
    expect(g.streak).toBe(1)
    g = touchDay(g, '2026-12-09')
    expect(g.streak).toBe(2)
    expect(currentStreak(g, '2026-12-10')).toBe(2)
    expect(currentStreak(g, '2026-12-11')).toBe(0)
    g = touchDay(g, '2026-12-11')
    expect(g.streak).toBe(1)
    expect(g.maxStreak).toBe(2)
  })

  it('月またぎでも連続になる', () => {
    const g = touchDay(touchDay(initialGame(), '2026-11-30'), '2026-12-01')
    expect(g.streak).toBe(2)
  })
})

describe('レベルと経験値', () => {
  it('必要経験値ごとにレベルが上がる', () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, need: 50 })
    expect(levelInfo(50)).toEqual({ level: 2, into: 0, need: 75 })
    expect(levelInfo(130).level).toBe(3)
  })
  it('コンボボーナスは最大+10', () => {
    expect(quizXp(true, 1)).toBe(10)
    expect(quizXp(true, 4)).toBe(13)
    expect(quizXp(true, 50)).toBe(20)
    expect(quizXp(false, 0)).toBe(1)
  })
})

describe('タイピング判定', () => {
  it('ひらがな・全角・大文字小文字・空白・語末の長音を吸収する', () => {
    expect(isCorrectTyping('あのてーしょん', 'アノテーション')).toBe(true)
    expect(isCorrectTyping('ｒｐａ', 'RPA')).toBe(true)
    expect(isCorrectTyping('API エコノミー', 'APIエコノミ')).toBe(true)
    expect(isCorrectTyping('ユーザー', 'ユーザ')).toBe(true)
    expect(isCorrectTyping('', 'RPA')).toBe(false)
    expect(isCorrectTyping('RPB', 'RPA')).toBe(false)
  })
  it('語中の長音は区別する', () => {
    expect(normalizeTyping('サーバ')).not.toBe(normalizeTyping('サバ'))
  })
  it('括弧の略語と正式名のどちらでも正解', () => {
    expect(acceptableAnswers('AML (Anti-Money Laundering)')).toContain('aml')
    expect(isCorrectTyping('anti-money laundering', 'AML (Anti-Money Laundering)')).toBe(true)
  })
  it('用語問題が十分な数ある', () => {
    expect(TERM_QUESTIONS.length).toBeGreaterThan(100)
  })
})
