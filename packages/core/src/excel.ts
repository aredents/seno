import { budgetRows, paidOf, savedIn } from './finance'
import { findNamed } from './defaults'
import { L, MESSAGES } from './i18n'
import { insert } from './sql'
import type { Category, Data, Statement, Tx } from './types'

export type Period = 'month' | 'year' | 'all'
export type ImportRow = Omit<Tx, 'id' | 'category_id'> & { category: string | null }
export type NewCategory = Omit<Category, 'id'>

const MAX = 9_999_999_999_999 // sama dengan batas 13 digit di form

const head = (titles: string[]) => titles.map(value => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E8EAED' }))
const bold = (value: string) => ({ value, fontWeight: 'bold' as const })
const num = (value: number) => ({ value, type: Number, format: '#,##0' })
const cols = (...widths: number[]) => widths.map(width => ({ width }))

function txSheet(data: Data, txs: Required<Tx>[]) {
  const wallet = (id: number | null) => data.wallets.find(w => w.id === id)?.name ?? null
  return {
    sheet: L.excel.sheets.tx, stickyRowsCount: 1, columns: cols(13, 11, 16, 18, 18, 18, 11, 40),
    data: [head(L.excel.txHeaders), ...txs.map(t => [
      { value: new Date(t.date + 'T00:00Z'), type: Date, format: 'yyyy-mm-dd' },
      L.kind[t.kind], num(t.amount), wallet(t.wallet_id), wallet(t.to_wallet_id),
      data.categories.find(c => c.id === t.category_id)?.name ?? null,
      t.priority ? L.priority[t.priority as keyof typeof L.priority] : null,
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
    .map(id => [data.categories.find(c => c.id === id)?.name ?? L.noCategory, total(expenses.filter(t => t.category_id === id))] as const)
    .filter(([, n]) => n).sort((a, b) => b[1] - a[1])
  const x = L.excel
  const label = period === 'all' ? x.all : period === 'year' ? prefix : L.date.monthYear(Number(today.slice(5, 7)) - 1, Number(today.slice(0, 4)))
  const summary = {
    sheet: x.sheets.summary, columns: cols(28, 18),
    data: [
      [bold(x.period), label], [],
      [L.kind.income, num(income)], [L.kind.expense, num(total(expenses))], [x.net, num(income - total(expenses))],
      [x.balanceNow, num(data.wallets.reduce((n, w) => n + w.balance, 0))], [],
      head([x.byCategory, x.total]), ...perCategory.map(([name, n]) => [name, num(n)]), [],
      head([x.byPriority, x.total]),
      ...Object.entries(L.priority).map(([key, name]) => [name, num(total(expenses.filter(t => t.priority === key)))]),
      [L.noLabel, num(total(expenses.filter(t => !t.priority)))],
    ],
  }
  const wallets = {
    sheet: x.sheets.wallets, stickyRowsCount: 1, columns: cols(22, 12, 16, 18, 16, 16),
    data: [head(x.walletHeaders),
      ...data.wallets.map(w => [w.name, L.walletType[w.type], num(w.initial_balance), num(w.balance), num(w.saved), num(w.balance - w.saved)])],
  }
  const targets = {
    sheet: x.sheets.targets, stickyRowsCount: 1, columns: cols(28, 16, 16, 13),
    data: [head(x.targetHeaders),
      ...data.targets.map(t => [t.name, num(t.amount), num(savedIn(data.moves, t.id)), t.deadline])],
  }
  // Bulan yang ikut: bulan ini, Januari sampai sekarang, atau sejak budget pertama.
  const last = today.slice(0, 7)
  const months: string[] = []
  let m = period === 'month' ? last : period === 'year' ? `${prefix}-01` : data.budgets.map(b => b.month).sort()[0] ?? last
  for (; m <= last; m = nextMonth(m)) months.push(m)
  const budgets = {
    sheet: x.sheets.budgets, stickyRowsCount: 1, columns: cols(11, 24, 16, 16, 16),
    data: [head(x.budgetHeaders),
      ...months.flatMap(month => budgetRows(data, month).filter(r => r.limit)
        .map(r => [month, r.category.name, num(r.limit), num(r.spent), num(r.limit - r.spent)]))],
  }
  const rules = {
    sheet: x.sheets.rules, stickyRowsCount: 1, columns: cols(24, 11, 16, 18, 14, 13),
    data: [head(x.ruleHeaders),
      ...data.rules.map(r => [r.name || r.note || null, L.kind[r.kind], num(r.amount), data.wallets.find(w => w.id === r.wallet_id)?.name ?? null,
        r.every ? x.every[r.every] : x.shortcut, r.next])],
  }
  const debts = {
    sheet: x.sheets.debts, stickyRowsCount: 1, columns: cols(24, 10, 16, 16, 16, 18, 13, 13),
    data: [head(x.debtHeaders),
      ...data.debts.map(d => { const paid = paidOf(data.payments, d.id); return [d.name, d.kind === 'owe' ? x.owe : x.lend, num(d.amount), num(paid), num(d.amount - paid), data.wallets.find(w => w.id === d.wallet_id)?.name ?? null, d.date, d.deadline] })],
  }
  return [summary, txSheet(data, txs), wallets, targets, budgets, rules, debts]
}

export function templateSheets(data: Data) {
  const lists = [Object.values(L.kind), data.wallets.map(w => w.name),
    data.categories.filter(c => c.kind === 'expense').map(c => c.name),
    data.categories.filter(c => c.kind === 'income').map(c => c.name), Object.values(L.priority)] as string[][]
  const options = {
    sheet: L.excel.sheets.options, columns: cols(12, 18, 20, 20, 12),
    data: [head(L.excel.optionHeaders),
      ...Array.from({ length: Math.max(...lists.map(l => l.length)) }, (_, i) => lists.map(l => l[i] ?? null))],
  }
  return [txSheet(data, []), options]
}

const text = (v: unknown) => v == null ? '' : String(v).trim()
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
// Template dan hasil export dari bahasa mana pun tetap bisa diimpor.
const keyOf = <K extends string>(pick: 'kind' | 'priority', v: string) => {
  for (const m of Object.values(MESSAGES)) {
    const found = Object.entries(m[pick]).find(([, label]) => same(label, v))
    if (found) return found[0] as K
  }
  return undefined
}
export const findTxSheet = <S extends { sheet: string }>(sheets: S[]) =>
  sheets.find(s => Object.values(MESSAGES).some(m => m.excel.sheets.tx === s.sheet))

// Menerima tanggal Excel, 2026-12-24, atau 24/12/2026.
export function toDate(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
  const s = text(v), iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), local = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(s)
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : local ? [local[3], local[2], local[1]] : []
  if (!y) return null
  const out = `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`
  const check = new Date(out + 'T00:00Z')
  return !Number.isNaN(check.getTime()) && check.toISOString().startsWith(out) ? out : null // tolak 31 Februari
}
export const isAmount = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= MAX
function toAmount(v: unknown): number | null {
  const n = typeof v === 'number' ? v : /^(\d+|\d{1,3}(\.\d{3})+)$/.test(text(v)) ? Number(text(v).replaceAll('.', '')) : NaN
  return isAmount(n) ? n : null
}

// Semua atau tidak sama sekali: kalau ada errors, jangan simpan apa pun.
export function parseImport(rows: unknown[][], data: Data) {
  if (!Object.values(MESSAGES).some(m => m.excel.txHeaders.every((h, i) => same(text(rows[0]?.[i]), h)))) throw new Error(L.import.notTemplate)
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
    const fail = (message: string) => { errors.push(L.import.row(i + 2, message)) }
    const [rawDate, rawKind, rawAmount] = row
    const [, , , from, to, category, prio, note] = row.map(text) as string[]
    const date = toDate(rawDate), kind = keyOf<Tx['kind']>('kind', text(rawKind)), amount = toAmount(rawAmount)
    if (!date) return fail(L.import.badDate)
    if (!kind) return fail(L.import.badKind(Object.values(L.kind)))
    if (!amount) return fail(L.import.badAmount)
    const wallet = (name = '') => {
      const found = findNamed(data.wallets, 'wallets', name)
      if (found.length === 1) return found[0]!.id
      fail(found.length ? L.import.manyWallets(name) : L.import.noWallet(name))
    }
    const wallet_id = wallet(from)
    if (!wallet_id) return
    let to_wallet_id: number | null = null
    if (kind === 'transfer') {
      const id = wallet(to)
      if (!id) return
      if (id === wallet_id) return fail(L.import.sameWallet)
      to_wallet_id = id
    } else if (to) return fail(L.import.toOnlyTransfer)
    let priority: string | null = null
    if (kind === 'expense' && prio) {
      priority = keyOf('priority', prio) ?? null
      if (!priority) return fail(L.import.badPriority(Object.values(L.priority)))
    }
    if ((note ?? '').length > 120) return fail(L.import.longNote)
    let name: string | null = null
    if (kind !== 'transfer' && category) {
      if (category.length > 40) return fail(L.import.longCategory)
      const known = findNamed([...data.categories, ...categories].filter(c => c.kind === kind), kind, category)[0]
      if (!known) categories.push({ name: category, kind })
      name = known?.name ?? category
    }
    const tx: ImportRow = { date, kind, amount, wallet_id, to_wallet_id, category: name, priority, note: note ?? '' }
    const k = signature(tx), left = existing.get(k) ?? 0
    if (left) { existing.set(k, left - 1); skipped++ } else txs.push(tx)
  })
  return { txs, categories, skipped, errors }
}

export const importStatements = (categories: NewCategory[], txs: ImportRow[]): Statement[] => [
  ...categories.map(({ name, kind }) => insert('categories', { name, kind })),
  ...txs.map(t => ({
    statement: `INSERT INTO transactions(kind,amount,wallet_id,to_wallet_id,category_id,priority,note,date)
      VALUES(?,?,?,?,(SELECT id FROM categories WHERE name=? AND kind=? ORDER BY id LIMIT 1),?,?,?)`,
    values: [t.kind, t.amount, t.wallet_id, t.to_wallet_id, t.category, t.kind, t.priority, t.note, t.date],
  })),
]
