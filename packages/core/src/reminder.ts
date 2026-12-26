import { budgetRows } from './finance'
import type { Data } from './types'

// Pengingat: jam dalam menit sejak 00:00.
export type ReminderPrefs = { evening: { on: boolean; at: number }; morning: { on: boolean; at: number } }
type Reminder = { at: number; title: string; body: string; until?: string }
export const clock = (at: number) => `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`

// Satu notifikasi ringkas untuk semua kategori yang sudah 70% ke atas, judul mengikuti yang tertinggi.
export function budgetAlert(data: Data, month: string) {
  const hot = budgetRows(data, month).filter(r => r.limit && r.spent * 10 >= r.limit * 7)
    .map(r => ({ name: r.category.name, spent: r.spent, limit: r.limit, percent: Math.floor(r.spent * 100 / r.limit) }))
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
  const top = hot[0]
  if (!top) return null
  const title = top.spent > top.limit ? 'Budget terlewati' : top.spent === top.limit ? 'Budget habis'
    : `Budget sudah ${top.percent >= 90 ? 90 : top.percent >= 80 ? 80 : 70}%`
  const rest = hot.length - 3
  return { title, body: hot.slice(0, 3).map(r => `${r.name} ${r.percent}%`).join(', ') + (rest > 0 ? `, ${rest} lainnya` : '') }
}

// Pagi hanya dijadwalkan sampai akhir bulan ini: bulan depan budget mulai dari nol.
export function reminderPlan(data: Data, prefs: ReminderPrefs, today: string) {
  const month = today.slice(0, 7)
  const plan: { evening?: Reminder; morning?: Reminder } = {}
  if (prefs.evening.on) plan.evening = { at: prefs.evening.at, title: 'Sudah catat hari ini?', body: 'Catat pengeluaran hari ini sebelum lupa.' }
  const alert = prefs.morning.on && budgetAlert(data, month)
  if (alert) {
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
    plan.morning = { at: prefs.morning.at, ...alert, until: `${month}-${last}` }
  }
  return plan
}

