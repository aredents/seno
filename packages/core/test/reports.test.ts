import { describe, expect, it } from 'vitest'
import { buildReport, REPORT_KEYS, type Data, type ReportKey } from '../src'

const data: Data = {
  wallets: [{ id: 1, name: 'Cash', type: 'cash', initial_balance: 100_000, balance: 1_000_000, saved: 200_000 }],
  // Lebih banyak dari batas dashboard, supaya baris gabungan ikut teruji.
  categories: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `C${i}`, kind: 'expense' as const, icon: null })),
  txs: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, kind: 'expense' as const, amount: 1000 * (i + 1), wallet_id: 1, to_wallet_id: null, category_id: i + 1, priority: 'must', note: '', date: '2026-12-05' })),
  targets: [{ id: 1, name: 'Goal', amount: 500_000, deadline: null }],
  moves: [{ id: 1, target_id: 1, wallet_id: 1, amount: 200_000, date: '2026-11-01', tx_id: null }],
  budgets: [{ id: 1, category_id: 1, month: '2026-10', amount: 50_000 }],
  rules: [],
  debts: [{ id: 1, kind: 'owe', name: 'A', amount: 80_000, wallet_id: null, date: '2026-12-01', deadline: null }],
  payments: [{ id: 1, debt_id: 1, amount: 30_000, wallet_id: null, date: '2026-12-02' }],
}
type Sheet = { sheet: string; data: ({ value?: unknown } | null)[][] }
const build = (key: ReportKey) => buildReport(key, data, 'year', '2026-12-31')

describe('laporan Excel', () => {
  it('file gabungan: satu dashboard, lalu semua sheet data tanpa nama ganda', () => {
    const names = (build('all').sheets as Sheet[]).map(s => s.sheet)
    expect(names[0]).toBe('Dashboard')
    expect(new Set(names).size).toBe(names.length)
    for (const key of REPORT_KEYS)
      for (const name of (build(key).sheets as Sheet[]).map(s => s.sheet)) expect(names).toContain(name)
  })

  for (const key of [...REPORT_KEYS, 'all'] as ReportKey[]) {
    it(`${key}: dashboard satu halaman dan tiap grafik menunjuk sel yang benar`, () => {
      const report = build(key)
      const sheets = report.sheets as Sheet[]
      expect(report.extras[0]!.onePage).toBe(true)
      const charts = report.extras[0]!.charts
      expect(charts.length).toBeGreaterThan(0)
      for (const chart of charts)
        for (const { ref, values } of [chart.cats, ...chart.series]) {
          const rows = sheets.find(s => s.sheet === ref.sheet)!.data.slice(ref.row, ref.row + ref.count)
          expect(rows.map(r => r[ref.col]?.value)).toEqual(values)
        }
    })
  }
})
