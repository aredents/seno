import { budgetRows } from './finance'
import { L } from './i18n'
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
  const r = L.reminder
  const title = top.spent > top.limit ? r.over : top.spent === top.limit ? r.full
    : r.reached(top.percent >= 90 ? 90 : top.percent >= 80 ? 80 : 70)
  return { title, body: r.list(hot.slice(0, 3).map(x => `${x.name} ${x.percent}%`), hot.length - 3) }
}

// Pagi hanya dijadwalkan sampai akhir bulan ini: bulan depan budget mulai dari nol.
export function reminderPlan(data: Data, prefs: ReminderPrefs, today: string) {
  const month = today.slice(0, 7)
  const plan: { evening?: Reminder; morning?: Reminder } = {}
  if (prefs.evening.on) plan.evening = { at: prefs.evening.at, title: L.reminder.eveningTitle, body: L.reminder.eveningBody }
  const alert = prefs.morning.on && budgetAlert(data, month)
  if (alert) {
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
    plan.morning = { at: prefs.morning.at, ...alert, until: `${month}-${last}` }
  }
  return plan
}

