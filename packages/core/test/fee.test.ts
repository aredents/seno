// Menjalankan SQL asli dengan skema dari src/db.ts.
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { parseBackup, restoreStatements, toBackup, transferStatements, type Data, type Statement } from '../src'

const source = readFileSync(new URL('../../../src/db.ts', import.meta.url), 'utf8')
const open = () => {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  for (const [, sql] of source.matchAll(/const V\d = `([^`]*)`/g)) db.exec(sql!)
  return db
}
const run = (db: DatabaseSync, set: Statement[]) => set.forEach(s => db.prepare(s.statement).run(...s.values as any[]))
const rows = (db: DatabaseSync, table: string) => db.prepare(`SELECT * FROM ${table} ORDER BY date DESC, id DESC`).all() as any[]
const transfer = { kind: 'transfer' as const, amount: 100_000, wallet_id: 2, to_wallet_id: 1, category_id: null, priority: null, note: '', date: '2026-12-30' }

test('biaya admin: dibuat, diubah, dipulihkan, ikut terhapus', () => {
  const db = open()
  run(db, transferStatements(transfer, 2500))
  let [fee, parent] = rows(db, 'transactions')
  expect(fee).toMatchObject({ kind: 'expense', amount: 2500, wallet_id: 2, fee_of: parent.id })
  run(db, transferStatements({ ...parent }, 6500, fee.category_id))
  expect(rows(db, 'transactions').map(t => t.amount)).toEqual([6500, 100_000])

  const categories = db.prepare('SELECT * FROM categories').all()
  expect(categories.filter((c: any) => c.name === 'Admin fee')).toHaveLength(1)
  const data = { wallets: db.prepare('SELECT * FROM wallets').all(), categories, txs: rows(db, 'transactions'), targets: [], moves: [], budgets: [], rules: [], debts: [], payments: [] } as unknown as Data
  const copy = open()
  run(copy, restoreStatements(parseBackup(JSON.stringify(toBackup(data, new Date())))))
  expect(rows(copy, 'transactions')).toEqual(rows(db, 'transactions'))

  run(db, [{ statement: 'DELETE FROM transactions WHERE id=?', values: [parent.id] }])
  expect(rows(db, 'transactions')).toEqual([])
})
