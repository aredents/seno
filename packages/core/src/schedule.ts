import { iso } from './finance'
import { insert } from './sql'
import type { Rule, Wallet } from './types'

type Every = NonNullable<Rule['every']>
// Tanggal yang melewati akhir bulan jatuh di hari terakhir. month mulai dari 0.
const monthDate = (y: number, month: number, d: number) => iso(Date.UTC(y, month, Math.min(d, new Date(Date.UTC(y, month + 1, 0)).getUTCDate())))
// Jadwal pertama pada atau setelah `from`. day: tanggal (bulanan) atau hari 0-6 (mingguan).
export function firstRun(every: Every, day: number, from: string) {
  const [y, m] = from.split('-').map(Number) as [number, number]
  if (every === 'day') return from
  if (every === 'week') return iso(Date.parse(from) + (day - new Date(from).getUTCDay() + 7) % 7 * 86_400_000)
  const here = monthDate(y, m - 1, day)
  return here >= from ? here : monthDate(y, m, day)
}
// Semua jadwal yang jatuh tempo, urut tanggal (pemasukan dulu). Pengeluaran yang saldonya kurang menunggu
// dan dicek lagi setelah jadwal berikutnya, karena pemasukan sesudahnya bisa mencukupi.
export function dueRuns(rules: Rule[], wallets: Wallet[], today: string) {
  const free = new Map(wallets.map(w => [w.id, w.balance - w.saved]))
  const queue = rules.filter(r => r.every && !r.paused).map(r => ({ ...r }))
  const runs: { rule: Rule; date: string }[] = [], moved = new Map<number, string>()
  while (runs.length < 1000) {
    const r = queue.filter(r => r.next! <= today && (r.kind === 'income' || r.amount <= free.get(r.wallet_id)!)).sort((a, b) => a.next!.localeCompare(b.next!) || Number(a.kind === 'expense') - Number(b.kind === 'expense'))[0]
    if (!r) break
    free.set(r.wallet_id, free.get(r.wallet_id)! + (r.kind === 'income' ? r.amount : -r.amount))
    runs.push({ rule: r, date: r.next! })
    r.next = firstRun(r.every!, r.day, iso(Date.parse(r.next!) + 86_400_000))
    moved.set(r.id, r.next)
  }
  return { runs, moved }
}
// Transaksi dan penanda jadwal disimpan dalam satu transaksi, jadi tidak dobel dan yang dihapus tidak dibuat ulang.
export function dueStatements(rules: Rule[], wallets: Wallet[], today: string) {
  const { runs, moved } = dueRuns(rules, wallets, today)
  return [
    ...runs.map(({ rule: r, date }) => insert('transactions', { kind: r.kind, amount: r.amount, wallet_id: r.wallet_id, to_wallet_id: null, category_id: r.category_id, priority: r.priority, note: r.note, date })),
    ...runs.map(({ rule, date }) => ({ statement: 'UPDATE rules SET last=? WHERE id=?', values: [date, rule.id] as unknown[] })),
    ...[...moved].map(([id, next]) => ({ statement: 'UPDATE rules SET next=? WHERE id=?', values: [next, id] as unknown[] })),
  ]
}


// Setelah jadwal dicatat, yang masih jatuh tempo berarti saldonya kurang. Yang terlama di atas.
export const delayedRules = (rules: Rule[], wallets: Wallet[], today: string) => rules
  .filter(r => r.every && !r.paused && r.next! <= today)
  .sort((a, b) => a.next!.localeCompare(b.next!))
  .map(rule => {
    const wallet = wallets.find(w => w.id === rule.wallet_id)!
    return { rule, wallet, short: Math.max(0, rule.amount - (wallet.balance - wallet.saved)) }
  })
