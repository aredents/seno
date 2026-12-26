// Logika export, import, dan backup. Murni (tanpa Capacitor) supaya bisa dites di Node.
import type { Budget, Category, Debt, Payment, Move, Rule, Target, Tx, Wallet } from './db'

export type Data = { wallets: Wallet[]; categories: Category[]; txs: Required<Tx>[]; targets: Target[]; moves: Move[]; budgets: Budget[]; rules: Rule[]; debts: Debt[]; payments: Payment[] }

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
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

// 6 bulan yang berakhir di `end`.
export const cashFlow = (txs: Data['txs'], end: string) => Array.from({ length: 6 }, (_, i) => {
  const month = iso(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5)) - 1 + i - 5, 1)).slice(0, 7)
  const total = (kind: Tx['kind']) => txs.reduce((n, t) => n + (t.kind === kind && t.date.startsWith(month) ? t.amount : 0), 0)
  return { month, income: total('income'), expense: total('expense') }
})

export function prioritySplit(txs: Data['txs'], month: string) {
  const spent = txs.filter(t => t.kind === 'expense' && t.date.startsWith(month))
  return [...Object.entries(PRIO), ['none', 'Tanpa label'] as const].map(([key, name]) =>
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

// Saldo bisa dipakai per hari untuk sparkline. Tanggal di depan dihitung hari ini agar ujungnya sama dengan angka utama.
export function usableTrend(data: Pick<Data, 'wallets' | 'txs' | 'moves' | 'debts' | 'payments'>, today: string, days = 30) {
  const changes = [...[...data.txs, ...debtFlows(data)].map(t => [t.date, signed(t)] as const), ...data.moves.map(m => [m.date, -m.amount] as const)]
  const base = data.wallets.reduce((n, w) => n + w.initial_balance, 0)
  return Array.from({ length: days }, (_, i) => {
    const date = iso(Date.parse(today) - (days - 1 - i) * 86_400_000)
    return changes.reduce((n, [d, v]) => n + ((d < today ? d : today) <= date ? v : 0), base)
  })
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
// Semua jadwal yang jatuh tempo, urut tanggal (pemasukan dulu). Pengeluaran yang saldonya kurang ditunda.
export function dueRuns(rules: Rule[], wallets: Wallet[], today: string) {
  const free = new Map(wallets.map(w => [w.id, w.balance - w.saved]))
  let queue = rules.filter(r => r.every && !r.paused).map(r => ({ ...r }))
  const runs: { rule: Rule; date: string }[] = [], moved = new Map<number, string>()
  while (runs.length < 1000) {
    const r = queue.filter(r => r.next! <= today).sort((a, b) => a.next!.localeCompare(b.next!) || Number(a.kind === 'expense') - Number(b.kind === 'expense'))[0]
    if (!r) break
    const left = free.get(r.wallet_id)!
    if (r.kind === 'expense' && r.amount > left) { queue = queue.filter(x => x !== r); continue }
    free.set(r.wallet_id, left + (r.kind === 'income' ? r.amount : -r.amount))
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
    ...[...moved].map(([id, next]) => ({ statement: 'UPDATE rules SET next=? WHERE id=?', values: [next, id] as unknown[] })),
  ]
}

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

export type Period = 'month' | 'year' | 'all'
export type ImportRow = Omit<Tx, 'id' | 'category_id'> & { category: string | null }
export type NewCategory = Omit<Category, 'id'>

export const KIND = { expense: 'Keluar', income: 'Masuk', transfer: 'Transfer' } as const
export const TYPE = { cash: 'Cash', bank: 'Bank', ewallet: 'E-wallet' } as const
export const PRIO = { must: 'Must', need: 'Need', want: 'Want' } as const

const HEADERS = ['Tanggal', 'Jenis', 'Nominal', 'Dompet', 'Ke dompet', 'Kategori', 'Prioritas', 'Catatan']
const MAX = 9_999_999_999_999 // sama dengan batas 13 digit di form

const head = (titles: string[]) => titles.map(value => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E8EAED' }))
const bold = (value: string) => ({ value, fontWeight: 'bold' as const })
const num = (value: number) => ({ value, type: Number, format: '#,##0' })
const cols = (...widths: number[]) => widths.map(width => ({ width }))

function txSheet(data: Data, txs: Required<Tx>[]) {
  const wallet = (id: number | null) => data.wallets.find(w => w.id === id)?.name ?? null
  return {
    sheet: 'Transaksi', stickyRowsCount: 1, columns: cols(13, 11, 16, 18, 18, 18, 11, 40),
    data: [head(HEADERS), ...txs.map(t => [
      { value: new Date(t.date + 'T00:00Z'), type: Date, format: 'yyyy-mm-dd' },
      KIND[t.kind], num(t.amount), wallet(t.wallet_id), wallet(t.to_wallet_id),
      data.categories.find(c => c.id === t.category_id)?.name ?? null,
      t.priority ? PRIO[t.priority as keyof typeof PRIO] : null,
      t.note || null,
    ])],
  }
}

const nextMonth = (m: string) => {
  const [y, n] = m.split('-').map(Number) as [number, number]
  return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`
}

export function exportSheets(data: Data, period: Period, today: string) {
  const prefix = period === 'month' ? today.slice(0, 7) : period === 'year' ? today.slice(0, 4) : ''
  const txs = data.txs.filter(t => t.date.startsWith(prefix)).reverse() // lama ke baru
  const total = (list: Required<Tx>[]) => list.reduce((n, t) => n + t.amount, 0)
  const income = total(txs.filter(t => t.kind === 'income'))
  const expenses = txs.filter(t => t.kind === 'expense')
  const perCategory = [null, ...data.categories.map(c => c.id)]
    .map(id => [data.categories.find(c => c.id === id)?.name ?? 'Tanpa kategori', total(expenses.filter(t => t.category_id === id))] as const)
    .filter(([, n]) => n).sort((a, b) => b[1] - a[1])
  const label = period === 'all' ? 'Semua' : period === 'year' ? prefix
    : new Date(today + 'T00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const summary = {
    sheet: 'Ringkasan', columns: cols(28, 18),
    data: [
      [bold('Periode'), label], [],
      ['Masuk', num(income)], ['Keluar', num(total(expenses))], ['Selisih', num(income - total(expenses))],
      ['Total saldo saat ini', num(data.wallets.reduce((n, w) => n + w.balance, 0))], [],
      head(['Keluar per kategori', 'Jumlah']), ...perCategory.map(([name, n]) => [name, num(n)]), [],
      head(['Keluar per prioritas', 'Jumlah']),
      ...Object.entries(PRIO).map(([key, name]) => [name, num(total(expenses.filter(t => t.priority === key)))]),
      ['Tanpa label', num(total(expenses.filter(t => !t.priority)))],
    ],
  }
  const wallets = {
    sheet: 'Dompet', stickyRowsCount: 1, columns: cols(22, 12, 16, 18, 16, 16),
    data: [head(['Nama', 'Tipe', 'Saldo awal', 'Saldo saat ini', 'Di target', 'Bisa dipakai']),
      ...data.wallets.map(w => [w.name, TYPE[w.type], num(w.initial_balance), num(w.balance), num(w.saved), num(w.balance - w.saved)])],
  }
  const targets = {
    sheet: 'Target', stickyRowsCount: 1, columns: cols(28, 16, 16, 13),
    data: [head(['Nama', 'Target', 'Terkumpul', 'Tenggat']),
      ...data.targets.map(t => [t.name, num(t.amount), num(savedIn(data.moves, t.id)), t.deadline])],
  }
  // Bulan yang ikut: bulan ini, Januari sampai sekarang, atau sejak budget pertama.
  const last = today.slice(0, 7)
  const months: string[] = []
  let m = period === 'month' ? last : period === 'year' ? `${prefix}-01` : data.budgets.map(b => b.month).sort()[0] ?? last
  for (; m <= last; m = nextMonth(m)) months.push(m)
  const budgets = {
    sheet: 'Budget', stickyRowsCount: 1, columns: cols(11, 24, 16, 16, 16),
    data: [head(['Bulan', 'Kategori', 'Limit', 'Terpakai', 'Sisa']),
      ...months.flatMap(month => budgetRows(data, month).filter(r => r.limit)
        .map(r => [month, r.category.name, num(r.limit), num(r.spent), num(r.limit - r.spent)]))],
  }
  const rules = {
    sheet: 'Jadwal', stickyRowsCount: 1, columns: cols(24, 11, 16, 18, 14, 13),
    data: [head(['Nama', 'Jenis', 'Nominal', 'Dompet', 'Jadwal', 'Berikutnya']),
      ...data.rules.map(r => [r.name || r.note || null, KIND[r.kind], num(r.amount), data.wallets.find(w => w.id === r.wallet_id)?.name ?? null,
        r.every ? { day: 'Harian', week: 'Mingguan', month: 'Bulanan' }[r.every] : 'Shortcut', r.next])],
  }
  const debts = {
    sheet: 'Utang Piutang', stickyRowsCount: 1, columns: cols(24, 10, 16, 16, 16, 18, 13, 13),
    data: [head(['Nama', 'Jenis', 'Nominal', 'Terbayar', 'Sisa', 'Dompet', 'Tanggal', 'Tenggat']),
      ...data.debts.map(d => { const paid = paidOf(data.payments, d.id); return [d.name, d.kind === 'owe' ? 'Utang' : 'Piutang', num(d.amount), num(paid), num(d.amount - paid), data.wallets.find(w => w.id === d.wallet_id)?.name ?? null, d.date, d.deadline] })],
  }
  return [summary, txSheet(data, txs), wallets, targets, budgets, rules, debts]
}

export function templateSheets(data: Data) {
  const lists = [Object.values(KIND), data.wallets.map(w => w.name),
    data.categories.filter(c => c.kind === 'expense').map(c => c.name),
    data.categories.filter(c => c.kind === 'income').map(c => c.name), Object.values(PRIO)] as string[][]
  const options = {
    sheet: 'Isian', columns: cols(12, 18, 20, 20, 12),
    data: [head(['Jenis', 'Dompet', 'Kategori keluar', 'Kategori masuk', 'Prioritas']),
      ...Array.from({ length: Math.max(...lists.map(l => l.length)) }, (_, i) => lists.map(l => l[i] ?? null))],
  }
  return [txSheet(data, []), options]
}

const text = (v: unknown) => v == null ? '' : String(v).trim()
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const keyOf = <T,>(labels: Record<string, string>, v: string) => Object.keys(labels).find(k => same(labels[k]!, v)) as T | undefined

// Menerima tanggal Excel, 2026-12-24, atau 24/12/2026.
function toDate(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
  const s = text(v), iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), local = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(s)
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : local ? [local[3], local[2], local[1]] : []
  if (!y) return null
  const out = `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`
  const check = new Date(out + 'T00:00Z')
  return !Number.isNaN(check.getTime()) && check.toISOString().startsWith(out) ? out : null // tolak 31 Februari
}
const isAmount = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= MAX
function toAmount(v: unknown): number | null {
  const n = typeof v === 'number' ? v : /^(\d+|\d{1,3}(\.\d{3})+)$/.test(text(v)) ? Number(text(v).replaceAll('.', '')) : NaN
  return isAmount(n) ? n : null
}

// Semua atau tidak sama sekali: kalau ada errors, jangan simpan apa pun.
export function parseImport(rows: unknown[][], data: Data) {
  if (!HEADERS.every((h, i) => same(text(rows[0]?.[i]), h))) throw new Error('Bukan template Seno')
  const txs: ImportRow[] = [], categories: NewCategory[] = [], errors: string[] = []
  let skipped = 0

  // Baris yang sudah ada di aplikasi dilewati, sebanyak jumlah yang sudah ada.
  const signature = (t: ImportRow) => JSON.stringify([t.date, t.kind, t.amount, t.wallet_id, t.to_wallet_id, t.category?.toLowerCase() ?? '', t.priority, t.note])
  const existing = new Map<string, number>()
  for (const t of data.txs) {
    const k = signature({ ...t, category: data.categories.find(c => c.id === t.category_id)?.name ?? null })
    existing.set(k, (existing.get(k) ?? 0) + 1)
  }

  rows.slice(1).forEach((row, i) => {
    if (row.every(v => !text(v))) return
    const fail = (message: string) => { errors.push(`Baris ${i + 2}: ${message}`) }
    const [rawDate, rawKind, rawAmount] = row
    const [, , , from, to, category, prio, note] = row.map(text) as string[]
    const date = toDate(rawDate), kind = keyOf<Tx['kind']>(KIND, text(rawKind)), amount = toAmount(rawAmount)
    if (!date) return fail('tanggal tidak valid')
    if (!kind) return fail('jenis harus Keluar, Masuk, atau Transfer')
    if (!amount) return fail('nominal harus bilangan bulat di atas 0')
    const wallet = (name = '') => {
      const found = data.wallets.filter(w => same(w.name, name))
      if (found.length === 1) return found[0]!.id
      fail(found.length ? `ada lebih dari satu dompet "${name}"` : `dompet "${name}" tidak ada`)
    }
    const wallet_id = wallet(from)
    if (!wallet_id) return
    let to_wallet_id: number | null = null
    if (kind === 'transfer') {
      const id = wallet(to)
      if (!id) return
      if (id === wallet_id) return fail('dompet tujuan harus berbeda')
      to_wallet_id = id
    } else if (to) return fail('"Ke dompet" hanya untuk Transfer')
    let priority: string | null = null
    if (kind === 'expense' && prio) {
      priority = keyOf<string>(PRIO, prio) ?? null
      if (!priority) return fail('prioritas harus Must, Need, atau Want')
    }
    if ((note ?? '').length > 120) return fail('catatan lebih dari 120 huruf')
    let name: string | null = null
    if (kind !== 'transfer' && category) {
      if (category.length > 40) return fail('nama kategori lebih dari 40 huruf')
      const known = [...data.categories, ...categories].find(c => c.kind === kind && same(c.name, category))
      if (!known) categories.push({ name: category, kind })
      name = known?.name ?? category
    }
    const tx: ImportRow = { date, kind, amount, wallet_id, to_wallet_id, category: name, priority, note: note ?? '' }
    const k = signature(tx), left = existing.get(k) ?? 0
    if (left) { existing.set(k, left - 1); skipped++ } else txs.push(tx)
  })
  return { txs, categories, skipped, errors }
}

export type Backup = { app: 'seno'; version: 1 | 2 | 3 | 4 | 5 | 6; debts: Debt[]; payments: Payment[]; rules: Rule[]; budgets: Budget[]; targets: Target[]; moves: Move[]; exported_at: string; wallets: Omit<Wallet, 'balance' | 'saved'>[]; categories: Category[]; transactions: Required<Tx>[] }

export const toBackup = (data: Data, now: Date): Backup => ({
  app: 'seno', version: 6, debts: data.debts, payments: data.payments, rules: data.rules, budgets: data.budgets, targets: data.targets, moves: data.moves, exported_at: now.toISOString(),
  wallets: data.wallets.map(({ balance, saved, ...w }) => w), categories: data.categories, transactions: data.txs,
})

// Diperiksa penuh sebelum data lama disentuh.
export function parseBackup(json: string): Backup {
  let b: any
  try { b = JSON.parse(json) } catch { throw new Error('File bukan JSON') }
  if (b?.app !== 'seno' && b?.app !== 'montra') throw new Error('Bukan backup Seno') // 'montra' = nama lama
  b.app = 'seno'
  if (![1, 2, 3, 4, 5, 6].includes(b.version)) throw new Error('Versi backup tidak didukung')
  if (b.version === 1) { b.targets = []; b.moves = [] } // backup lama belum punya target
  if (b.version < 3) b.budgets = [] // atau budget
  if (b.version < 5) b.rules = []
  if (b.version < 6) { b.debts = []; b.payments = [] }
  // Versi lama bisa menyimpan jadwal bulanan bertanggal 0, yang jalannya sama dengan akhir bulan.
  if (Array.isArray(b.rules)) for (const r of b.rules) if (r?.every === 'month' && r.day === 0) r.day = 31
  const broken = () => new Error('Isi backup rusak')
  const ids = (list: any): Set<number> => {
    if (!Array.isArray(list) || !list.every(x => Number.isSafeInteger(x?.id) && x.id > 0)) throw broken()
    const set = new Set<number>(list.map(x => x.id))
    if (set.size !== list.length) throw broken()
    return set
  }
  const wallets = ids(b.wallets), categories = ids(b.categories)
  ids(b.transactions)
  const targets = ids(b.targets)
  ids(b.moves)
  ids(b.budgets)
  ids(b.rules)
  const debts = ids(b.debts)
  ids(b.payments)
  const name = (x: any) => typeof x.name === 'string' && x.name.trim() !== ''
  const ok = wallets.size > 0
    && b.wallets.every((w: any) => name(w) && Object.hasOwn(TYPE, w.type) && Number.isSafeInteger(w.initial_balance))
    && b.categories.every((c: any) => name(c) && (c.kind === 'income' || c.kind === 'expense'))
    && b.transactions.every((t: any) => Object.hasOwn(KIND, t.kind) && isAmount(t.amount)
      && typeof t.date === 'string' && toDate(t.date) === t.date && typeof t.note === 'string'
      && wallets.has(t.wallet_id) && (t.kind === 'transfer' ? wallets.has(t.to_wallet_id) && t.to_wallet_id !== t.wallet_id : t.to_wallet_id === null)
      && (t.category_id === null || categories.has(t.category_id)) && (t.priority === null || Object.hasOwn(PRIO, t.priority)))
  const held = new Map<string, number>()
  const targetsOk = b.targets.every((t: any) => name(t) && isAmount(t.amount) && (t.deadline === null || toDate(t.deadline) === t.deadline))
    && b.moves.every((m: any) => {
      const key = `${m.target_id}:${m.wallet_id}`
      held.set(key, (held.get(key) ?? 0) + m.amount)
      return targets.has(m.target_id) && wallets.has(m.wallet_id) && isAmount(Math.abs(m.amount)) && toDate(m.date) === m.date
    }) && [...held.values()].every(n => n >= 0)
  const expense = new Set(ok ? b.categories.filter((c: any) => c.kind === 'expense').map((c: any) => c.id) : [])
  const slots = new Set<string>()
  const budgetsOk = b.budgets.every((x: any) => {
    const key = `${x.category_id}:${x.month}`
    if (slots.has(key)) return false
    slots.add(key)
    return expense.has(x.category_id) && /^\d{4}-(0[1-9]|1[0-2])$/.test(x.month) && (x.amount === 0 || isAmount(x.amount))
  })
  const rulesOk = ok && b.rules.every((r: any) => typeof r.name === 'string' && typeof r.note === 'string' && Object.hasOwn(KIND, r.kind) && isAmount(r.amount)
    && wallets.has(r.wallet_id) && (r.kind === 'transfer' ? wallets.has(r.to_wallet_id) && r.to_wallet_id !== r.wallet_id && r.every === null : r.to_wallet_id === null)
    && (r.category_id === null || categories.has(r.category_id)) && (r.priority === null || Object.hasOwn(PRIO, r.priority))
    && Number.isInteger(r.day) && r.day >= 0 && r.day <= 31 && (r.paused === 0 || r.paused === 1)
    && (r.every === null || (['day', 'week', 'month'].includes(r.every) && toDate(r.next) === r.next && r.next !== null && (r.every !== 'month' || r.day > 0))))
  const source = (x: any) => (x.wallet_id === null || wallets.has(x.wallet_id)) && isAmount(x.amount) && toDate(x.date) === x.date && x.date !== null
  const debtsOk = b.debts.every((d: any) => name(d) && (d.kind === 'owe' || d.kind === 'lend') && source(d) && (d.deadline === null || toDate(d.deadline) === d.deadline))
    && b.payments.every((p: any) => debts.has(p.debt_id) && source(p))
    && b.debts.every((d: any) => paidOf(b.payments, d.id) <= d.amount)
  if (!debtsOk || !ok || !targetsOk || !budgetsOk || !rulesOk) throw broken()
  return b as Backup
}

type Statement = { statement: string; values: unknown[] }
const insert = (table: string, row: Record<string, unknown>): Statement =>
  ({ statement: `INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => '?')})`, values: Object.values(row) })

// Kolom ditulis satu per satu supaya isi file tidak pernah menjadi bagian dari SQL.
export const restoreStatements = (b: Backup): Statement[] => [
  ...['payments', 'debts', 'rules', 'budgets', 'moves', 'targets', 'transactions', 'categories', 'wallets'].map(t => ({ statement: `DELETE FROM ${t}`, values: [] })),
  ...b.wallets.map(({ id, name, type, initial_balance }) => insert('wallets', { id, name, type, initial_balance })),
  ...b.categories.map(({ id, name, kind, icon }) => insert('categories', { id, name, kind, icon: typeof icon === 'string' ? icon : null })),
  ...b.transactions.map(({ id, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, date }) =>
    insert('transactions', { id, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, date })),
  ...b.rules.map(({ id, name, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, every, day, next, paused }) =>
    insert('rules', { id, name, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, every, day, next, paused })),
  ...b.debts.map(({ id, kind, name, amount, wallet_id, date, deadline }) => insert('debts', { id, kind, name, amount, wallet_id, date, deadline })),
  ...b.payments.map(({ id, debt_id, amount, wallet_id, date }) => insert('payments', { id, debt_id, amount, wallet_id, date })),
  ...b.budgets.map(({ id, category_id, month, amount }) => insert('budgets', { id, category_id, month, amount })),
  ...b.targets.map(({ id, name, amount, deadline }) => insert('targets', { id, name, amount, deadline })),
  ...b.moves.map(({ id, target_id, wallet_id, amount, date }) => insert('moves', { id, target_id, wallet_id, amount, date })),
]

export const importStatements = (categories: NewCategory[], txs: ImportRow[]): Statement[] => [
  ...categories.map(({ name, kind }) => insert('categories', { name, kind })),
  ...txs.map(t => ({
    statement: `INSERT INTO transactions(kind,amount,wallet_id,to_wallet_id,category_id,priority,note,date)
      VALUES(?,?,?,?,(SELECT id FROM categories WHERE name=? AND kind=? ORDER BY id LIMIT 1),?,?,?)`,
    values: [t.kind, t.amount, t.wallet_id, t.to_wallet_id, t.category, t.kind, t.priority, t.note, t.date],
  })),
]
