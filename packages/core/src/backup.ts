import { toDate, isAmount } from './excel'
import { paidOf } from './finance'
import { L } from './i18n'
import { insert } from './sql'
import type { Budget, Category, Data, Debt, Move, Payment, Rule, Saved, Statement, Target, Wallet } from './types'

export type Backup = { app: 'seno'; version: 1 | 2 | 3 | 4 | 5 | 6 | 7; debts: Debt[]; payments: Payment[]; rules: Rule[]; budgets: Budget[]; targets: Target[]; moves: Move[]; exported_at: string; wallets: Omit<Wallet, 'balance' | 'saved'>[]; categories: Category[]; transactions: Saved[] }

export const toBackup = (data: Data, now: Date): Backup => ({
  app: 'seno', version: 7, debts: data.debts, payments: data.payments, rules: data.rules, budgets: data.budgets, targets: data.targets, moves: data.moves, exported_at: now.toISOString(),
  wallets: data.wallets.map(({ balance, saved, ...w }) => w), categories: data.categories, transactions: data.txs,
})

// Diperiksa penuh sebelum data lama disentuh.
export function parseBackup(json: string): Backup {
  let b: any
  try { b = JSON.parse(json) } catch { throw new Error(L.backup.notJson) }
  if (b?.app !== 'seno' && b?.app !== 'montra') throw new Error(L.backup.notSeno) // 'montra' = nama lama
  b.app = 'seno'
  if (![1, 2, 3, 4, 5, 6, 7].includes(b.version)) throw new Error(L.backup.version)
  if (b.version === 1) { b.targets = []; b.moves = [] } // backup lama belum punya target
  if (b.version < 3) b.budgets = [] // atau budget
  if (b.version < 5) b.rules = []
  if (b.version < 6) { b.debts = []; b.payments = [] }
  // Versi lama bisa menyimpan jadwal bulanan bertanggal 0, yang jalannya sama dengan akhir bulan.
  if (Array.isArray(b.rules)) for (const r of b.rules) if (r?.every === 'month' && r.day === 0) r.day = 31
  const broken = () => new Error(L.backup.broken)
  const ids = (list: any): Set<number> => {
    if (!Array.isArray(list) || !list.every(x => Number.isSafeInteger(x?.id) && x.id > 0)) throw broken()
    const set = new Set<number>(list.map(x => x.id))
    if (set.size !== list.length) throw broken()
    return set
  }
  const wallets = ids(b.wallets), categories = ids(b.categories)
  const txIds = ids(b.transactions)
  const targets = ids(b.targets)
  ids(b.moves)
  ids(b.budgets)
  ids(b.rules)
  const debts = ids(b.debts)
  ids(b.payments)
  const name = (x: any) => typeof x.name === 'string' && x.name.trim() !== ''
  const ok = wallets.size > 0
    && b.wallets.every((w: any) => name(w) && Object.hasOwn(L.walletType, w.type) && Number.isSafeInteger(w.initial_balance))
    && b.categories.every((c: any) => name(c) && (c.kind === 'income' || c.kind === 'expense'))
    && b.transactions.every((t: any) => Object.hasOwn(L.kind, t.kind) && isAmount(t.amount)
      && typeof t.date === 'string' && toDate(t.date) === t.date && typeof t.note === 'string'
      && wallets.has(t.wallet_id) && (t.kind === 'transfer' ? wallets.has(t.to_wallet_id) && t.to_wallet_id !== t.wallet_id : t.to_wallet_id === null)
      && (t.category_id === null || categories.has(t.category_id)) && (t.priority === null || Object.hasOwn(L.priority, t.priority)))
  // Biaya admin: pengeluaran, menunjuk transfer yang ada, paling banyak satu per transfer.
  const charged = new Set<number>(ok ? b.transactions.filter((t: any) => t.kind === 'transfer').map((t: any) => t.id) : [])
  const feesOk = ok && b.transactions.every((t: any) => t.fee_of == null || (t.kind === 'expense' && charged.delete(t.fee_of)))
  const held = new Map<string, number>()
  const targetsOk = b.targets.every((t: any) => name(t) && isAmount(t.amount) && (t.deadline === null || toDate(t.deadline) === t.deadline))
    && b.moves.every((m: any) => {
      const key = `${m.target_id}:${m.wallet_id}`
      held.set(key, (held.get(key) ?? 0) + m.amount)
      return targets.has(m.target_id) && wallets.has(m.wallet_id) && typeof m.amount === 'number' && isAmount(Math.abs(m.amount)) && toDate(m.date) === m.date && (m.tx_id == null || txIds.has(m.tx_id))
    }) && [...held.values()].every(n => n >= 0)
  const expense = new Set(ok ? b.categories.filter((c: any) => c.kind === 'expense').map((c: any) => c.id) : [])
  const slots = new Set<string>()
  const budgetsOk = b.budgets.every((x: any) => {
    const key = `${x.category_id}:${x.month}`
    if (slots.has(key)) return false
    slots.add(key)
    return expense.has(x.category_id) && /^\d{4}-(0[1-9]|1[0-2])$/.test(x.month) && (x.amount === 0 || isAmount(x.amount))
  })
  const rulesOk = ok && b.rules.every((r: any) => typeof r.name === 'string' && typeof r.note === 'string' && Object.hasOwn(L.kind, r.kind) && isAmount(r.amount)
    && wallets.has(r.wallet_id) && (r.kind === 'transfer' ? wallets.has(r.to_wallet_id) && r.to_wallet_id !== r.wallet_id && r.every === null : r.to_wallet_id === null)
    && (r.category_id === null || categories.has(r.category_id)) && (r.priority === null || Object.hasOwn(L.priority, r.priority))
    && Number.isInteger(r.day) && r.day >= 0 && r.day <= 31 && (r.paused === 0 || r.paused === 1) && (r.last == null || toDate(r.last) === r.last)
    && (r.every === null || (['day', 'week', 'month'].includes(r.every) && toDate(r.next) === r.next && r.next !== null && (r.every !== 'month' || r.day > 0))))
  const source = (x: any) => (x.wallet_id === null || wallets.has(x.wallet_id)) && isAmount(x.amount) && toDate(x.date) === x.date && x.date !== null
  const debtsOk = b.debts.every((d: any) => name(d) && (d.kind === 'owe' || d.kind === 'lend') && source(d) && (d.deadline === null || toDate(d.deadline) === d.deadline))
    && b.payments.every((p: any) => debts.has(p.debt_id) && source(p))
    && b.debts.every((d: any) => paidOf(b.payments, d.id) <= d.amount)
  if (!debtsOk || !ok || !feesOk || !targetsOk || !budgetsOk || !rulesOk) throw broken()
  return b as Backup
}

// Kolom ditulis satu per satu supaya isi file tidak pernah menjadi bagian dari SQL.
export const restoreStatements = (b: Backup): Statement[] => [
  ...['payments', 'debts', 'rules', 'budgets', 'moves', 'targets', 'transactions', 'categories', 'wallets'].map(t => ({ statement: `DELETE FROM ${t}`, values: [] })),
  ...b.wallets.map(({ id, name, type, initial_balance }) => insert('wallets', { id, name, type, initial_balance })),
  ...b.categories.map(({ id, name, kind, icon }) => insert('categories', { id, name, kind, icon: typeof icon === 'string' ? icon : null })),
  // Biaya ditulis sesudah transfernya, supaya rujukan fee_of sudah ada.
  ...[...b.transactions].sort((x, y) => Number(x.fee_of != null) - Number(y.fee_of != null)).map(({ id, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, date, fee_of }) =>
    insert('transactions', { id, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, date, fee_of: fee_of ?? null })),
  ...b.rules.map(({ id, name, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, every, day, next, paused, last }) =>
    insert('rules', { id, name, kind, amount, wallet_id, to_wallet_id, category_id, priority, note, every, day, next, paused, last: last ?? null })),
  ...b.debts.map(({ id, kind, name, amount, wallet_id, date, deadline }) => insert('debts', { id, kind, name, amount, wallet_id, date, deadline })),
  ...b.payments.map(({ id, debt_id, amount, wallet_id, date }) => insert('payments', { id, debt_id, amount, wallet_id, date })),
  ...b.budgets.map(({ id, category_id, month, amount }) => insert('budgets', { id, category_id, month, amount })),
  ...b.targets.map(({ id, name, amount, deadline }) => insert('targets', { id, name, amount, deadline })),
  ...b.moves.map(({ id, target_id, wallet_id, amount, date, tx_id }) => insert('moves', { id, target_id, wallet_id, amount, date, tx_id: tx_id ?? null })),
]

// Pengingat backup. Catatan ini milik HP ini, jadi tidak ikut backup.
// every = jarak hari (0 = mati), at = tanggal backup terakhir, mark = sidik isi file itu,
// since = tanggal pertama ada catatan, dipakai selama belum pernah backup.
export type BackupState = { every: number; at?: string; mark?: string; since?: string }

export const hasRecords = (data: Data) => data.txs.length + data.debts.length + data.targets.length > 0

// Sidik isi backup (FNV-1a), tanpa waktu export. Sama = tidak ada yang berubah.
export function backupMark(data: Data) {
  const text = JSON.stringify(toBackup(data, new Date(0)))
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16)
}

// Jatuh tempo kalau sudah lewat `every` hari DAN ada isi yang belum ada di file terakhir.
// days = umur backup terakhir, null = belum pernah.
export function backupDue(data: Data, state: BackupState, today: string): { days: number | null } | undefined {
  const from = state.at ?? state.since
  if (!state.every || !from || !hasRecords(data)) return
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 86400000)
  if (days < state.every || state.mark === backupMark(data)) return
  return { days: state.at ? days : null }
}
