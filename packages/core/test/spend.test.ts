import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { MIGRATIONS, spendStatements, type Statement } from '../src'

test('pakai target: dicatat, diubah, dan dananya kembali saat dihapus', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  for (const sql of MIGRATIONS) db.exec(sql)
  const run = (set: Statement[]) => set.forEach(s => db.prepare(s.statement).run(...s.values as any[]))
  const held = () => (db.prepare('SELECT SUM(amount) AS n FROM moves').get() as { n: number }).n
  db.exec("INSERT INTO targets(id,name,amount) VALUES(1,'Laptop',100000); INSERT INTO moves(target_id,wallet_id,amount,date) VALUES(1,1,50000,'2026-01-01')")

  const tx = { kind: 'expense' as const, amount: 20_000, wallet_id: 1, to_wallet_id: null, category_id: 1, priority: null, note: '', date: '2026-01-02' }
  run(spendStatements(tx, 1))
  expect(held()).toBe(30_000)
  const { id } = db.prepare('SELECT id FROM transactions').get() as { id: number }
  run(spendStatements({ ...tx, id, amount: 45_000 }, 1))
  expect(held()).toBe(5_000)
  db.prepare('DELETE FROM transactions WHERE id=?').run(id)
  expect(held()).toBe(50_000)
})
