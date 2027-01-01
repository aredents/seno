import { budgetRows, iso, paidOf } from './finance'
import { L } from './i18n'
import type { Data } from './types'

// Pengingat: jam dalam menit sejak 00:00.
export type ReminderPrefs = { evening: { on: boolean; at: number }; morning: { on: boolean; at: number }; due: { on: boolean; at: number } }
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

const addDays = (date: string, n: number) => iso(Date.parse(date) + n * 86_400_000)

// Utang piutang bertenggat yang belum lunas, yang paling dekat di atas.
const openDebts = (data: Data) => data.debts.flatMap(d => {
  const rest = d.amount - paidOf(data.payments, d.id)
  return d.deadline && rest > 0 ? [{ ...d, deadline: d.deadline, rest }] : []
}).sort((a, b) => a.deadline.localeCompare(b.deadline))

// Daftar Beranda: sampai 7 hari ke depan, termasuk yang sudah terlambat.
export const dueSoon = (data: Data, today: string) => openDebts(data).filter(d => d.deadline <= addDays(today, 7))

// Satu notifikasi per hari: H-1 dan hari H. Tanpa nominal karena bisa terbaca di layar kunci.
export function dueDays(data: Data, today: string) {
  const list = openDebts(data), r = L.reminder
  const days = [...new Set(list.flatMap(d => [addDays(d.deadline, -1), d.deadline]))].filter(d => d >= today).sort()
  return days.map(day => {
    const now = list.filter(d => d.deadline === day)
    const next = list.filter(d => d.deadline === addDays(day, 1))
    const items = [...now.map(d => r.dueItem[d.kind](d.name)), ...next.map(d => r.dueItem[d.kind](d.name) + (now.length ? ` (${r.tomorrow})` : ''))]
    return { day, title: now.length ? r.dueToday : r.dueTomorrow, body: r.list(items.slice(0, 3), items.length - 3) }
  })
}

// Pagi hanya dijadwalkan sampai akhir bulan ini: bulan depan budget mulai dari nol.
export function reminderPlan(data: Data, prefs: ReminderPrefs, today: string) {
  const month = today.slice(0, 7)
  const plan: { evening?: Reminder; morning?: Reminder; due?: { at: number; days: ReturnType<typeof dueDays> } } = {}
  if (prefs.evening.on) plan.evening = { at: prefs.evening.at, title: L.reminder.eveningTitle, body: L.reminder.eveningBody }
  const alert = prefs.morning.on && budgetAlert(data, month)
  if (alert) {
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
    plan.morning = { at: prefs.morning.at, ...alert, until: `${month}-${last}` }
  }
  const days = prefs.due.on ? dueDays(data, today) : []
  if (days.length) plan.due = { at: prefs.due.at, days }
  return plan
}

