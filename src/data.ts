import raw from '../questions.json'
import { cleanChoice, cleanText } from './text'

export type Field = 'ストラテジ系' | 'マネジメント系' | 'テクノロジ系'

type RawQuestion = {
  exam: string
  no: number
  field: string
  question: string
  /** プログラム・図・表などを文字で表したもの（改行をそのまま表示する） */
  supplement?: string
  choices: string[]
  answer: number
  has_figure: boolean
  /** 問題冊子から切り出した図（public/figures 以下のファイル名と画素数） */
  figure?: Figure
}

export type Figure = { src: string; w: number; h: number }

export type Question = {
  id: string
  exam: string
  no: number
  field: Field
  question: string
  supplement?: string
  choices: string[]
  answer: number
  hasFigure: boolean
  figure?: Figure
}

export const EXAMS = [
  '令和8年度',
  '令和7年度',
  '令和6年度',
  '令和5年度',
  '令和4年度',
  '令和3年度',
  '令和2年度',
  '令和元年度秋期',
] as const

export const FIELDS: Field[] = ['ストラテジ系', 'マネジメント系', 'テクノロジ系']

export const CHOICE_LABELS = ['ア', 'イ', 'ウ', 'エ']

/** IPA 公式の公開問題ページ（原文の確認用） */
export const OFFICIAL_URL =
  'https://www3.jitec.ipa.go.jp/JitesCbt/html/openinfo/questions.html'

export const questionId = (exam: string, no: number) => `${exam}-${no}`

export const QUESTIONS: Question[] = (raw as RawQuestion[]).map((q) => ({
  id: questionId(q.exam, q.no),
  exam: q.exam,
  no: q.no,
  field: q.field as Field,
  question: cleanText(q.question),
  supplement: q.supplement,
  choices: q.choices.map(cleanChoice),
  answer: q.answer,
  hasFigure: q.has_figure,
  figure: q.figure,
}))

export const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]))

export function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
