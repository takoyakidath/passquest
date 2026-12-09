import { describe, expect, it } from 'vitest'
import { cleanChoice, cleanText } from './text'

describe('cleanText', () => {
  it('和文中の余分な空白を除き、読点を全角にする', () => {
    expect(cleanText('受信した電子メールに添付されていた文書フ ァイルを開いたところ, PC の挙動')).toBe(
      '受信した電子メールに添付されていた文書ファイルを開いたところ，PC の挙動',
    )
  })

  it('英数字の列挙のカンマはそのまま', () => {
    expect(cleanText('a, b, c, d')).toBe('a, b, c, d')
  })

  it('改ページ文字以降を捨てる', () => {
    expect(cleanText('ソーシャルエンジニアリング\f表計算ソフトの機能')).toBe('ソーシャルエンジニアリング')
  })
})

describe('cleanChoice', () => {
  it('先頭の選択肢記号を除く', () => {
    expect(cleanChoice('エ マクロウイルス')).toBe('マクロウイルス')
    expect(cleanChoice('エエ ファイブフォース')).toBe('ファイブフォース')
  })

  it('記号で始まる普通の語は残す', () => {
    expect(cleanChoice('イノベーション')).toBe('イノベーション')
  })

  it('混入した次の問題を切り落とす', () => {
    expect(cleanChoice("UPS' 問68 CSIRT として行う活動の例")).toBe("UPS'")
  })
})

describe('cleanChoice（ページ番号）', () => {
  it('末尾のページ番号を除く', () => {
    expect(cleanChoice('デジタルディバイドー 8 一')).toBe('デジタルディバイド')
    expect(cleanChoice('登録されたMAC アドレスをもつ機器以外からのアクセスを拒否する。ー 28 一 .')).toBe(
      '登録されたMAC アドレスをもつ機器以外からのアクセスを拒否する。',
    )
  })
  it('数値の選択肢は残す', () => {
    expect(cleanChoice('20')).toBe('20')
    expect(cleanChoice('1,200')).toBe('1,200')
  })
})
