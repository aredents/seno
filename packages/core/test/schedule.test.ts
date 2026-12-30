import { describe, expect, it } from 'vitest'
import { dueRuns, firstRun, type Rule, type Wallet } from '../src'

const wallets: Wallet[] = [{ id: 1, name: 'Cash', type: 'cash', initial_balance: 1_000_000, balance: 1_000_000, saved: 0 }]

const rule = (overrides: Partial<Rule> = {}): Rule => ({
  id: 1, name: 'Rent', kind: 'expense', amount: 1_000, wallet_id: 1, to_wallet_id: null,
  category_id: null, priority: null, note: '', every: 'month', day: 31, next: '2026-01-31', paused: 0, last: null,
  ...overrides,
})

describe('jadwal akhir bulan', () => {
  it('menjatuhkan tanggal yang melewati akhir bulan ke hari terakhir bulan itu', () => {
    expect(firstRun('month', 31, '2026-02-01')).toBe('2026-02-28')
    expect(firstRun('month', 31, '2028-02-01')).toBe('2028-02-29')
    expect(firstRun('month', 31, '2026-04-01')).toBe('2026-04-30')
    expect(firstRun('month', 31, '2026-02-28')).toBe('2026-02-28')
  })

  it('menjalankan jadwal bulanan tanggal 31 berurutan sampai akhir bulan berikutnya', () => {
    const { runs, moved } = dueRuns([rule()], wallets, '2026-04-30')
    expect(runs.map(r => r.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
    expect(moved.get(1)).toBe('2026-05-31')
  })

  it('menunda pengeluaran yang saldonya kurang', () => {
    const poor = [{ ...wallets[0]!, balance: 500, initial_balance: 500 }]
    expect(dueRuns([rule({ amount: 1_000 })], poor, '2026-01-31').runs).toEqual([])
    expect(dueRuns([rule({ amount: 500 })], poor, '2026-01-31').runs).toHaveLength(1)
  })
})

it('pengeluaran menunggu pemasukan sesudahnya', () => {
  const rule = (id: number, kind: 'income' | 'expense', next: string) =>
    ({ id, kind, amount: 100, wallet_id: 1, every: 'month', day: Number(next.slice(8)), next, paused: 0 }) as any
  const wallets = [{ id: 1, balance: 0, saved: 0 }] as any
  const { runs } = dueRuns([rule(1, 'expense', '2026-12-01'), rule(2, 'income', '2026-12-05')], wallets, '2026-12-10')
  expect(runs.map(r => r.rule.id)).toEqual([2, 1])
  expect(runs[1]!.date).toBe('2026-12-01')
})
