import { expect, test } from 'vitest'
import { dueDays, dueSoon } from '../src/reminder'
import type { Data } from '../src/types'

const debt = (id: number, deadline: string | null) => ({ id, kind: 'owe' as const, name: `D${id}`, amount: 100, wallet_id: null, date: '2026-12-01', deadline })
const data = { debts: [debt(1, '2027-01-01'), debt(2, '2027-01-02'), debt(3, '2027-01-20'), debt(4, null), debt(5, '2027-01-01')],
  payments: [{ id: 1, debt_id: 5, amount: 100, wallet_id: null, date: '2026-12-02' }] } as unknown as Data

test('daftar 7 hari: tanpa yang lunas, tanpa tenggat, atau masih jauh', () => {
  expect(dueSoon(data, '2027-01-01').map(d => d.id)).toEqual([1, 2])
})

test('pengingat H-1 dan hari H, tidak untuk hari yang sudah lewat', () => {
  const days = dueDays(data, '2027-01-01')
  expect(days.map(d => d.day)).toEqual(['2027-01-01', '2027-01-02', '2027-01-19', '2027-01-20'])
  expect(days[0]!.body).toContain('D2')
})
