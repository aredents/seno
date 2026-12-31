// Laporan Excel. Tiap file: satu sheet Dashboard (angka utama, kisi grafik, tabel rapat, muat satu halaman),
// lalu sheet data. "all" menggabungkan keempat laporan dalam satu file.
import { nextMonth, txSheet, type Period } from './excel'
import { budgetRows, debtFlows, paidOf, savedIn } from './finance'
import { L } from './i18n'
import type { Data, Tx } from './types'
import { column, sheetRef, type Chart, type Extras, type Ref } from './xlsx'

export type ReportKey = 'tx' | 'debts' | 'budgets' | 'targets' | 'all'
export type Report = { key: ReportKey; file: string; sheets: object[]; extras: Extras[] }

const MONEY = '"Rp" #,##0;[Red]-"Rp" #,##0'
const INK = '#1F2126', MUTED = '#6B6F7A', RULE = '#E1E3E7', CARD = '#F3F4F6', PAPER = '#FFFFFF'
const C = { in: '2E9E6B', out: '3A3D45', dark: '1F2126', mid: '6B6F7A', soft: 'B4B8C0', faint: 'D9DBE0' }
// Panjang daftar di dashboard. Sisanya digabung jadi satu baris; rinciannya ada di sheet data.
const TOP = { categories: 8, rows: 10, months: 12 }

type Num = { v: number; f?: string; format: string }
type Val = string | null | Num | { date: string }
const money = (v: number, f?: string): Num => ({ v, f, format: MONEY })
const percent = (v: number, f?: string): Num => ({ v, f, format: '0%' })
const head = (value: string) => ({ value, fontWeight: 'bold' as const, backgroundColor: INK, textColor: PAPER })

// Isi satu sel. Rumusnya dicatat menurut alamat, disisipkan setelah file jadi.
function cell(v: Val, col: number, row: number, formulas: Record<string, string>) {
  if (v === null || typeof v === 'string') return { value: v }
  if ('date' in v) return { value: new Date(v.date + 'T00:00Z'), type: Date, format: 'yyyy-mm-dd' }
  if (v.f) formulas[column(col) + (row + 1)] = v.f
  return { value: v.v, type: Number, format: v.format }
}

type Out = { sheet: object; extra: Extras }

// Sheet data: satu tabel mulai dari A1, judul kolom dibekukan.
class Sheet {
  private data: object[][] = []
  private formulas: Record<string, string> = {}
  readonly name: string
  private widths: number[]
  constructor(name: string, widths: number[], titles: readonly string[]) {
    this.name = name
    this.widths = widths
    this.data.push(titles.map(head))
  }
  get next() { return this.data.length }
  ref(col: number, row: number, count: number): Ref { return { sheet: this.name, col, row, count } }
  row(values: Val[]) {
    const at = this.data.length
    this.data.push(values.map((v, col) => ({ ...cell(v, col, at, this.formulas), bottomBorderStyle: 'thin', bottomBorderColor: RULE })))
  }
  out(): Out {
    const columns = this.widths.map(width => ({ width }))
    if (this.data.length === 1) this.row([L.excel.noData])
    return { sheet: { sheet: this.name, columns, data: this.data, orientation: 'landscape', stickyRowsCount: 1 }, extra: { charts: [], formulas: this.formulas } }
  }
}

// Alamat di dalam tabel dashboard. k = kolom ke berapa di tabel itu.
type At = {
  cell: (k: number) => string // sel di baris yang sedang diisi
  above: (k: number) => string // semua baris di atasnya
}
type Table = { spans: number[]; titles: readonly string[]; count: number; row: (i: number, at: At) => Val[]; refs: Ref[] }

// Dashboard: judul, kartu angka (4 per baris), grafik (masing-masing 4 kolom), lalu tabel berjajar.
class Board {
  private kpis: { label: string; value: Num }[] = []
  private charts: Omit<Chart, 'from' | 'to'>[] = []
  private tables: Table[] = []
  readonly name = L.excel.sheets.dashboard
  private cols: 8 | 12
  private heading: string
  private sub: string
  constructor(cols: 8 | 12, heading: string, sub: string) { this.cols = cols; this.heading = heading; this.sub = sub }

  // Di dashboard 12 kolom ada ruang untuk kolom nama selebar dua kisi.
  get nameSpan() { return this.cols === 12 ? 2 : 1 }
  // Mengembalikan alamat sel angkanya.
  kpi(label: string, value: Num) {
    const i = this.kpis.push({ label, value }) - 1
    return column((i % 4) * this.cols / 4) + (5 + Math.floor(i / 4) * 3)
  }
  // Mengembalikan acuan tiap kolom untuk grafik. Barisnya baru diketahui saat disusun.
  table(spans: number[], titles: readonly string[], count: number, row: Table['row']): Ref[] {
    const refs = spans.map(() => ({ sheet: this.name, col: 0, row: 0, count }))
    this.tables.push({ spans, titles, count, row, refs })
    return refs
  }
  chart(chart: Omit<Chart, 'from' | 'to'>) {
    if (chart.cats.values.length) this.charts.push(chart)
  }

  out(): Out {
    const data: (object | null)[][] = [], formulas: Record<string, string> = {}
    const line = (row: number) => {
      while (data.length <= row) data.push(Array<object | null>(this.cols).fill(null))
      return data[row]!
    }
    const put = (row: number, col: number, span: number, content: object) => {
      line(row)[col] = span > 1 ? { ...content, columnSpan: span } : content
    }
    const gap = (row: number) => put(row, 0, 1, { value: null, height: 8 })

    put(0, 0, this.cols, { value: this.heading, fontSize: 18, fontWeight: 'bold', textColor: INK, height: 26 })
    put(1, 0, this.cols, { value: this.sub, textColor: MUTED })
    gap(2)

    const wide = this.cols / 4
    // Garis putih di kiri-kanan memisahkan kartu yang bersebelahan.
    const card = { backgroundColor: CARD, indent: 1, align: 'left', alignVertical: 'center', leftBorderStyle: 'thick', leftBorderColor: PAPER, rightBorderStyle: 'thick', rightBorderColor: PAPER }
    this.kpis.forEach(({ label, value }, i) => {
      const row = 3 + Math.floor(i / 4) * 3, col = (i % 4) * wide
      put(row, col, wide, { value: label, ...card, textColor: MUTED, fontSize: 9, height: 20 })
      put(row + 1, col, wide, { ...cell(value, col, row + 1, formulas), ...card, textColor: INK, fontSize: 18, fontWeight: 'bold', height: 30 })
      gap(row + 2)
    })

    const perRow = this.cols / 4, tall = this.cols === 8 ? 16 : 15
    const top = 3 + Math.ceil(this.kpis.length / 4) * 3
    const charts = this.charts.map((chart, i): Chart => {
      const col = (i % perRow) * 4, row = top + Math.floor(i / perRow) * (tall + 1)
      line(row + tall)
      return { ...chart, from: { col, row }, to: { col: col + 4, row: row + tall } }
    })

    let y = top + Math.ceil(charts.length / perRow) * (tall + 1), x = 0, height = 0
    for (const table of this.tables) {
      const width = table.spans.reduce((a, b) => a + b, 0)
      if (x + width > this.cols) { gap(y + height); y += height + 1; x = 0; height = 0 }
      const cols = table.spans.map((_, k) => x + table.spans.slice(0, k).reduce((a, b) => a + b, 0))
      table.titles.forEach((title, k) => put(y, cols[k]!, table.spans[k]!, { ...head(title), indent: 1, align: k ? 'right' : 'left' }))
      const rows = Math.max(table.count, 1)
      for (let i = 0; i < rows; i++) {
        const row = y + 1 + i, letter = (k: number) => column(cols[k]!)
        const values = table.count ? table.row(i, { cell: k => letter(k) + (row + 1), above: k => `${letter(k)}${y + 2}:${letter(k)}${row}` }) : [L.excel.noData]
        table.spans.forEach((span, k) => put(row, cols[k]!, span,
          { ...cell(values[k] ?? null, cols[k]!, row, formulas), indent: 1, align: k ? 'right' : 'left', bottomBorderStyle: 'thin', bottomBorderColor: RULE }))
      }
      table.refs.forEach((ref, k) => { ref.col = cols[k]!; ref.row = y + 1 })
      x += width
      height = Math.max(height, rows + 1)
    }

    const columns = Array.from({ length: this.cols }, () => ({ width: this.cols === 8 ? 20 : 15 }))
    return {
      sheet: { sheet: this.name, columns, data, orientation: 'landscape', showGridLines: false },
      extra: { charts, formulas, onePage: true },
    }
  }
}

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
const q = (s: string) => `"${s.replaceAll('"', '""')}"`
// Kolom di sheet data, dari baris 2 sebanyak `count` baris.
const colOf = (sheet: string, count: number) => (col: string) => `${sheetRef(sheet)}!$${col}$2:$${col}$${count + 1}`
// Berapa baris yang ditampilkan sendiri-sendiri. Sisa satu baris tidak perlu digabung.
const shown = (length: number, top: number) => length > top + 1 ? top : length
const titled = (title: string, cut: boolean) => cut ? `${title} · ${L.excel.lastMonths(TOP.months)}` : title

// Tiap bagian mengisi dashboard dan mengembalikan sheet datanya.
// `full` = laporan bagian itu sendiri; tanpa itu hanya intinya, untuk file gabungan.

function transactions(board: Board, data: Data, period: Period, today: string): Out[] {
  const x = L.excel
  const txs = data.txs.filter(t => t.date.startsWith(prefixOf(period, today))).reverse() // lama ke baru
  const spent = txs.filter(t => t.kind === 'expense')
  const amount = (list: Required<Tx>[]) => sum(list, t => t.amount)
  const income = amount(txs.filter(t => t.kind === 'income')), expense = amount(spent)

  // Rumus menunjuk sheet Transaksi: A tanggal, B jenis, C nominal, F kategori, G prioritas.
  const at = colOf(x.sheets.tx, txs.length)
  const total = (kind: string, ...more: string[]) => txs.length ? `SUMPRODUCT((${at('B')}=${q(kind)})${more.map(m => `*(${m})`).join('')}*${at('C')})` : undefined
  const date = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `DATE(${y},${m},${d})` }

  const incomeCell = board.kpi(L.kind.income, money(income, total(L.kind.income)))
  const expenseCell = board.kpi(L.kind.expense, money(expense, total(L.kind.expense)))
  board.kpi(x.net, money(income - expense, `${incomeCell}-${expenseCell}`))
  const balance = sum(data.wallets, w => w.balance)
  board.kpi(x.balanceNow, money(balance, data.wallets.length ? `SUM(${colOf(x.sheets.wallets, data.wallets.length)('D')})` : undefined))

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
      key, label: daily ? String(Number(key.slice(8))) : monthName(key),
      income: amount(inside.filter(t => t.kind === 'income')), expense: amount(inside.filter(t => t.kind === 'expense')),
      balance: opening + sum(flows, t => (t.date < today ? t.date : today).slice(0, size) > key ? 0 : t.kind === 'income' ? t.amount : t.kind === 'expense' ? -t.amount : 0),
    }
  })
  const within = (key: string) => daily ? [`${at('A')}=${date(key)}`]
    : [`${at('A')}>=${date(key + '-01')}`, `${at('A')}<${date(nextMonth(key) + '-01')}`]
  const flowSheet = new Sheet(x.sheets.flow, [18, 17, 17, 17, 17], [daily ? periodLabel(period, today) : x.month, L.kind.income, L.kind.expense, x.net, x.balance])
  for (const f of flow) {
    const row = flowSheet.next + 1
    flowSheet.row([f.label, money(f.income, total(L.kind.income, ...within(f.key))), money(f.expense, total(L.kind.expense, ...within(f.key))),
      money(f.income - f.expense, `B${row}-C${row}`), money(f.balance)])
  }
  // Di dashboard per bulan paling banyak setahun terakhir.
  const points = daily ? flow : flow.slice(-TOP.months)
  const flowRef = (col: number) => flowSheet.ref(col, 1 + flow.length - points.length, points.length)
  const cats = { ref: flowRef(0), values: points.map(f => f.label) }
  const cut = points.length < flow.length
  board.chart({
    title: titled(x.cashFlow, cut), type: 'column', cats,
    series: [
      { name: L.kind.income, color: C.in, ref: flowRef(1), values: points.map(f => f.income) },
      { name: L.kind.expense, color: C.out, ref: flowRef(2), values: points.map(f => f.expense) },
    ],
  })
  board.chart({ title: titled(x.balanceTrend, cut), type: 'line', cats, series: [{ name: x.balance, color: C.dark, ref: flowRef(4), values: points.map(f => f.balance) }] })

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
  const top = shown(categories.length, TOP.categories)
  const rows = categories.slice(0, top).map(c => ({ ...c, more: false }))
  if (categories.length > top) rows.push({ name: x.more(categories.length - top), amount: sum(categories.slice(top), c => c.amount), empty: false, more: true })
  const share = (v: number, ref: string) => percent(expense ? v / expense : 0, `IF(${expenseCell}=0,0,${ref}/${expenseCell})`)
  const [categoryName, categoryTotal] = board.table([board.nameSpan, 1, 1], [x.byCategory, x.total, x.share], rows.length, (i, here) => {
    const c = rows[i]!
    const formula = c.more ? `${expenseCell}-SUM(${here.above(1)})` : total(L.kind.expense, `${at('F')}=${q(c.empty ? '' : c.name)}`)
    return [c.name, money(c.amount, formula), share(c.amount, here.cell(1))]
  })
  board.chart({
    title: x.byCategory, type: 'bar', labels: true,
    cats: { ref: categoryName!, values: rows.map(c => c.name) },
    series: [{ name: x.total, color: C.out, ref: categoryTotal!, values: rows.map(c => c.amount) }],
  })
  const priorities = [...Object.entries(L.priority), ['', L.noLabel] as const]
    .map(([key, name]) => ({ key, name, amount: amount(spent.filter(t => (t.priority ?? '') === key)) }))
  const [priorityName, priorityTotal] = board.table([board.nameSpan, 1, 1], [x.byPriority, x.total, x.share], priorities.length, (i, here) => {
    const p = priorities[i]!
    return [p.name, money(p.amount, total(L.kind.expense, `${at('G')}=${q(p.key ? p.name : '')}`)), share(p.amount, here.cell(1))]
  })
  if (expense) board.chart({
    title: x.byPriority, type: 'doughnut', colors: [C.dark, C.mid, C.soft, C.faint],
    cats: { ref: priorityName!, values: priorities.map(p => p.name) },
    series: [{ name: x.total, color: C.dark, ref: priorityTotal!, values: priorities.map(p => p.amount) }],
  })

  const wallets = new Sheet(x.sheets.wallets, [22, 14, 17, 17, 17, 17], x.walletHeaders)
  for (const w of data.wallets) wallets.row([w.name, L.walletType[w.type], money(w.initial_balance), money(w.balance), money(w.saved),
    money(w.balance - w.saved, `D${wallets.next + 1}-E${wallets.next + 1}`)])
  const source = sheetRef(x.sheets.wallets)
  board.table([board.nameSpan, board.nameSpan], [x.sheets.wallets, x.balance], data.wallets.length, i => {
    const w = data.wallets[i]!
    return [w.name, money(w.balance, `${source}!D${i + 2}`)]
  })
  const rules = new Sheet(x.sheets.rules, [24, 11, 17, 18, 14, 13], x.ruleHeaders)
  for (const r of data.rules) rules.row([r.name || r.note || null, L.kind[r.kind], money(r.amount), walletName(data, r.wallet_id),
    r.every ? x.every[r.every] : x.shortcut, r.next ? { date: r.next } : null])

  // Sheet Transaksi memakai bentuk yang sama dengan template, jadi tetap bisa diimpor. Hanya judulnya disamakan.
  const list = txSheet(data, txs, MONEY)
  list.data[0] = x.txHeaders.map(head)
  return [flowSheet.out(), { sheet: list, extra: { charts: [], formulas: {} } }, wallets.out(), rules.out()]
}

function debts(board: Board, data: Data, full: boolean): Out[] {
  const x = L.excel
  const records = data.debts.map(d => { const paid = paidOf(data.payments, d.id); return { ...d, paid, left: d.amount - paid, type: d.kind === 'owe' ? x.owe : x.lend } })
  const list = new Sheet(x.sheets.debts, [24, 12, 17, 17, 17, 18, 13, 13], x.debtHeaders)
  for (const d of records) list.row([d.name, d.type, money(d.amount), money(d.paid), money(d.left, `C${list.next + 1}-D${list.next + 1}`),
    walletName(data, d.wallet_id), { date: d.date }, d.deadline ? { date: d.deadline } : null])
  const payments = new Sheet(x.sheets.payments, [13, 24, 12, 17, 18], x.paymentHeaders)
  for (const p of [...data.payments].sort((a, b) => a.date.localeCompare(b.date))) {
    const d = records.find(r => r.id === p.debt_id)!
    payments.row([{ date: p.date }, d.name, d.type, money(p.amount), walletName(data, p.wallet_id)])
  }

  const at = colOf(x.sheets.debts, records.length)
  const by = (type: string, col: string) => records.length ? `SUMPRODUCT((${at('B')}=${q(type)})*${at(col)})` : undefined
  const totals = ([['owe', x.owe], ['lend', x.lend]] as const).map(([kind, name]) => {
    const own = records.filter(d => d.kind === kind)
    return { name, amount: sum(own, d => d.amount), paid: sum(own, d => d.paid), left: sum(own, d => d.left) }
  })
  board.kpi(x.debtLeft, money(totals[0]!.left, by(x.owe, 'E')))
  board.kpi(x.loanLeft, money(totals[1]!.left, by(x.lend, 'E')))
  if (full) {
    board.kpi(x.paidBack, money(totals[0]!.paid, by(x.owe, 'D')))
    board.kpi(x.received, money(totals[1]!.paid, by(x.lend, 'D')))
  }

  // Yang belum lunas dulu, sisa terbesar di atas.
  const order = records.map((d, i) => ({ ...d, source: i + 2 })).sort((a, b) => b.left - a.left)
  const sheet = sheetRef(x.sheets.debts)
  const label = (d: { name: string; type: string; date: string }) => {
    const twin = records.filter(r => r.name === d.name && r.type === d.type).length > 1
    return `${d.name} (${d.type}${twin ? `, ${d.date}` : ''})`
  }
  const top = shown(order.length, TOP.rows)
  const rest = order.slice(top)
  const people = order.slice(0, top).map(d => ({ name: label(d), paid: d.paid, left: d.left, source: d.source }))
  if (rest.length) people.push({ name: x.more(rest.length), paid: sum(rest, d => d.paid), left: sum(rest, d => d.left), source: 0 })

  const [, type, amount, paid, left] = x.debtHeaders
  const stacked = (paidRef: Ref, leftRef: Ref, values: { paid: number; left: number }[]) => [
    { name: paid!, color: C.in, ref: paidRef, values: values.map(v => v.paid) },
    { name: left!, color: C.faint, ref: leftRef, values: values.map(v => v.left) },
  ]
  if (full) {
    const byType = board.table([1, 1, 1, 1], [type!, amount!, paid!, left!], 2, (i, here) => {
      const t = totals[i]!
      return [t.name, money(t.amount, by(t.name, 'C')), money(t.paid, by(t.name, 'D')), money(t.left, `${here.cell(1)}-${here.cell(2)}`)]
    })
    if (records.length) board.chart({ title: x.paidVsLeft, type: 'column', stacked: true, cats: { ref: byType[0]!, values: totals.map(t => t.name) }, series: stacked(byType[2]!, byType[3]!, totals) })
  }
  const byPerson = board.table([full ? 2 : 1, 1, 1], [x.debtHeaders[0]!, paid!, left!], people.length, (i, here) => {
    const d = people[i]!
    const value = (k: number, col: string, v: number) => money(v, d.source ? `${sheet}!${col}${d.source}` : `SUM(${at(col)})-SUM(${here.above(k)})`)
    return [d.name, value(1, 'D', d.paid), value(2, 'E', d.left)]
  })
  if (full && records.length) board.chart({ title: x.byPerson, type: 'bar', stacked: true, cats: { ref: byPerson[0]!, values: people.map(d => d.name) }, series: stacked(byPerson[1]!, byPerson[2]!, people) })
  return [list.out(), payments.out()]
}

function budgets(board: Board, data: Data, period: Period, today: string, full: boolean): Out[] {
  const x = L.excel
  // Bulan yang ikut: bulan ini, Januari sampai sekarang, atau sejak budget pertama.
  const now = today.slice(0, 7)
  const from = period === 'month' ? now : period === 'year' ? `${today.slice(0, 4)}-01` : data.budgets.map(b => b.month).sort()[0] ?? now
  const rows = monthRange(from, now).flatMap(month => budgetRows(data, month).filter(r => r.limit)
    .map(r => ({ month, name: r.category.name, limit: r.limit, spent: r.spent })))
  const detail = new Sheet(x.sheets.budgets, [11, 24, 17, 17, 17], x.budgetHeaders)
  for (const r of rows) detail.row([r.month, r.name, money(r.limit), money(r.spent), money(r.limit - r.spent, `C${detail.next + 1}-D${detail.next + 1}`)])

  const at = colOf(x.sheets.budgets, rows.length)
  const by = (month: string, col: string) => rows.length ? `SUMPRODUCT((${at('A')}=${q(month)})*${at(col)})` : undefined
  const sheet = sheetRef(x.sheets.budgets)
  const [month, category, limit, spent, left] = x.budgetHeaders
  const current = rows.map((r, i) => ({ ...r, source: i + 2 })).filter(r => r.month === now).sort((a, b) => b.spent - a.spent)
  const limitNow = sum(current, r => r.limit), spentNow = sum(current, r => r.spent)
  const used = (cellSpent: string, cellLimit: string) => percent(limitNow ? spentNow / limitNow : 0, `IF(${cellLimit}=0,0,${cellSpent}/${cellLimit})`)
  if (full) {
    const limitCell = board.kpi(limit!, money(limitNow, by(now, 'C')))
    const spentCell = board.kpi(spent!, money(spentNow, by(now, 'D')))
    board.kpi(left!, money(limitNow - spentNow, `${limitCell}-${spentCell}`))
    board.kpi(x.used, used(spentCell, limitCell))
  } else board.kpi(x.budgetUsed, percent(limitNow ? spentNow / limitNow : 0,
    rows.length ? `IF(${by(now, 'C')}=0,0,${by(now, 'D')}/${by(now, 'C')})` : undefined))

  const top = shown(current.length, TOP.rows)
  const rest = current.slice(top)
  const shownRows = current.slice(0, top).map(r => ({ name: r.name, limit: r.limit, spent: r.spent, source: r.source }))
  if (rest.length) shownRows.push({ name: x.more(rest.length), limit: sum(rest, r => r.limit), spent: sum(rest, r => r.spent), source: 0 })
  const pair = (limitRef: Ref, spentRef: Ref, list: { limit: number; spent: number }[]) => [
    { name: limit!, color: C.faint, ref: limitRef, values: list.map(r => r.limit) },
    { name: spent!, color: C.out, ref: spentRef, values: list.map(r => r.spent) },
  ]
  const byCategory = board.table([1, 1, 1, 1], [category!, limit!, spent!, left!], shownRows.length, (i, here) => {
    const r = shownRows[i]!
    const value = (k: number, col: string, v: number) => money(v, r.source ? `${sheet}!${col}${r.source}` : `${by(now, col)}-SUM(${here.above(k)})`)
    return [r.name, value(1, 'C', r.limit), value(2, 'D', r.spent), money(r.limit - r.spent, `${here.cell(1)}-${here.cell(2)}`)]
  })
  board.chart({
    title: x.limitVsSpent(periodLabel('month', today)), type: 'bar',
    cats: { ref: byCategory[0]!, values: shownRows.map(r => r.name) }, series: pair(byCategory[1]!, byCategory[2]!, shownRows),
  })
  if (full) {
    const all = [...new Set(rows.map(r => r.month))]
    const months = all.slice(-TOP.months).map(key => {
      const own = rows.filter(r => r.month === key)
      return { key, label: monthName(key), limit: sum(own, r => r.limit), spent: sum(own, r => r.spent) }
    })
    const byMonth = board.table([1, 1, 1, 1], [month!, limit!, spent!, left!], months.length, (i, here) => {
      const m = months[i]!
      return [m.label, money(m.limit, by(m.key, 'C')), money(m.spent, by(m.key, 'D')), money(m.limit - m.spent, `${here.cell(1)}-${here.cell(2)}`)]
    })
    if (months.length > 1) board.chart({
      title: titled(x.budgetByMonth, months.length < all.length), type: 'column',
      cats: { ref: byMonth[0]!, values: months.map(m => m.label) }, series: pair(byMonth[1]!, byMonth[2]!, months),
    })
  }
  return [detail.out()]
}

function targets(board: Board, data: Data, today: string, full: boolean): Out[] {
  const x = L.excel
  const goals = data.targets.map(t => ({ ...t, saved: savedIn(data.moves, t.id) }))
  const list = new Sheet(x.sheets.targets, [28, 17, 17, 17, 11, 13], x.targetHeaders)
  for (const t of goals) list.row([t.name, money(t.amount), money(t.saved),
    money(Math.max(t.amount - t.saved, 0), `MAX(B${list.next + 1}-C${list.next + 1},0)`),
    percent(t.saved / t.amount, `C${list.next + 1}/B${list.next + 1}`), t.deadline ? { date: t.deadline } : null])
  const moves = [...data.moves].sort((a, b) => a.date.localeCompare(b.date))
  const activity = new Sheet(x.sheets.activity, [13, 28, 18, 12, 17], x.activityHeaders)
  for (const m of moves) activity.row([{ date: m.date }, data.targets.find(t => t.id === m.target_id)!.name, walletName(data, m.wallet_id),
    m.amount > 0 ? x.deposit : x.withdraw, money(m.amount)])

  const at = colOf(x.sheets.targets, goals.length)
  const all = (col: string) => goals.length ? `SUM(${at(col)})` : undefined
  const [name, goal, saved, left, progress] = x.targetHeaders
  const restOf = (t: { amount: number; saved: number }) => Math.max(t.amount - t.saved, 0)
  const amount = sum(goals, t => t.amount), held = sum(goals, t => t.saved)
  if (full) {
    const goalCell = board.kpi(goal!, money(amount, all('B')))
    const savedCell = board.kpi(saved!, money(held, all('C')))
    board.kpi(left!, money(sum(goals, restOf), all('D')))
    board.kpi(progress!, percent(amount ? held / amount : 0, `IF(${goalCell}=0,0,${savedCell}/${goalCell})`))
  } else board.kpi(x.savedTotal, money(held, all('C')))

  const sheet = sheetRef(x.sheets.targets)
  const top = shown(goals.length, TOP.rows)
  const rest = goals.slice(top)
  const rows = goals.slice(0, top).map((t, i) => ({ name: t.name, amount: t.amount, saved: t.saved, left: restOf(t), source: i + 2 }))
  if (rest.length) rows.push({ name: x.more(rest.length), amount: sum(rest, t => t.amount), saved: sum(rest, t => t.saved), left: sum(rest, restOf), source: 0 })
  const span = full ? 2 : 1
  const byGoal = board.table([span, 1, 1, 1, 1], [name!, goal!, saved!, left!, progress!], rows.length, (i, here) => {
    const t = rows[i]!
    const value = (k: number, col: string, v: number) => money(v, t.source ? `${sheet}!${col}${t.source}` : `${all(col)}-SUM(${here.above(k)})`)
    return [t.name, value(1, 'B', t.amount), value(2, 'C', t.saved), value(3, 'D', t.left),
      percent(t.amount ? t.saved / t.amount : 0, `IF(${here.cell(1)}=0,0,${here.cell(2)}/${here.cell(1)})`)]
  })
  if (goals.length) board.chart({
    title: x.goalProgress, type: 'bar', stacked: true, cats: { ref: byGoal[0]!, values: rows.map(t => t.name) },
    series: [
      { name: saved!, color: C.in, ref: byGoal[2]!, values: rows.map(t => t.saved) },
      { name: left!, color: C.faint, ref: byGoal[3]!, values: rows.map(t => t.left) },
    ],
  })
  if (full) {
    const now = today.slice(0, 7)
    const firstMonth = moves[0]?.date.slice(0, 7)
    const lastMonth = moves.at(-1)?.date.slice(0, 7) ?? now
    const every = firstMonth ? monthRange(firstMonth, lastMonth > now ? lastMonth : now) : []
    const history = every.slice(-TOP.months).map(key => ({ label: monthName(key), total: sum(moves, m => m.date.slice(0, 7) <= key ? m.amount : 0), end: nextMonth(key) }))
    const byMonth = board.table([1, 1], [x.month, x.savedTotal], history.length, i => {
      const h = history[i]!
      const [y, m] = h.end.split('-').map(Number)
      const a = colOf(x.sheets.activity, moves.length)
      return [h.label, money(h.total, `SUMPRODUCT((${a('A')}<DATE(${y},${m},1))*${a('E')})`)]
    })
    board.chart({
      title: titled(x.savedTotal, history.length < every.length), type: 'column',
      cats: { ref: byMonth[0]!, values: history.map(h => h.label) },
      series: [{ name: x.savedTotal, color: C.in, ref: byMonth[1]!, values: history.map(h => h.total) }],
    })
  }
  return [list.out(), activity.out()]
}

const FILES: Record<ReportKey, string> = { tx: 'seno-transactions', debts: 'seno-debts', budgets: 'seno-budget', targets: 'seno-goals', all: 'seno-report' }

// Periode berlaku untuk Transaksi dan Budget. Utang piutang dan Target selalu seluruhnya.
export function buildReport(key: ReportKey, data: Data, period: Period, today: string): Report {
  const sub = key === 'debts' || key === 'targets' ? L.excel.all : periodLabel(period, today)
  const board = new Board(key === 'all' ? 12 : 8, `Seno · ${L.excel.files[key]}`, sub)
  let sheets: Out[]
  if (key === 'tx') sheets = transactions(board, data, period, today)
  else if (key === 'debts') sheets = debts(board, data, true)
  else if (key === 'budgets') sheets = budgets(board, data, period, today, true)
  else if (key === 'targets') sheets = targets(board, data, today, true)
  else {
    // Urutan panggilan menentukan urutan di dashboard; urutan sheet data diatur di bawah.
    const tx = transactions(board, data, period, today)
    const goals = targets(board, data, today, false)
    const debt = debts(board, data, false)
    const budget = budgets(board, data, period, today, false)
    sheets = [...tx, ...debt, ...budget, ...goals]
  }
  const out = [board.out(), ...sheets]
  return { key, file: FILES[key], sheets: out.map(o => o.sheet), extras: out.map(o => o.extra) }
}
export const REPORT_KEYS: ReportKey[] = ['tx', 'debts', 'budgets', 'targets']
