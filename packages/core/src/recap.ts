import { budgetRows, categorySplit, prioritySplit } from './finance'
import type { Data } from './types'

// Di minggu pertama yang dibuka adalah bulan yang baru selesai.
export const recapMonth = (today: string) => Number(today.slice(8)) > 7 ? today.slice(0, 7)
  : new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7)

// Ringkasan satu bulan. Transfer, setor target, dan utang piutang bukan pemasukan/pengeluaran.
// Bulan berjalan dibandingkan dengan bulan lalu sampai tanggal yang sama.
export function monthRecap(data: Data, month: string, today: string) {
  const running = month === today.slice(0, 7)
  const days = running ? Number(today.slice(8)) : new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
  const upTo = running ? days : 31
  const { prev, rows } = categorySplit(data, month, upTo)
  const txs = data.txs.filter(t => t.kind !== 'transfer' && t.date.startsWith(month))
  const sum = (list: Data['txs'], kind: string) => list.reduce((n, t) => n + (t.kind === kind ? t.amount : 0), 0)
  const before = data.txs.filter(t => t.date.startsWith(prev) && Number(t.date.slice(8)) <= upTo)
  const income = sum(txs, 'income'), expense = sum(txs, 'expense')
  const biggest = txs.filter(t => t.kind === 'expense').sort((a, b) => b.amount - a.amount)[0]
  const budgets = budgetRows(data, month).filter(b => b.limit)
  return {
    month, prev, running, days, income, expense, count: txs.length, daily: Math.round(expense / days),
    prevIncome: sum(before, 'income'), prevExpense: sum(before, 'expense'),
    categories: rows.filter(c => c.amount), priority: prioritySplit(data.txs, month),
    biggest: biggest && { amount: biggest.amount, name: biggest.note || data.categories.find(c => c.id === biggest.category_id)?.name || '' },
    budgets: budgets.length, over: budgets.filter(b => b.spent > b.limit).length,
    saved: data.moves.reduce((n, m) => n + (m.date.startsWith(month) ? m.amount : 0), 0),
  }
}
export type Recap = ReturnType<typeof monthRecap>
