import type { Messages } from './en'

const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const SHORT_MONTHS = MONTHS.map(m => m.slice(0, 3))

export const id: Messages = {
  kind: { expense: 'Keluar', income: 'Masuk', transfer: 'Transfer' },
  priority: { must: 'Must', need: 'Need', want: 'Want' },
  walletType: { cash: 'Cash', bank: 'Bank', ewallet: 'E-wallet' },
  noLabel: 'Tanpa label',
  debtEntry: {
    borrow: name => `Utang dari ${name}`, lend: name => `Piutang ke ${name}`,
    pay: name => `Bayar utang ke ${name}`, receive: name => `Terima dari ${name}`,
  },
  noCategory: 'Tanpa kategori',
  defaults: {
    expense: ['Makan', 'Transportasi', 'Belanja', 'Tagihan', 'Kesehatan', 'Hiburan', 'Lainnya', 'Biaya admin'],
    income: ['Gaji', 'Bonus', 'Lainnya'],
    wallets: ['Cash', 'Bank', 'E-wallet'],
  },
  date: {
    weekdays: WEEKDAYS,
    shortDays: SHORT_DAYS,
    months: MONTHS,
    shortMonths: SHORT_MONTHS,
    day: (weekday, d, month, year) => `${SHORT_DAYS[weekday]}, ${d} ${SHORT_MONTHS[month]}${year ? ' ' + year : ''}`,
    dayMonth: (d, month) => `${d} ${MONTHS[month]}`,
    monthYear: (month, year) => `${MONTHS[month]} ${year}`,
    shortMonth: (month, year) => SHORT_MONTHS[month]! + (year ? ' ' + year : ''),
  },
  excel: {
    sheets: { summary: 'Ringkasan', tx: 'Transaksi', wallets: 'Dompet', targets: 'Target', budgets: 'Budget', rules: 'Jadwal', debts: 'Utang Piutang', options: 'Isian', payments: 'Pembayaran', activity: 'Setor Tarik' },
    txHeaders: ['Tanggal', 'Jenis', 'Nominal', 'Dompet', 'Ke dompet', 'Kategori', 'Prioritas', 'Catatan'],
    optionHeaders: ['Jenis', 'Dompet', 'Kategori keluar', 'Kategori masuk', 'Prioritas'],
    period: 'Periode', all: 'Semua', net: 'Selisih', balanceNow: 'Total saldo saat ini',
    byCategory: 'Keluar per kategori', byPriority: 'Keluar per prioritas', total: 'Jumlah',
    walletHeaders: ['Nama', 'Tipe', 'Saldo awal', 'Saldo saat ini', 'Di target', 'Bisa dipakai'],
    targetHeaders: ['Nama', 'Target', 'Terkumpul', 'Kurang', 'Progres', 'Tenggat'],
    budgetHeaders: ['Bulan', 'Kategori', 'Limit', 'Terpakai', 'Sisa'],
    ruleHeaders: ['Nama', 'Jenis', 'Nominal', 'Dompet', 'Jadwal', 'Berikutnya'],
    every: { day: 'Harian', week: 'Mingguan', month: 'Bulanan' }, shortcut: 'Shortcut',
    debtHeaders: ['Nama', 'Jenis', 'Nominal', 'Terbayar', 'Sisa', 'Dompet', 'Tanggal', 'Tenggat'],
    files: { tx: 'Transaksi', debts: 'Utang Piutang', budgets: 'Budget', targets: 'Target' },
    month: 'Bulan', balance: 'Saldo', noData: 'Belum ada data',
    cashFlow: 'Arus kas', balanceTrend: 'Total saldo', paidVsLeft: 'Terbayar dan sisa', byPerson: 'Per orang',
    limitVsSpent: month => `Limit dan pemakaian, ${month}`, budgetByMonth: 'Budget per bulan',
    goalProgress: 'Progres target', savedTotal: 'Total terkumpul', deposit: 'Setor', withdraw: 'Tarik',
    paymentHeaders: ['Tanggal', 'Nama', 'Jenis', 'Nominal', 'Dompet'],
    activityHeaders: ['Tanggal', 'Target', 'Dompet', 'Jenis', 'Nominal'],
    owe: 'Utang', lend: 'Piutang',
  },
  import: {
    notTemplate: 'Bukan template Seno',
    row: (n, message) => `Baris ${n}: ${message}`,
    badDate: 'tanggal tidak valid',
    badKind: kinds => `jenis harus ${kinds[0]}, ${kinds[1]}, atau ${kinds[2]}`,
    badAmount: 'nominal harus bilangan bulat di atas 0',
    manyWallets: name => `ada lebih dari satu dompet "${name}"`,
    noWallet: name => `dompet "${name}" tidak ada`,
    sameWallet: 'dompet tujuan harus berbeda',
    toOnlyTransfer: '"Ke dompet" hanya untuk Transfer',
    badPriority: names => `prioritas harus ${names[0]}, ${names[1]}, atau ${names[2]}`,
    longNote: 'catatan lebih dari 120 huruf',
    longCategory: 'nama kategori lebih dari 40 huruf',
  },
  backup: { notJson: 'File bukan JSON', notSeno: 'Bukan backup Seno', version: 'Versi backup tidak didukung', broken: 'Isi backup rusak' },
  reminder: {
    channel: 'Pengingat',
    testTitle: 'Tes pengingat', testBody: 'Notifikasi Seno berfungsi.',
    eveningTitle: 'Sudah catat hari ini?', eveningBody: 'Catat pengeluaran hari ini sebelum lupa.',
    over: 'Budget terlewati', full: 'Budget habis',
    reached: percent => `Budget sudah ${percent}%`,
    list: (items, rest) => items.join(', ') + (rest > 0 ? `, ${rest} lainnya` : ''),
  },
}
