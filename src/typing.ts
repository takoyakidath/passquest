// タイピングモード用：出題する用語の選定と、入力の判定。
import { QUESTIONS, type Question } from './data'

/** 表記ゆれを吸収した比較用の文字列にする */
export function normalizeTyping(s: string): string {
  return (
    s
      .normalize('NFKC')
      .toLowerCase()
      // ひらがな → カタカナ
      .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
      // 空白・中黒・ハイフン類は無視
      .replace(/[\s・･\-‐－―]/g, '')
      // 語末の長音（ユーザ／ユーザー）は無視
      .replace(/ー+(?=$|[^゠-ヿ])/g, '')
  )
}

/** 正解として受け付ける表記（「AML (Anti-Money Laundering)」なら AML・括弧内・全体） */
export function acceptableAnswers(answer: string): string[] {
  const out = new Set([normalizeTyping(answer)])
  const m = answer.match(/^(.+?)\s*[(（](.+)[)）]\s*$/)
  if (m) {
    out.add(normalizeTyping(m[1]))
    out.add(normalizeTyping(m[2]))
  }
  out.delete('')
  return [...out]
}

export const isCorrectTyping = (input: string, answer: string) =>
  normalizeTyping(input) !== '' && acceptableAnswers(answer).includes(normalizeTyping(input))

/** 選択肢がすべて短い語句の問題（＝答えの用語を打って答えられる問題）。図から選ぶ問題（“図のア”など）は除く */
function isTermQuestion(q: Question): boolean {
  return q.choices.every(
    (c) => c.length >= 2 && c.length <= 16 && !/[。、，,=＝\d]/.test(c) && !c.startsWith('図の'),
  )
}

export const TERM_QUESTIONS: Question[] = QUESTIONS.filter(isTermQuestion)

/** 写して打つモードの用語。正解の用語には、その問題文を意味として添える */
export type CopyTerm = { text: string; meaning: string | null }

export const COPY_TERMS: CopyTerm[] = (() => {
  const map = new Map<string, CopyTerm>()
  for (const q of TERM_QUESTIONS) {
    q.choices.forEach((c, i) => {
      const prev = map.get(c)
      if (i === q.answer) map.set(c, { text: c, meaning: q.question })
      else if (!prev) map.set(c, { text: c, meaning: null })
    })
  }
  return [...map.values()]
})()
