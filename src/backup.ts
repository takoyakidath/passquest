// 記録のバックアップ（JSONファイルへの書き出しと読み込み）。
// iOS ではブラウザの保存データが消えることがあるため、手元に控えを残せるようにする。
import { KEY_PREFIX } from './storage'

type Backup = { app: 'passquest'; version: 1; exportedAt: string; data: Record<string, string> }

export function exportBackup(): Backup {
  const data: Record<string, string> = {}
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(KEY_PREFIX)) data[key] = localStorage.getItem(key) ?? ''
  }
  return { app: 'passquest', version: 1, exportedAt: new Date().toISOString(), data }
}

export function downloadBackup() {
  const b = exportBackup()
  const blob = new Blob([JSON.stringify(b)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `passquest-backup-${b.exportedAt.slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** 読み込んだ内容を検証して保存する。成功したら保存したキーの数を返す */
export function restoreBackup(text: string): number {
  const b = JSON.parse(text) as Partial<Backup>
  if (b.app !== 'passquest' || typeof b.data !== 'object' || b.data === null) {
    throw new Error('PassQuest のバックアップファイルではありません')
  }
  const entries = Object.entries(b.data).filter(
    ([k, v]) => k.startsWith(KEY_PREFIX) && typeof v === 'string',
  )
  for (const [, v] of entries) JSON.parse(v) // 壊れた値が混じっていたら保存前に失敗させる
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(KEY_PREFIX)) localStorage.removeItem(key)
  }
  for (const [k, v] of entries) localStorage.setItem(k, v)
  return entries.length
}
