import { describe, expect, it } from 'vitest'
import { MESSAGES, parseBackup, restoreStatements } from '../src'

const backup = (version: number, extra: Record<string, unknown> = {}) => ({
  app: 'seno',
  version,
  exported_at: '2026-01-01T00:00:00.000Z',
  wallets: [{ id: 1, name: 'Cash', type: 'cash', initial_balance: 0 }],
  categories: [
    { id: 1, name: 'Food', kind: 'expense' },
    { id: 2, name: 'Salary', kind: 'income' },
  ],
  transactions: [{
    id: 1, kind: 'expense', amount: 5_000, wallet_id: 1, to_wallet_id: null,
    category_id: 1, priority: null, note: '', date: '2026-01-01',
  }],
  targets: [{ id: 1, name: 'Goal', amount: 100_000, deadline: null }],
  moves: [{ id: 1, target_id: 1, wallet_id: 1, amount: 5_000, date: '2026-01-01' }],
  budgets: [],
  rules: [],
  debts: [],
  payments: [],
  ...extra,
})

describe('backup versi lama', () => {
  it('mengisi bagian yang belum ada sesuai versinya', () => {
    const v1 = parseBackup(JSON.stringify(backup(1)))
    expect(v1.targets).toEqual([])
    expect(v1.moves).toEqual([])
    expect(v1.budgets).toEqual([])
    expect(v1.rules).toEqual([])
    expect(v1.debts).toEqual([])
    expect(v1.payments).toEqual([])

    const v2 = parseBackup(JSON.stringify(backup(2)))
    expect(v2.targets).toHaveLength(1)
    expect(v2.moves).toHaveLength(1)
    expect(v2.budgets).toEqual([])

    const v4 = parseBackup(JSON.stringify(backup(4)))
    expect(v4.rules).toEqual([])

    const v5 = parseBackup(JSON.stringify(backup(5)))
    expect(v5.rules).toEqual([])
    expect(v5.debts).toEqual([])
    expect(v5.payments).toEqual([])
  })

  it('mengubah jadwal bulanan tanggal 0 menjadi tanggal 31', () => {
    const parsed = parseBackup(JSON.stringify(backup(6, {
      rules: [{
        id: 1, name: 'Rent', kind: 'expense', amount: 1_000, wallet_id: 1, to_wallet_id: null,
        category_id: 1, priority: null, note: '', every: 'month', day: 0, next: '2026-02-28', paused: 0, last: null,
      }],
    })))
    expect(parsed.rules[0]!.day).toBe(31)
  })

  it('menolak nominal setor target yang berupa teks', () => {
    const textAmount = backup(6, {
      moves: [{ id: 1, target_id: 1, wallet_id: 1, amount: '5', date: '2026-01-01' }],
    })
    expect(() => parseBackup(JSON.stringify(textAmount))).toThrow(MESSAGES.en.backup.broken)
    expect(() => parseBackup(JSON.stringify(backup(6)))).not.toThrow()
  })

  it('menyusun perintah restore yang aman dengan nilai parameter', () => {
    const statements = restoreStatements(parseBackup(JSON.stringify(backup(6))))
    expect(statements[0]).toEqual({ statement: 'DELETE FROM payments', values: [] })
    expect(statements.some(s => s.statement.startsWith('INSERT INTO transactions'))).toBe(true)
    expect(statements.every(s => !s.statement.includes('Goal'))).toBe(true)
  })
})
