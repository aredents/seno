import { expect, test } from 'vitest'
import { categorySplit } from '../src'

test('per kategori: bulan lalu dipotong di tanggal yang sama, lintas tahun', () => {
  const tx = (date: string, amount: number, kind = 'expense') => ({ kind, amount, date, category_id: 1 }) as any
  const { prev, rows } = categorySplit({ categories: [], txs: [tx('2027-01-02', 50), tx('2026-12-05', 30), tx('2026-12-20', 99), tx('2027-01-03', 7, 'income')] }, '2027-01', 10)
  expect(prev).toBe('2026-12')
  expect(rows.map(r => [r.amount, r.before])).toEqual([[50, 30]])
})
