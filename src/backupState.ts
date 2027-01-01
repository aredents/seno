// Catatan backup di HP ini. Aturannya ada di engine (backupDue).
import { backupMark, hasRecords, type BackupState, type Data } from '@seno/core'
import { today } from './ui'

const KEY = 'cadangan'
export function loadBackup(): BackupState {
  try { return { every: 14, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { every: 14 } }
}
const store = (part: Partial<BackupState>) => localStorage.setItem(KEY, JSON.stringify({ ...loadBackup(), ...part }))

export const setBackupEvery = (every: number) => store({ every })
// Dipanggil setelah file benar-benar tersimpan, atau setelah restore dari file.
export const markBackup = (data: Data, at = today()) => store({ at, mark: backupMark(data) })
// Setelah restore/import dibatalkan, catatan file backup kembali seperti sebelumnya.
export const resetBackup = ({ at, mark }: BackupState) => store({ at, mark })
export function trackBackup(data: Data) {
  const state = loadBackup()
  if (!state.at && !state.since && hasRecords(data)) store({ since: today() })
}
