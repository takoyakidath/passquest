// 選択肢の並べ替え（設定で有効なとき）。問題とセッションごとに決まった順にする。

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 表示順 → 元の選択肢番号 の配列 */
export function choiceOrder(questionId: string, seed: number, enabled: boolean): number[] {
  const order = [0, 1, 2, 3]
  if (!enabled) return order
  let x = hash(`${questionId}:${seed}`) || 1
  for (let i = order.length - 1; i > 0; i--) {
    // xorshift32
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    const j = (x >>> 0) % (i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/** 解説を探すための検索リンク（解説は収録していないため、外部の解説サイトを探せるようにする） */
export const explainSearchUrl = (exam: string, no: number) =>
  `https://www.google.com/search?q=${encodeURIComponent(`ITパスポート ${exam} 問${no} 解説`)}`
