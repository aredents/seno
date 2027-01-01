// Naik versi dari database lama mana pun tidak boleh menghilangkan data.
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { MIGRATIONS } from '../src'

const version = (db: DatabaseSync) => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version

test('tiap versi lama bisa dinaikkan ke versi terbaru tanpa hilang data', () => {
  for (let from = 1; from <= MIGRATIONS.length; from++) {
    const db = new DatabaseSync(':memory:')
    db.exec('PRAGMA foreign_keys=ON')
    for (const sql of MIGRATIONS.slice(0, from)) db.exec(sql)
    expect(version(db)).toBe(from)
    db.exec("INSERT INTO transactions(kind,amount,wallet_id,category_id,date) VALUES('income',5000,1,8,'2026-01-01')")
    for (const sql of MIGRATIONS.slice(from)) db.exec(sql)
    expect(version(db)).toBe(MIGRATIONS.length)
    expect(db.prepare('SELECT kind,amount,wallet_id,category_id,date FROM transactions').all())
      .toEqual([{ kind: 'income', amount: 5000, wallet_id: 1, category_id: 8, date: '2026-01-01' }])
  }
})
