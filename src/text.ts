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
  return fixOcr(t)
}

// OCR でよく崩れる語を直す（「適切なかもの」「TIoT」「0S」など）
const OCR_FIXES: [RegExp, string][] = [
  [/適切な[かが]もの/g, '適切なもの'],
  [/適切か(?=もの)/g, '適切な'],
  [/挙げ[ばけ]た(?=もの)/g, '挙げた'],
  [/どれが(?=か[。？]?$)/g, 'どれ'],
  [/(?<![A-Za-z])(?:TIoT|ToT|LoT|roT|toT)(?![A-Za-z])/g, 'IoT'],
  [/(?<![A-Za-z0-9])0SS(?![A-Za-z0-9])/g, 'OSS'],
  [/(?<![A-Za-z0-9])0S(?![A-Za-z0-9])/g, 'OS'],
  [/(?<![A-Za-z0-9])0pen(?![A-Za-z])/g, 'Open'],
  [/(?<![A-Za-z])TIT(?![A-Za-z])/g, 'IT'],
  // 行頭や空白の後の用語に付いた余計な T（「TITIL」「TIEEE」「TIPv4」「TIP 電話」）
  [/(?<![A-Za-z])T(?=I(?:TIL|EEE|ETF|SMS|Pv\d|P)(?![A-Za-z]))/g, ''],
]

function fixOcr(input: string): string {
  let t = input
  for (const [re, to] of OCR_FIXES) t = t.replace(re, to)
  // 「どれか。」の直後に残った記号（「どれか。 .」「どれか。:」）
  t = t.replace(/(どれか[。？])\s*[.・:;'"“”]+(?=\s|$)/g, '$1')
  // 末尾に残ったゴミ（「… ]」「… '」「…計 5 =」「…ーォ4ー」）を除く
  t = t
    .replace(/\s+['"“”‘’\].・:;,]+$/, '')
    .replace(/\s*\S?\s?\d{1,2}\s*=+\s*$/, '')
    .replace(/[ー一][^\s\d]?\d{1,2}[ー一]$/, '')
    // 文の後ろに残った短いゴミ（「…。に 20 と=」「…。 -」「…仕組みニ.毅=」）
    .replace(/。[^。]{0,7}[=\-]\s*$/, '。')
  if (t.length > 15 && t.indexOf('=') === t.length - 1) t = t.replace(/[^\s=]{0,3}=$/, '')
  return t.trim()
}

/**
 * 問題文の中の「a …b …c …」「(1) …(2) …」の列挙を、表示用に1項目ずつ改行する。
 * 「どれか。」の後ろで、a, b, c… の順に見つかったときだけ区切る。
 */
export function splitListItems(text: string): string {
  const start = text.search(/どれか[。？]/)
  if (start < 0) return text
  const head = text.slice(0, start)
  let body = text.slice(start)
  const tryMarkers = (markers: string[], pattern: (m: string) => RegExp) => {
    const cuts: number[] = []
    let from = 0
    for (const m of markers) {
      const re = pattern(m)
      re.lastIndex = from
      const hit = re.exec(body)
      if (!hit) break
      const at = hit.index + hit[0].length - m.length - (hit[0].endsWith(' ') ? 1 : 0)
      cuts.push(at)
      from = at + m.length
    }
    if (cuts.length < 2) return false
    for (const at of cuts.reverse()) body = `${body.slice(0, at).trimEnd()}\n${body.slice(at)}`
    return true
  }
  const esc = (m: string) => m.replace(/[()]/g, '\\$&')
  tryMarkers(['a', 'b', 'c', 'd', 'e', 'f'], (m) => new RegExp(`(?<![A-Za-z0-9])[${m}${m.toUpperCase()}] (?=\\S)`, 'g')) ||
    tryMarkers(['(1)', '(2)', '(3)', '(4)', '(5)'], (m) => new RegExp(esc(m), 'g')) ||
    tryMarkers(['①', '②', '③', '④', '⑤'], (m) => new RegExp(m, 'g'))
  return head + body
}

export function cleanChoice(input: string): string {
  let t = input.split('\f')[0].replace(/[\s　]+/g, ' ').trim()
  // 次の問題の文章が混入している場合（「… 問68 …」）はそこで切る
  t = t.replace(/\s[問間]\s?\d{1,3}\s.*$/, '')
  // 先頭に混入した選択肢記号（「エ マクロウイルス」「エエ ファイブフォース」）を除く
  // （空白の整形で記号と本文がくっつく前に行う）
  t = t.replace(/^[アイウエァィゥェ]{1,2} (?=\S)/, '')
  // 末尾に混入したページ番号（「… ー 20 一」）を除く
  t = t.replace(/\s*[ー一]+ ?\d{1,3} ?[ー一]+.{0,3}$/, '')
  return cleanText(t)
}
