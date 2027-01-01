import { L } from './i18n'
import type { Category, Data, Move, Payment, Tx, Wallet } from './types'

export const paidOf = (payments: Payment[], debt: number) => payments.reduce((n, p) => n + (p.debt_id === debt ? p.amount : 0), 0)
// Arus uang utang piutang per dompet. Ikut saldo, tidak ikut masuk/keluar, grafik arus, atau budget.
export function debtFlows({ debts, payments }: Pick<Data, 'debts' | 'payments'>) {
  const flow = (debt_id: number, income: boolean, x: { amount: number; wallet_id: number | null; date: string }) =>
    x.wallet_id === null ? [] : [{ debt_id, kind: income ? 'income' as const : 'expense' as const, amount: x.amount, wallet_id: x.wallet_id, to_wallet_id: null, date: x.date }]
  return [
    ...debts.flatMap(d => flow(d.id, d.kind === 'owe', d)),
    ...payments.flatMap(p => flow(p.debt_id, debts.find(d => d.id === p.debt_id)?.kind === 'lend', p)),
  ]
}

// Utang piutang sebagai baris Catatan: tercatat di harinya, tetapi bukan masuk atau keluar.
// `key` = tabel + id, supaya tidak bentrok dengan transaksi.
export type DebtEntry = { key: string; debt_id: number; kind: 'borrow' | 'lend' | 'pay' | 'receive'; income: boolean; name: string; amount: number; wallet_id: number | null; date: string }
// Terbaru di atas. Di tanggal yang sama, pembayaran di atas catatan utangnya.
export function debtEntries({ debts, payments }: Pick<Data, 'debts' | 'payments'>): DebtEntry[] {
  const byId = new Map(debts.map(d => [d.id, d]))
  return [
    ...payments.flatMap((p): DebtEntry[] => {
      const d = byId.get(p.debt_id)
      return d ? [{ key: 'payments' + p.id, debt_id: d.id, kind: d.kind === 'owe' ? 'pay' : 'receive', income: d.kind === 'lend', name: d.name, amount: p.amount, wallet_id: p.wallet_id, date: p.date }] : []
    }),
    ...[...debts].reverse().map((d): DebtEntry => ({ key: 'debts' + d.id, debt_id: d.id, kind: d.kind === 'owe' ? 'borrow' : 'lend', income: d.kind === 'owe', name: d.name, amount: d.amount, wallet_id: d.wallet_id, date: d.date })),
  ].sort((a, b) => b.date.localeCompare(a.date))
}

// Limit dan pemakaian tiap kategori pengeluaran di satu bulan. limit 0 = tanpa budget.
export function budgetRows(data: Data, month: string) {
  return data.categories.filter(c => c.kind === 'expense').map(category => {
    let from = '', limit = 0
    for (const b of data.budgets) if (b.category_id === category.id && b.month <= month && b.month >= from) { from = b.month; limit = b.amount }
    const spent = data.txs.reduce((n, t) => n + (t.kind === 'expense' && t.category_id === category.id && t.date.startsWith(month) ? t.amount : 0), 0)
    return { category, limit, spent }
  })
}
// Kuning mulai 80%, merah kalau sudah lewat limit.
export const budgetTone = (spent: number, limit: number) => spent > limit ? 'over' : spent * 5 >= limit * 4 ? 'warn' : undefined

// Grafik: hanya Masuk dan Keluar yang dihitung. Transfer dan setor target tidak mengubah total saldo.
const signed = (t: Pick<Tx, 'kind' | 'amount'>) => t.kind === 'income' ? t.amount : t.kind === 'expense' ? -t.amount : 0
export const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

// 6 bulan yang berakhir di `end`.
export const cashFlow = (txs: Data['txs'], end: string) => Array.from({ length: 6 }, (_, i) => {
  const month = iso(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5)) - 1 + i - 5, 1)).slice(0, 7)
  const total = (kind: Tx['kind']) => txs.reduce((n, t) => n + (t.kind === kind && t.date.startsWith(month) ? t.amount : 0), 0)
  return { month, income: total('income'), expense: total('expense') }
})

export function prioritySplit(txs: Data['txs'], month: string) {
  const spent = txs.filter(t => t.kind === 'expense' && t.date.startsWith(month))
  return [...Object.entries(L.priority), ['none', L.noLabel] as const].map(([key, name]) =>
    ({ key, name, amount: spent.reduce((n, t) => n + ((t.priority ?? 'none') === key ? t.amount : 0), 0) }))
}

// Total saldo (termasuk dana target) per hari, `months` bulan ke belakang.
// Mulai paling awal sehari sebelum transaksi pertama.
export function balanceTrend(data: Pick<Data, 'wallets' | 'txs' | 'debts' | 'payments'>, months: number, today: string) {
  const all = [...data.txs, ...debtFlows(data)]
  if (!all.length) return []
  const DAY = 86_400_000
  const [y, m, d] = today.split('-').map(Number) as [number, number, number]
  const lastDay = new Date(Date.UTC(y, m - months, 0)).getUTCDate()
  const first = all.reduce((a, t) => t.date < a ? t.date : a, today)
  const from = Math.max(Date.UTC(y, m - 1 - months, Math.min(d, lastDay)), Date.parse(first) - DAY)
  const start = iso(from)
  let total = data.wallets.reduce((n, w) => n + w.initial_balance, 0)
  const change = new Map<string, number>()
  for (const t of all) {
    const at = t.date < today ? t.date : today // tanggal depan dihitung hari ini, sama seperti saldo
    if (at <= start) total += signed(t)
    else change.set(at, (change.get(at) ?? 0) + signed(t))
  }
  const points = [{ date: start, total }]
  for (let at = from + DAY; at <= Date.parse(today); at += DAY) {
    const date = iso(at)
    points.push({ date, total: total += change.get(date) ?? 0 })
  }
  return points
}

// Kategori yang paling sering dipakai; yang imbang mengikuti urutan dibuat. `keep` selalu ikut tampil.
export function frequent(items: Category[], txs: Data['txs'], keep: number | null, limit = 5) {
  const used = new Map<number | null, number>()
  for (const t of txs) used.set(t.category_id, (used.get(t.category_id) ?? 0) + 1)
  const top = [...items].sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0)).slice(0, limit)
  const kept = items.find(c => c.id === keep)
  if (kept && !top.includes(kept)) top[top.length - 1] = kept
  return top
}
export const savedIn = (moves: Move[], target: number, wallet?: number) =>
  moves.reduce((n, m) => n + (m.target_id === target && (wallet === undefined || m.wallet_id === wallet) ? m.amount : 0), 0)

// Dana target di satu dompet yang masih bisa ditarik per `date`: saldo terendah sejak tanggal itu,
// supaya tarikan bertanggal mundur tidak mendahului setorannya.
export function spareSince(moves: Move[], target: number, wallet: number, date: string) {
  const own = moves.filter(m => m.target_id === target && m.wallet_id === wallet)
  const at = (end: string) => own.reduce((n, m) => n + (m.date <= end ? m.amount : 0), 0)
  return Math.min(at(date), ...own.filter(m => m.date > date).map(m => at(m.date)))
}

// Dompet pertama yang saldo bisa dipakainya jadi minus akibat perubahan ini.
type Delta = Pick<Tx, 'kind' | 'amount' | 'wallet_id' | 'to_wallet_id'>
export function short(wallets: Wallet[], add: Delta[], drop: Delta[] = []) {
  const change = new Map<number, number>()
  const put = (id: number, n: number) => change.set(id, (change.get(id) ?? 0) + n)
  for (const [list, sign] of [[add, 1], [drop, -1]] as const) for (const t of list) {
    put(t.wallet_id, sign * (t.kind === 'income' ? t.amount : -t.amount))
    if (t.to_wallet_id) put(t.to_wallet_id, sign * t.amount)
  }
  return wallets.find(w => { const n = change.get(w.id) ?? 0; return n < 0 && w.balance - w.saved + n < 0 })
}

// Pengeluaran per kategori di satu bulan, dibanding bulan sebelumnya sampai tanggal `upTo`.
export function categorySplit({ txs, categories }: Pick<Data, 'txs' | 'categories'>, month: string, upTo = 31) {
  const prev = iso(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 2, 1)).slice(0, 7)
  const rows = new Map<number | null, { amount: number; before: number }>()
  for (const t of txs) {
    if (t.kind !== 'expense') continue
    const now = t.date.startsWith(month)
    if (!now && !(t.date.startsWith(prev) && Number(t.date.slice(8, 10)) <= upTo)) continue
    const row = rows.get(t.category_id) ?? { amount: 0, before: 0 }
    row[now ? 'amount' : 'before'] += t.amount
    rows.set(t.category_id, row)
  }
  return { prev, rows: [...rows].map(([id, r]) => ({ id, category: categories.find(c => c.id === id), ...r })).sort((a, b) => b.amount - a.amount || b.before - a.before) }
}
