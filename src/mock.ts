// 模擬試験：本番（100問・120分）に近い形で出題し、合格基準の目安で判定する。
// 本番の採点は IRT（項目応答理論）で問題ごとの配点も非公開のため、ここでは
// 正答率を1000点満点に換算した「目安」を出す。
import { BY_ID, FIELDS, QUESTIONS, shuffle, type Field } from './data'
import { read, write } from './storage'

const MOCK_KEY = 'passquest:v1:mock'

export const MOCK_MINUTES = 120
/** 本番の分野別の出題数（問1〜35／36〜55／56〜100） */
export const MOCK_LAYOUT: Record<Field, number> = { ストラテジ系: 35, マネジメント系: 20, テクノロジ系: 45 }
/** 合格基準：総合600点以上かつ各分野300点以上（1000点満点） */
export const PASS_TOTAL = 600
export const PASS_FIELD = 300

export type MockSession = {
  ids: string[]
  answers: (number | null)[]
  flags: boolean[]
  index: number
  startedAt: number
  endsAt: number
  /** 採点済み（結果を表示するために残しておく） */
  finished?: boolean
}

export function composeMock(now = Date.now()): MockSession {
  // 本番と同じく、ストラテジ→マネジメント→テクノロジの順に並べる
  const ids = FIELDS.flatMap((f) =>
    shuffle(QUESTIONS.filter((q) => q.field === f))
      .slice(0, MOCK_LAYOUT[f])
      .map((q) => q.id),
  )
  return {
    ids,
    answers: ids.map(() => null),
    flags: ids.map(() => false),
    index: 0,
    startedAt: now,
    endsAt: now + MOCK_MINUTES * 60 * 1000,
  }
}

export type MockScore = {
  correct: number
  total: number
  score: number
  fields: { field: Field; correct: number; total: number; score: number; pass: boolean }[]
  pass: boolean
}

const toScore = (c: number, n: number) => (n === 0 ? 0 : Math.round((c / n) * 1000))

export function scoreMock(m: Pick<MockSession, 'ids' | 'answers'>): MockScore {
  const rows = m.ids.map((id, i) => ({ q: BY_ID.get(id)!, ok: m.answers[i] === BY_ID.get(id)!.answer }))
  const fields = FIELDS.map((field) => {
    const r = rows.filter((x) => x.q.field === field)
    const correct = r.filter((x) => x.ok).length
    const score = toScore(correct, r.length)
    return { field, correct, total: r.length, score, pass: score >= PASS_FIELD }
  })
  const correct = rows.filter((x) => x.ok).length
  const score = toScore(correct, rows.length)
  return { correct, total: rows.length, score, fields, pass: score >= PASS_TOTAL && fields.every((f) => f.pass) }
}

export const loadMock = () => read<MockSession | null>(MOCK_KEY, null)
export const saveMock = (m: MockSession | null) => (m ? write(MOCK_KEY, m) : localStorage.removeItem(MOCK_KEY))
