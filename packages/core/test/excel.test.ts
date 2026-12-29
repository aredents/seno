import { describe, expect, it } from 'vitest'
import { findTxSheet, MESSAGES, parseImport, type Data, type Lang } from '../src'

const data: Data = {
  wallets: [
    { id: 1, name: 'Cash', type: 'cash', initial_balance: 0, balance: 0, saved: 0 },
    { id: 2, name: 'Bank', type: 'bank', initial_balance: 0, balance: 0, saved: 0 },
  ],
  categories: [
    { id: 1, name: 'Food', kind: 'expense' },
    { id: 2, name: 'Salary', kind: 'income' },
  ],
  txs: [], targets: [], moves: [], budgets: [], rules: [], debts: [], payments: [],
}

describe('import Excel tiga bahasa', () => {
  for (const code of Object.keys(MESSAGES) as Lang[]) {
    it(`menerima template dan label bahasa ${code}`, () => {
      const m = MESSAGES[code]
      const rows = [
        m.excel.txHeaders,
        ['2026-12-24', m.kind.income, 1_000_000, m.defaults.wallets[1], '', m.defaults.income[0], '', 'gaji'],
        ['2026-12-24', m.kind.expense, '25.000', m.defaults.wallets[0], '', m.defaults.expense[0], m.priority.need, 'makan'],
        ['2026-12-25', m.kind.transfer, '100000', m.defaults.wallets[1], m.defaults.wallets[0], '', '', ''],
      ]
      const result = parseImport(rows, data)
      expect(result.errors).toEqual([])
      expect(result.categories).toEqual([])
      expect(result.txs).toHaveLength(3)
      expect(result.txs[0]).toMatchObject({ kind: 'income', amount: 1_000_000, wallet_id: 2, category: 'Salary' })
      expect(result.txs[1]).toMatchObject({ kind: 'expense', amount: 25_000, wallet_id: 1, category: 'Food', priority: 'need' })
      expect(result.txs[2]).toMatchObject({ kind: 'transfer', wallet_id: 2, to_wallet_id: 1 })
      expect(findTxSheet([{ sheet: m.excel.sheets.options }, { sheet: m.excel.sheets.tx }])?.sheet).toBe(m.excel.sheets.tx)
    })
  }

  it('membuat kategori baru untuk nama yang belum ada', () => {
    const result = parseImport([
      MESSAGES.en.excel.txHeaders,
      ['31/12/2026', 'Expense', 12_000, 'Cash', '', 'Kopi', '', ''],
    ], data)
    expect(result.errors).toEqual([])
    expect(result.categories).toEqual([{ name: 'Kopi', kind: 'expense' }])
  })
})
