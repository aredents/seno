import { describe, expect, it } from 'vitest'
import { balanceTrend, short, type Data, type Wallet } from '../src'

const wallet = (id: number, initial_balance: number, saved = 0): Wallet =>
  ({ id, name: `Wallet ${id}`, type: 'cash', initial_balance, balance: initial_balance, saved })

describe('saldo', () => {
  it('menolak transaksi yang membuat saldo tersedia jadi minus', () => {
    const wallets = [wallet(1, 100_000, 30_000)]
    const expense = { kind: 'expense' as const, amount: 80_000, wallet_id: 1, to_wallet_id: null }
    expect(short(wallets, [expense])?.id).toBe(1)
    expect(short(wallets, [{ ...expense, amount: 70_000 }])).toBeUndefined()
  })

  it('memeriksa dompet sumber untuk transfer dan tidak menghitung pemasukan sebagai kekurangan', () => {
    const wallets = [wallet(1, 50_000), wallet(2, 0)]
    const transfer = { kind: 'transfer' as const, amount: 60_000, wallet_id: 1, to_wallet_id: 2 }
    expect(short(wallets, [transfer])?.id).toBe(1)
    expect(short(wallets, [{ kind: 'income', amount: 60_000, wallet_id: 1, to_wallet_id: null }])).toBeUndefined()
  })

  it('menghitung tren saldo total dari awal, transaksi, utang, dan pembayaran', () => {
    const data: Pick<Data, 'wallets' | 'txs' | 'debts' | 'payments'> = {
      wallets: [wallet(1, 100_000), wallet(2, 50_000)],
      txs: [
        { id: 1, kind: 'income', amount: 20_000, wallet_id: 1, to_wallet_id: null, category_id: null, priority: null, note: '', date: '2026-03-30' },
        { id: 2, kind: 'expense', amount: 5_000, wallet_id: 1, to_wallet_id: null, category_id: null, priority: null, note: '', date: '2026-03-30' },
        { id: 3, kind: 'transfer', amount: 10_000, wallet_id: 1, to_wallet_id: 2, category_id: null, priority: null, note: '', date: '2026-03-30' },
      ],
      debts: [{ id: 1, kind: 'owe', name: 'Teman', amount: 30_000, wallet_id: 1, date: '2026-03-29', deadline: null }],
      payments: [{ id: 1, debt_id: 1, amount: 10_000, wallet_id: 1, date: '2026-03-30' }],
    }
    const points = balanceTrend(data, 1, '2026-03-31')
    expect(points.at(-1)).toEqual({ date: '2026-03-31', total: 185_000 })
  })
})
