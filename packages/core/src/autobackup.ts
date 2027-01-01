// Backup otomatis ke folder pilihan. Aturannya di sini; akses foldernya lewat FilesPlugin.java.
import { backupMark, hasRecords, toBackup } from './backup'
import type { Data } from './types'

export const KEEP = 5

export type BackupFolder = {
  list(): Promise<string[]>
  // Mengembalikan nama yang benar-benar dipakai; Android boleh mengubahnya kalau bentrok.
  write(name: string, text: string): Promise<string>
  remove(names: string[]): Promise<unknown>
}
// file = yang terakhir ditulis pemasangan ini, mark = sidik isinya.
export type AutoMemo = { file?: string; mark?: string }

const two = (n: number) => String(n).padStart(2, '0')
export const autoName = (prefix: string, at: Date) =>
  `${prefix}${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}.json`

// Tanggal di nama file buatan backup otomatis. File lain di folder itu tidak dikenali, jadi tidak pernah dihapus.
const dayOf = (prefix: string, name: string) =>
  name.startsWith(prefix) ? /^(\d{4}-\d{2}-\d{2})-\d{6}(?: \(\d+\))?\.json$/.exec(name.slice(prefix.length))?.[1] : undefined

// Yang dihapus setelah `written` tersimpan: file hari itu yang digantikannya, lalu semua di luar KEEP terbaru.
export function staleBackups(names: string[], prefix: string, written: string, previous?: string) {
  const day = dayOf(prefix, written)
  const others = names.filter(n => n !== written && dayOf(prefix, n)).sort().reverse()
  // Hanya file buatan pemasangan ini yang diganti. File hari ini dari sebelum pasang ulang tetap disimpan.
  const replaced = others.filter(n => n === previous && dayOf(prefix, n) === day)
  return [...replaced, ...others.filter(n => !replaced.includes(n)).slice(KEEP - 1)]
}

// Menulis hanya kalau ada isi yang belum ada di folder. undefined = tidak ada yang perlu ditulis.
export async function autoBackup(folder: BackupFolder, memo: AutoMemo, data: Data, now: Date, prefix: string): Promise<Required<AutoMemo> | undefined> {
  // Dibaca dulu walau data kosong, supaya folder yang tidak bisa dibuka langsung ketahuan.
  const names = await folder.list()
  if (!hasRecords(data)) return
  const mark = backupMark(data)
  if (mark === memo.mark && memo.file && names.includes(memo.file)) return
  const file = await folder.write(autoName(prefix, now), JSON.stringify(toBackup(data, now)))
  // File lama baru dihapus setelah yang baru tersimpan utuh. Gagal menghapus tidak membatalkan backup.
  await folder.remove(staleBackups(names, prefix, file, memo.file)).catch(() => {})
  return { file, mark }
}
