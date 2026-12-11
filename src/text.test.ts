import { describe, expect, it } from 'vitest'
import { cleanChoice, cleanText, splitListItems } from './text'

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

describe('OCR の崩れを直す', () => {
  it('「適切なかもの」などを直す', () => {
    expect(cleanText('最も適切なかものはどれか。')).toBe('最も適切なものはどれか。')
    expect(cleanText('最も適切ながものはどれか。')).toBe('最も適切なものはどれか。')
    expect(cleanText('適切かものはどれか。')).toBe('適切なものはどれか。')
    expect(cleanText('適切なものだけを全て挙げけたものはどれか。')).toBe('適切なものだけを全て挙げたものはどれか。')
  })
  it('IoT・OS・OSS の誤読を直す', () => {
    expect(cleanText('TIoT 機器')).toBe('IoT 機器')
    expect(cleanText('ToTの事例')).toBe('IoTの事例')
    expect(cleanText('0S やファームウェア')).toBe('OS やファームウェア')
    expect(cleanText('0SS (0pen Source Software)')).toBe('OSS (Open Source Software)')
  })
  it('用語の前に付いた余計な T を除く', () => {
    expect(cleanChoice('TITIL')).toBe('ITIL')
    expect(cleanChoice('TIEEE')).toBe('IEEE')
    expect(cleanChoice('TIPv4')).toBe('IPv4')
    expect(cleanText('TIP 電話を用いた音声通話')).toBe('IP 電話を用いた音声通話')
    expect(cleanText('TISMS の計画')).toBe('ISMS の計画')
  })
  it('普通の英数字は変えない', () => {
    expect(cleanText('10S を使う')).toBe('10S を使う')
    expect(cleanText('IoT デバイス')).toBe('IoT デバイス')
    expect(cleanText('TLS と TPM と TCP/IP と TIPS')).toBe('TLS と TPM と TCP/IP と TIPS')
  })
  it('末尾のゴミを除く', () => {
    expect(cleanChoice('試作品を作成する。 ]')).toBe('試作品を作成する。')
    expect(cleanChoice('自己都合では解約できない。こら 衝 =')).toBe('自己都合では解約できない。')
    expect(cleanChoice('ァ ①, ③')).toBe('①, ③')
  })
})

describe('splitListItems', () => {
  it('a, b, c の列挙を改行する', () => {
    expect(splitListItems('適切なものはどれか。a 交通ルールの遵守b 公務員接待の禁止c 就業規則の遵守')).toBe(
      '適切なものはどれか。\na 交通ルールの遵守\nb 公務員接待の禁止\nc 就業規則の遵守',
    )
  })
  it('(1)(2) と丸数字にも対応する', () => {
    expect(splitListItems('どれか。(1) 一つ目(2) 二つ目')).toBe('どれか。\n(1) 一つ目\n(2) 二つ目')
    expect(splitListItems('どれか。① DRAM ② ROM')).toBe('どれか。\n① DRAM\n② ROM')
  })
  it('列挙がなければそのまま', () => {
    expect(splitListItems('適切なものはどれか。')).toBe('適切なものはどれか。')
    expect(splitListItems('a と b の関係はどれか。')).toBe('a と b の関係はどれか。')
  })
})
