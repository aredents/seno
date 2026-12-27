// Empat laporan Excel. Tiap laporan: sheet Ringkasan berisi tabel dan grafik, lalu sheet data.
import { nextMonth, txSheet, type Period } from './excel'
import { budgetRows, debtFlows, paidOf, savedIn } from './finance'
import { L } from './i18n'
import type { Data, Tx } from './types'
import { column, sheetRef, type Chart, type Extras, type Ref } from './xlsx'

export type ReportKey = 'tx' | 'debts' | 'budgets' | 'targets'
export type Report = { key: ReportKey; file: string; sheets: object[]; extras: Extras[] }

const MONEY = '"Rp" #,##0;[Red]-"Rp" #,##0'
const INK = '#1F2126', MUTED = '#6B6F7A', RULE = '#E1E3E7'
const C = { in: '2E9E6B', out: '3A3D45', dark: '1F2126', mid: '6B6F7A', soft: 'B4B8C0', faint: 'D9DBE0' }

type Num = { v: number; f?: string; format: string }
type Val = string | null | Num | { date: string }
const money = (v: number, f?: string): Num => ({ v, f, format: MONEY })
const percent = (v: number, f?: string): Num => ({ v, f, format: '0%' })

class Sheet {
  private data: object[][] = []
  readonly extra: Required<Extras> = { charts: [], formulas: {}, breaks: [] }
  private anchor = 3
  private blocks: [number, number][] = [] // [judul kolom, akhir tabel]
  private page = 0 // baris pertama halaman cetak yang sedang diisi
  readonly name: string
  private widths: number[]
  constructor(name: string, widths: number[]) { this.name = name; this.widths = widths }
  get next() { return this.data.length }
  ref(col: number, row: number, count: number): Ref { return { sheet: this.name, col, row, count } }
  blank() { this.data.push([]) }
  title(text: string, sub: string) {
    this.data.push([{ value: text, fontWeight: 'bold', fontSize: 16, textColor: INK, height: 24 }])
    this.data.push([{ value: sub, textColor: MUTED }])
    this.blank()
  }
  head(titles: readonly string[]) {
    this.data.push(titles.map(value => ({ value, fontWeight: 'bold', backgroundColor: INK, textColor: '#FFFFFF' })))
  }
  row(values: Val[], strong = false) {
    const at = this.data.length
    this.data.push(values.map((v, col) => {
      const style = { bottomBorderStyle: 'thin', bottomBorderColor: RULE, ...(strong ? { fontWeight: 'bold' } : {}) }
      if (v === null || typeof v === 'string') return { value: v, ...style }
      if ('date' in v) return { value: new Date(v.date + 'T00:00Z'), type: Date, format: 'yyyy-mm-dd', ...style }
      if (v.f) this.extra.formulas[column(col) + (at + 1)] = v.f
      return { value: v.v, type: Number, format: v.format, ...style }
    }))
    return at
  }
  // Tabel berjudul kolom. Mengembalikan baris pertama isinya.
  table(titles: readonly string[], rows: (at: number, i: number) => Val[], count: number) {
    this.head(titles)
    const first = this.next
    for (let i = 0; i < count; i++) this.row(rows(this.next, i))
    if (!count) this.row([L.excel.noData])
    this.blocks.push([first - 1, this.next])
    return first
  }
  // Grafik ditumpuk di kanan tabel.
  chart(chart: Omit<Chart, 'at' | 'width' | 'height'>, height = 300) {
    if (!chart.cats.values.length) return
    const rows = Math.ceil(height / 18) + 2
    // Satu halaman mendatar memuat dua grafik; grafik tidak dipotong di tengah.
    if (this.anchor + rows - this.page > 46 && this.anchor > 3) {
      // Ganti halaman tidak memisahkan judul tabel dari isinya, selama grafiknya masih muat.
      let at = this.anchor - 1
      const split = this.blocks.find(([a, b]) => at > a && at < b)
      if (split && split[0] > this.page && this.anchor + rows - split[0] <= 46) at = split[0]
      this.extra.breaks.push(this.page = at)
    }
    this.extra.charts.push({ ...chart, at: { col: this.widths.length + 1, row: this.anchor }, width: 640, height })
    this.anchor += rows
  }
  build() {
    return { sheet: this.name, columns: [...this.widths, 3].map(width => ({ width })), data: this.data, orientation: 'landscape' as const }
  }
}

const report = (key: ReportKey, file: string, sheets: (Sheet | { sheet: object })[]): Report => ({
  key, file,
  sheets: sheets.map(s => s instanceof Sheet ? { ...s.build(), ...(s === sheets[0] ? { showGridLines: false } : { stickyRowsCount: 1 }) } : s.sheet),
  extras: sheets.map(s => s instanceof Sheet ? s.extra : { charts: [], formulas: {} }),
})

const sum = <T>(list: T[], of: (x: T) => number) => list.reduce((n, x) => n + of(x), 0)
const prefixOf = (period: Period, today: string) => period === 'month' ? today.slice(0, 7) : period === 'year' ? today.slice(0, 4) : ''
const monthName = (month: string) => L.date.shortMonth(Number(month.slice(5, 7)) - 1, Number(month.slice(0, 4)))
const periodLabel = (period: Period, today: string) => period === 'all' ? L.excel.all : period === 'year' ? today.slice(0, 4)
  : L.date.monthYear(Number(today.slice(5, 7)) - 1, Number(today.slice(0, 4)))
const monthRange = (from: string, to: string) => {
  const months: string[] = []
  for (let m = from; m <= to; m = nextMonth(m)) months.push(m)
  return months
}
const walletName = (data: Data, id: number | null) => data.wallets.find(w => w.id === id)?.name ?? null

function transactions(data: Data, period: Period, today: string): Report {
  const x = L.excel
  const txs = data.txs.filter(t => t.date.startsWith(prefixOf(period, today))).reverse() // lama ke baru
  const spent = txs.filter(t => t.kind === 'expense')
  const amount = (list: Required<Tx>[]) => sum(list, t => t.amount)
  const income = amount(txs.filter(t => t.kind === 'income')), expense = amount(spent)

  // Rumus menunjuk sheet Transaksi: A tanggal, B jenis, C nominal, F kategori, G prioritas.
  const at = (col: string) => `${sheetRef(x.sheets.tx)}!$${col}$2:$${col}$${txs.length + 1}`
  const q = (s: string) => `"${s.replaceAll('"', '""')}"`
  const total = (kind: string, ...more: string[]) => txs.length ? `SUMPRODUCT((${at('B')}=${q(kind)})${more.map(m => `*(${m})`).join('')}*${at('C')})` : undefined
  const date = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `DATE(${y},${m},${d})` }

  const summary = new Sheet(x.sheets.summary, [24, 17, 17, 17, 17])
  summary.title(`Seno · ${x.files.tx}`, periodLabel(period, today))
  const kpi = summary.next + 1
  summary.head([x.txHeaders[1]!, x.total])
  summary.row([L.kind.income, money(income, total(L.kind.income))])
  summary.row([L.kind.expense, money(expense, total(L.kind.expense))])
  summary.row([x.net, money(income - expense, `B${kpi + 1}-B${kpi + 2}`)], true)
  const balance = sum(data.wallets, w => w.balance)
  summary.row([x.balanceNow, money(balance, data.wallets.length ? `SUM(${sheetRef(x.sheets.wallets)}!$D$2:$D$${data.wallets.length + 1})` : undefined)], true)
  summary.blank()

  // Arus kas per hari (bulan ini) atau per bulan. Saldo dihitung dari seluruh riwayat, termasuk utang piutang.
  const daily = period === 'month'
  const size = daily ? 10 : 7
  const last = txs.reduce((a, t) => t.date > a ? t.date : a, today).slice(0, size)
  const first = txs[0]?.date.slice(0, size)
  let buckets: string[] = []
  if (first && daily) buckets = Array.from({ length: Number(last.slice(8)) }, (_, i) => `${today.slice(0, 7)}-${String(i + 1).padStart(2, '0')}`)
  else if (first) buckets = monthRange(first, last)
  const flows = [...data.txs, ...debtFlows(data)]
  const opening = sum(data.wallets, w => w.initial_balance)
  const flow = buckets.map(key => {
    const inside = txs.filter(t => t.date.startsWith(key))
    return {
      key, label: daily ? L.date.dayMonth(Number(key.slice(8)), Number(key.slice(5, 7)) - 1) : monthName(key),
      income: amount(inside.filter(t => t.kind === 'income')), expense: amount(inside.filter(t => t.kind === 'expense')),
      balance: opening + sum(flows, t => (t.date < today ? t.date : today).slice(0, size) > key ? 0 : t.kind === 'income' ? t.amount : t.kind === 'expense' ? -t.amount : 0),
    }
  })
  const within = (key: string) => daily ? [`${at('A')}=${date(key)}`]
    : [`${at('A')}>=${date(key + '-01')}`, `${at('A')}<${date(nextMonth(key) + '-01')}`]
  const flowAt = summary.table([daily ? x.txHeaders[0]! : x.month, L.kind.income, L.kind.expense, x.net, x.balance], (row, i) => {
    const f = flow[i]!
    return [f.label, money(f.income, total(L.kind.income, ...within(f.key))), money(f.expense, total(L.kind.expense, ...within(f.key))),
      money(f.income - f.expense, `B${row + 1}-C${row + 1}`), money(f.balance)]
  }, flow.length)
  summary.blank()

  // Nama yang sama (beda huruf besar kecil) digabung, sama seperti cara rumus menghitungnya.
  const names = new Map<string, { name: string; amount: number; empty: boolean }>()
  for (const t of spent) {
    const found = data.categories.find(c => c.id === t.category_id)?.name
    const name = found ?? L.noCategory, key = found === undefined ? '' : found.toLowerCase()
    const item = names.get(key) ?? { name, amount: 0, empty: found === undefined }
    item.amount += t.amount
    names.set(key, item)
  }
  const categories = [...names.values()].sort((a, b) => b.amount - a.amount)
  const categoryAt = summary.table([x.byCategory, x.total], (_, i) => {
    const c = categories[i]!
    return [c.name, money(c.amount, total(L.kind.expense, `${at('F')}=${q(c.empty ? '' : c.name)}`))]
  }, categories.length)
  summary.blank()
  const priorities = [...Object.entries(L.priority), ['', L.noLabel] as const]
    .map(([key, name]) => ({ key, name, amount: amount(spent.filter(t => (t.priority ?? '') === key)) }))
  const priorityAt = summary.table([x.byPriority, x.total], (_, i) => {
    const p = priorities[i]!
    return [p.name, money(p.amount, total(L.kind.expense, `${at('G')}=${q(p.key ? p.name : '')}`))]
  }, priorities.length)

  const labels = { values: flow.map(f => f.label) }
  summary.chart({
    title: x.cashFlow, type: 'column', cats: { ...labels, ref: summary.ref(0, flowAt, flow.length) },
    series: [
      { name: L.kind.income, color: C.in, ref: summary.ref(1, flowAt, flow.length), values: flow.map(f => f.income) },
      { name: L.kind.expense, color: C.out, ref: summary.ref(2, flowAt, flow.length), values: flow.map(f => f.expense) },
    ],
  })
  summary.chart({
    title: x.balanceTrend, type: 'line', cats: { ...labels, ref: summary.ref(0, flowAt, flow.length) },
    series: [{ name: x.balance, color: C.dark, ref: summary.ref(4, flowAt, flow.length), values: flow.map(f => f.balance) }],
  })
  summary.chart({
    title: x.byCategory, type: 'bar', labels: true,
    cats: { ref: summary.ref(0, categoryAt, categories.length), values: categories.map(c => c.name) },
    series: [{ name: x.total, color: C.out, ref: summary.ref(1, categoryAt, categories.length), values: categories.map(c => c.amount) }],
  }, Math.max(260, 90 + categories.length * 26))
  if (expense) summary.chart({
    title: x.byPriority, type: 'doughnut', colors: [C.dark, C.mid, C.soft, C.faint],
    cats: { ref: summary.ref(0, priorityAt, priorities.length), values: priorities.map(p => p.name) },
    series: [{ name: x.total, color: C.dark, ref: summary.ref(1, priorityAt, priorities.length), values: priorities.map(p => p.amount) }],
  })

  const wallets = new Sheet(x.sheets.wallets, [22, 14, 17, 17, 17, 17])
  wallets.head(x.walletHeaders)
  for (const w of data.wallets) wallets.row([w.name, L.walletType[w.type], money(w.initial_balance), money(w.balance), money(w.saved),
    money(w.balance - w.saved, `D${wallets.next + 1}-E${wallets.next + 1}`)])
  const rules = new Sheet(x.sheets.rules, [24, 11, 17, 18, 14, 13])
  rules.head(x.ruleHeaders)
  for (const r of data.rules) rules.row([r.name || r.note || null, L.kind[r.kind], money(r.amount), walletName(data, r.wallet_id),
    r.every ? x.every[r.every] : x.shortcut, r.next ? { date: r.next } : null])

  // Sheet Transaksi memakai bentuk yang sama dengan template, jadi tetap bisa diimpor.
  return report('tx', 'seno-transactions', [summary, { sheet: txSheet(data, txs, MONEY) }, wallets, rules])
}

function debts(data: Data): Report {
  const x = L.excel
  const records = data.debts.map(d => { const paid = paidOf(data.payments, d.id); return { ...d, paid, left: d.amount - paid, type: d.kind === 'owe' ? x.owe : x.lend } })
  const list = new Sheet(x.sheets.debts, [24, 12, 17, 17, 17, 18, 13, 13])
  list.head(x.debtHeaders)
  for (const d of records) list.row([d.name, d.type, money(d.amount), money(d.paid), money(d.left, `C${list.next + 1}-D${list.next + 1}`),
    walletName(data, d.wallet_id), { date: d.date }, d.deadline ? { date: d.deadline } : null])
  const payments = new Sheet(x.sheets.payments, [13, 24, 12, 17, 18])
  payments.head(x.paymentHeaders)
  for (const p of [...data.payments].sort((a, b) => a.date.localeCompare(b.date))) {
    const d = records.find(r => r.id === p.debt_id)!
    payments.row([{ date: p.date }, d.name, d.type, money(p.amount), walletName(data, p.wallet_id)])
  }

  const at = (col: string) => `${sheetRef(x.sheets.debts)}!$${col}$2:$${col}$${records.length + 1}`
  const summary = new Sheet(x.sheets.summary, [28, 17, 17, 17])
  summary.title(`Seno · ${x.files.debts}`, x.all)
  const kinds = [['owe', x.owe], ['lend', x.lend]] as const
  const totals = kinds.map(([kind, name]) => {
    const own = records.filter(d => d.kind === kind)
    return { name, amount: sum(own, d => d.amount), paid: sum(own, d => d.paid), left: sum(own, d => d.left) }
  })
  const [, type, amount, paid, left] = x.debtHeaders
  const totalAt = summary.table([type!, amount!, paid!, left!], (row, i) => {
    const t = totals[i]!
    const by = (col: string) => records.length ? `SUMPRODUCT((${at('B')}="${t.name}")*${at(col)})` : undefined
    return [t.name, money(t.amount, by('C')), money(t.paid, by('D')), money(t.left, `B${row + 1}-C${row + 1}`)]
  }, 2)
  summary.blank()
  // Yang belum lunas dulu, sisa terbesar di atas.
  const order = records.map((d, i) => ({ ...d, source: i + 2 })).sort((a, b) => b.left - a.left)
  const sheet = sheetRef(x.sheets.debts)
  const label = (d: { name: string; type: string; date: string }) => {
    const twin = records.filter(r => r.name === d.name && r.type === d.type).length > 1
    return `${d.name} (${d.type}${twin ? `, ${d.date}` : ''})`
  }
  const personAt = summary.table([x.debtHeaders[0]!, paid!, left!], (_, i) => {
    const d = order[i]!
    return [label(d), money(d.paid, `${sheet}!D${d.source}`), money(d.left, `${sheet}!E${d.source}`)]
  }, order.length)

  const stacked = (cats: { ref: Ref; values: string[] }, col: number, row: number, values: { paid: number; left: number }[]) => [
    { name: paid!, color: C.in, ref: summary.ref(col, row, cats.values.length), values: values.map(v => v.paid) },
    { name: left!, color: C.faint, ref: summary.ref(col + 1, row, cats.values.length), values: values.map(v => v.left) },
  ]
  if (records.length) {
    const byType = { ref: summary.ref(0, totalAt, 2), values: totals.map(t => t.name) }
    summary.chart({ title: x.paidVsLeft, type: 'column', stacked: true, cats: byType, series: stacked(byType, 2, totalAt, totals) })
    const byPerson = { ref: summary.ref(0, personAt, order.length), values: order.map(label) }
    summary.chart({ title: x.byPerson, type: 'bar', stacked: true, cats: byPerson, series: stacked(byPerson, 1, personAt, order) },
      Math.max(260, 90 + order.length * 28))
  }
  return report('debts', 'seno-debts', [summary, list, payments])
}

function budgets(data: Data, period: Period, today: string): Report {
  const x = L.excel
  // Bulan yang ikut: bulan ini, Januari sampai sekarang, atau sejak budget pertama.
  const now = today.slice(0, 7)
  const from = period === 'month' ? now : period === 'year' ? `${today.slice(0, 4)}-01` : data.budgets.map(b => b.month).sort()[0] ?? now
  const rows = monthRange(from, now).flatMap(month => budgetRows(data, month).filter(r => r.limit)
    .map(r => ({ month, name: r.category.name, limit: r.limit, spent: r.spent })))
  const detail = new Sheet(x.sheets.budgets, [11, 24, 17, 17, 17])
  detail.head(x.budgetHeaders)
  for (const r of rows) detail.row([r.month, r.name, money(r.limit), money(r.spent), money(r.limit - r.spent, `C${detail.next + 1}-D${detail.next + 1}`)])

  const sheet = sheetRef(x.sheets.budgets)
  const summary = new Sheet(x.sheets.summary, [24, 17, 17, 17])
  summary.title(`Seno · ${x.files.budgets}`, periodLabel(period, today))
  const [month, category, limit, spent, left] = x.budgetHeaders
  const current = rows.map((r, i) => ({ ...r, source: i + 2 })).filter(r => r.month === now).sort((a, b) => b.spent - a.spent)
  summary.row([periodLabel('month', today)], true)
  const currentAt = summary.table([category!, limit!, spent!, left!], (row, i) => {
    const r = current[i]!
    return [r.name, money(r.limit, `${sheet}!C${r.source}`), money(r.spent, `${sheet}!D${r.source}`), money(r.limit - r.spent, `B${row + 1}-C${row + 1}`)]
  }, current.length)
  summary.blank()
  const months = [...new Set(rows.map(r => r.month))].map(key => {
    const own = rows.filter(r => r.month === key)
    return { key, label: monthName(key), limit: sum(own, r => r.limit), spent: sum(own, r => r.spent) }
  })
  const monthAt = summary.table([month!, limit!, spent!, left!], (row, i) => {
    const m = months[i]!
    const by = (col: string) => `SUMPRODUCT((${sheet}!$A$2:$A$${rows.length + 1}="${m.key}")*${sheet}!$${col}$2:$${col}$${rows.length + 1})`
    return [m.label, money(m.limit, by('C')), money(m.spent, by('D')), money(m.limit - m.spent, `B${row + 1}-C${row + 1}`)]
  }, months.length)

  const pair = (row: number, list: { limit: number; spent: number }[]) => [
    { name: limit!, color: C.faint, ref: summary.ref(1, row, list.length), values: list.map(r => r.limit) },
    { name: spent!, color: C.out, ref: summary.ref(2, row, list.length), values: list.map(r => r.spent) },
  ]
  summary.chart({
    title: x.limitVsSpent(periodLabel('month', today)), type: 'bar',
    cats: { ref: summary.ref(0, currentAt, current.length), values: current.map(r => r.name) }, series: pair(currentAt, current),
  }, Math.max(280, 100 + current.length * 44))
  if (months.length > 1) summary.chart({
    title: x.budgetByMonth, type: 'column',
    cats: { ref: summary.ref(0, monthAt, months.length), values: months.map(m => m.label) }, series: pair(monthAt, months),
  })
  return report('budgets', 'seno-budget', [summary, detail])
}

function targets(data: Data, today: string): Report {
  const x = L.excel
  const goals = data.targets.map(t => ({ ...t, saved: savedIn(data.moves, t.id) }))
  const list = new Sheet(x.sheets.targets, [28, 17, 17, 17, 11, 13])
  list.head(x.targetHeaders)
  for (const t of goals) list.row([t.name, money(t.amount), money(t.saved),
    money(Math.max(t.amount - t.saved, 0), `MAX(B${list.next + 1}-C${list.next + 1},0)`),
    percent(t.saved / t.amount, `C${list.next + 1}/B${list.next + 1}`), t.deadline ? { date: t.deadline } : null])
  const moves = [...data.moves].sort((a, b) => a.date.localeCompare(b.date))
  const activity = new Sheet(x.sheets.activity, [13, 28, 18, 12, 17])
  activity.head(x.activityHeaders)
  for (const m of moves) activity.row([{ date: m.date }, data.targets.find(t => t.id === m.target_id)!.name, walletName(data, m.wallet_id),
    m.amount > 0 ? x.deposit : x.withdraw, money(m.amount)])

  const sheet = sheetRef(x.sheets.targets)
  const summary = new Sheet(x.sheets.summary, [28, 17, 17, 17, 11])
  summary.title(`Seno · ${x.files.targets}`, x.all)
  const [name, goal, saved, left, progress] = x.targetHeaders
  const goalAt = summary.table([name!, goal!, saved!, left!, progress!], (_, i) => {
    const t = goals[i]!
    return [t.name, money(t.amount, `${sheet}!B${i + 2}`), money(t.saved, `${sheet}!C${i + 2}`), money(Math.max(t.amount - t.saved, 0), `${sheet}!D${i + 2}`), percent(t.saved / t.amount, `${sheet}!E${i + 2}`)]
  }, goals.length)
  if (goals.length) {
    const end = goalAt + goals.length
    const amount = sum(goals, t => t.amount), held = sum(goals, t => t.saved), rest = sum(goals, t => Math.max(t.amount - t.saved, 0))
    summary.row([x.total, money(amount, `SUM(B${goalAt + 1}:B${end})`), money(held, `SUM(C${goalAt + 1}:C${end})`),
      money(rest, `SUM(D${goalAt + 1}:D${end})`), percent(held / amount, `C${end + 1}/B${end + 1}`)], true)
  }
  summary.blank()
  const now = today.slice(0, 7)
  const firstMonth = moves[0]?.date.slice(0, 7)
  const lastMonth = moves.at(-1)?.date.slice(0, 7) ?? now
  const history = firstMonth ? monthRange(firstMonth, lastMonth > now ? lastMonth : now)
    .map(key => ({ label: monthName(key), total: sum(moves, m => m.date.slice(0, 7) <= key ? m.amount : 0), end: nextMonth(key) })) : []
  const historyAt = summary.table([x.month, x.savedTotal], (_, i) => {
    const h = history[i]!
    const [y, m] = h.end.split('-').map(Number)
    const a = sheetRef(x.sheets.activity), n = moves.length + 1
    return [h.label, money(h.total, `SUMPRODUCT((${a}!$A$2:$A$${n}<DATE(${y},${m},1))*${a}!$E$2:$E$${n})`)]
  }, history.length)

  if (goals.length) {
    const cats = { ref: summary.ref(0, goalAt, goals.length), values: goals.map(t => t.name) }
    summary.chart({
      title: x.goalProgress, type: 'bar', stacked: true, cats,
      series: [
        { name: saved!, color: C.in, ref: summary.ref(2, goalAt, goals.length), values: goals.map(t => t.saved) },
        { name: left!, color: C.faint, ref: summary.ref(3, goalAt, goals.length), values: goals.map(t => Math.max(t.amount - t.saved, 0)) },
      ],
    }, Math.max(260, 90 + goals.length * 34))
  }
  summary.chart({
    title: x.savedTotal, type: 'column',
    cats: { ref: summary.ref(0, historyAt, history.length), values: history.map(h => h.label) },
    series: [{ name: x.savedTotal, color: C.in, ref: summary.ref(1, historyAt, history.length), values: history.map(h => h.total) }],
  })
  return report('targets', 'seno-goals', [summary, list, activity])
}

// Periode berlaku untuk Transaksi dan Budget. Utang piutang dan Target selalu seluruhnya.
export function buildReport(key: ReportKey, data: Data, period: Period, today: string): Report {
  if (key === 'tx') return transactions(data, period, today)
  if (key === 'budgets') return budgets(data, period, today)
  return key === 'debts' ? debts(data) : targets(data, today)
}
export const REPORT_KEYS: ReportKey[] = ['tx', 'debts', 'budgets', 'targets']
