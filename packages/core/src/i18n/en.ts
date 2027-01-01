// Teks milik engine: label, tanggal, Excel, backup, dan pengingat. Bentuk kamus ini jadi acuan bahasa lain.
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SHORT_MONTHS = MONTHS.map(m => m.slice(0, 3))

export const en = {
  kind: { expense: 'Expense', income: 'Income', transfer: 'Transfer' },
  priority: { must: 'Must', need: 'Need', want: 'Want' },
  walletType: { cash: 'Cash', bank: 'Bank', ewallet: 'E-wallet' },
  noLabel: 'No label',
  debtEntry: {
    borrow: (name: string) => `Borrowed from ${name}`, lend: (name: string) => `Lent to ${name}`,
    pay: (name: string) => `Paid back ${name}`, receive: (name: string) => `Received from ${name}`,
  },
  noCategory: 'Uncategorized',
  // Urutan sama di semua bahasa: dipakai untuk mengenali nama bawaan.
  defaults: {
    expense: ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment', 'Other', 'Admin fee'],
    income: ['Salary', 'Bonus', 'Other'],
    wallets: ['Cash', 'Bank', 'E-wallet'],
  },
  date: {
    weekdays: WEEKDAYS,
    shortDays: SHORT_DAYS,
    months: MONTHS,
    shortMonths: SHORT_MONTHS,
    // weekday 0-6, month 0-11
    day: (weekday: number, d: number, month: number, year?: number) => `${SHORT_DAYS[weekday]}, ${d} ${SHORT_MONTHS[month]}${year ? ' ' + year : ''}`,
    dayMonth: (d: number, month: number) => `${d} ${MONTHS[month]}`,
    monthYear: (month: number, year: number) => `${MONTHS[month]} ${year}`,
    shortMonth: (month: number, year?: number) => SHORT_MONTHS[month]! + (year ? ' ' + year : ''),
  },
  excel: {
    sheets: { dashboard: 'Dashboard', flow: 'Cash flow', tx: 'Transactions', wallets: 'Wallets', targets: 'Goals', budgets: 'Budgets', rules: 'Schedules', debts: 'Debts & Loans', options: 'Options', payments: 'Payments', activity: 'Activity' },
    txHeaders: ['Date', 'Type', 'Amount', 'Wallet', 'To wallet', 'Category', 'Priority', 'Note'],
    optionHeaders: ['Type', 'Wallet', 'Expense category', 'Income category', 'Priority'],
    period: 'Period', all: 'All time', net: 'Net', balanceNow: 'Current total balance',
    byCategory: 'Expense by category', byPriority: 'Expense by priority', total: 'Total',
    walletHeaders: ['Name', 'Type', 'Opening balance', 'Current balance', 'In goals', 'Available'],
    targetHeaders: ['Name', 'Goal', 'Saved', 'Remaining', 'Progress', 'Deadline'],
    budgetHeaders: ['Month', 'Category', 'Limit', 'Spent', 'Remaining'],
    ruleHeaders: ['Name', 'Type', 'Amount', 'Wallet', 'Schedule', 'Next'],
    every: { day: 'Daily', week: 'Weekly', month: 'Monthly' }, shortcut: 'Shortcut',
    debtHeaders: ['Name', 'Type', 'Amount', 'Paid', 'Remaining', 'Wallet', 'Date', 'Deadline'],
    files: { tx: 'Transactions', debts: 'Debts & Loans', budgets: 'Budget', targets: 'Goals', all: 'Overview' },
    month: 'Month', balance: 'Balance', noData: 'No data yet',
    cashFlow: 'Cash flow', balanceTrend: 'Total balance', paidVsLeft: 'Paid and remaining', byPerson: 'By person',
    limitVsSpent: (month: string) => `Limit and spending, ${month}`, budgetByMonth: 'Budget by month',
    goalProgress: 'Goal progress', savedTotal: 'Total saved', deposit: 'Deposit', withdraw: 'Withdrawal',
    paymentHeaders: ['Date', 'Name', 'Type', 'Amount', 'Wallet'],
    activityHeaders: ['Date', 'Goal', 'Wallet', 'Type', 'Amount'],
    owe: 'Debt', lend: 'Loan',
    more: (n: number) => `+${n} more`,
    lastMonths: (n: number) => `last ${n} months`,
    share: 'Share', used: 'Used', budgetUsed: 'Budget used', debtLeft: 'Debt left', loanLeft: 'Loan left', paidBack: 'Paid back', received: 'Received back',
  },
  import: {
    notTemplate: 'Not a Seno template',
    row: (n: number, message: string) => `Row ${n}: ${message}`,
    badDate: 'invalid date',
    badKind: (kinds: string[]) => `type must be ${kinds[0]}, ${kinds[1]}, or ${kinds[2]}`,
    badAmount: 'amount must be a whole number above 0',
    manyWallets: (name: string) => `more than one wallet is named "${name}"`,
    noWallet: (name: string) => `wallet "${name}" does not exist`,
    sameWallet: 'destination wallet must be different',
    toOnlyTransfer: '"To wallet" is only for transfers',
    badPriority: (names: string[]) => `priority must be ${names[0]}, ${names[1]}, or ${names[2]}`,
    longNote: 'note is longer than 120 characters',
    longCategory: 'category name is longer than 40 characters',
  },
  backup: { notJson: 'The file is not JSON', notSeno: 'Not a Seno backup', version: 'Unsupported backup version', broken: 'The backup is damaged' },
  reminder: {
    channel: 'Reminders',
    testTitle: 'Test reminder', testBody: 'Seno notifications are working.',
    eveningTitle: 'Logged everything today?', eveningBody: 'Add today’s spending before you forget.',
    over: 'Budget exceeded', full: 'Budget used up',
    reached: (percent: number) => `Budget at ${percent}%`,
    dueToday: 'Due today', dueTomorrow: 'Due tomorrow', tomorrow: 'tomorrow',
    dueItem: { owe: (name: string) => `Pay ${name}`, lend: (name: string) => `Collect from ${name}` },
    list: (items: string[], rest: number) => items.join(', ') + (rest > 0 ? `, ${rest} more` : ''),
  },
}
export type Messages = typeof en
