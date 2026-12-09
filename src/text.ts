// 表示用のテキスト整形。データ（questions.json）自体は書き換えない。
// 問題文・選択肢は公式PDFからOCRで起こしたものなので、余分な空白や
// 選択肢記号の混入、次ページの内容の混入（改ページ文字 \f 以降）がある。

const JA = '\\u3000-\\u303f\\u3040-\\u30ff\\u3400-\\u9fff\\uff00-\\uffef'
const JA_CHAR = `[${JA}]`

export function cleanText(input: string): string {
  let t = input
  // 改ページ文字以降は次のページ（別の問題）の内容なので表示しない
  const ff = t.indexOf('\f')
  if (ff >= 0) t = t.slice(0, ff)
  // 連続する空白を1つに
  t = t.replace(/[\s　]+/g, ' ').trim()
  // 和文の後の「,」は全角の「，」に（"a, b, c" のような列挙はそのまま）
  t = t.replace(new RegExp(`(${JA_CHAR}|[)）])\\s*,\\s*`, 'g'), '$1，')
  // 和文どうしの間の空白を削除（2回かけて連続した箇所にも対応）
  const between = new RegExp(`(${JA_CHAR}) (?=${JA_CHAR})`, 'g')
  t = t.replace(between, '$1').replace(between, '$1')
  return t
}

export function cleanChoice(input: string): string {
  let t = input.split('\f')[0].replace(/[\s　]+/g, ' ').trim()
  // 次の問題の文章が混入している場合（「… 問68 …」）はそこで切る
  t = t.replace(/\s[問間]\s?\d{1,3}\s.*$/, '')
  // 先頭に混入した選択肢記号（「エ マクロウイルス」「エエ ファイブフォース」）を除く
  // （空白の整形で記号と本文がくっつく前に行う）
  t = t.replace(/^[アイウエ]{1,2} (?=\S)/, '')
  // 末尾に混入したページ番号（「… ー 20 一」）を除く
  t = t.replace(/\s*[ー一]+ ?\d{1,3} ?[ー一]+.{0,3}$/, '')
  return cleanText(t)
}
