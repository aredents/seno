// Data contoh untuk pratinjau web. Tidak pernah dipakai di APK.
import { L, lang, type Category, type Data, type Move, type Rule, type Tx, type Wallet } from '@seno/core'

const NAMES = {
  en: { goal: 'Emergency fund', laptop: 'New laptop', friend: 'Friend', sister: 'Sister', coffee: 'Coffee', rent: 'Rent' },
  id: { goal: 'Dana darurat', laptop: 'Laptop baru', friend: 'Teman', sister: 'Kakak', coffee: 'Kopi', rent: 'Sewa' },
  ja: { goal: '貯金', laptop: '新しいノートPC', friend: '友達', sister: '姉', coffee: 'コーヒー', rent: '家賃' },
}

export function sampleData(): Data {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const daysAgo = (n: number) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n))
  const monthDay = (back: number, day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(Math.min(day, last))}`
  }
  const month = (back = 0) => monthDay(back, 1).slice(0, 7)
  const names = NAMES[lang]
  const expense = L.defaults.expense
  const income = L.defaults.income
  const walletNames = L.defaults.wallets

  const wallet = (id: number, initial_balance: number): Wallet => ({
    id, name: walletNames[id - 1]!, type: (['cash', 'bank', 'ewallet'] as const)[id - 1]!, initial_balance, balance: initial_balance, saved: 0,
  })
  const wallets = [wallet(1, 500_000), wallet(2, 12_000_000), wallet(3, 750_000)]
  const categories: Category[] = [
    ...expense.map((name, i) => ({ id: i + 1, name, kind: 'expense' as const, icon: null })),
    ...income.map((name, i) => ({ id: expense.length + i + 1, name, kind: 'income' as const, icon: null })),
  ]
  const [food, transport, shopping, bills, health, fun] = [1, 2, 3, 4, 5, 6]
  const [salary, bonus, extra] = [expense.length + 1, expense.length + 2, expense.length + 3]

  let next = 0
  const tx = (date: string, kind: Tx['kind'], amount: number, wallet_id: number,
    extra: Partial<Pick<Tx, 'to_wallet_id' | 'category_id' | 'priority' | 'note'>> = {}): Required<Tx> =>
    ({ id: ++next, kind, amount, wallet_id, to_wallet_id: null, category_id: null, priority: null, note: '', date, ...extra })
  const txs: Required<Tx>[] = [
    tx(monthDay(0, 1), 'income', 8_500_000, 2, { category_id: salary }),
    tx(monthDay(1, 1), 'income', 8_500_000, 2, { category_id: salary }),
    tx(monthDay(2, 1), 'income', 8_500_000, 2, { category_id: salary }),
    tx(daysAgo(8), 'income', 1_500_000, 2, { category_id: bonus }),
    tx(daysAgo(3), 'income', 350_000, 3, { category_id: extra }),
    tx(monthDay(0, 1), 'expense', 60_000, 1, { category_id: food, priority: 'must' }),
    tx(monthDay(0, 1), 'expense', 25_000, 3, { category_id: transport, priority: 'must' }),
    tx(monthDay(0, 1), 'expense', 320_000, 2, { category_id: shopping, priority: 'want' }),
    tx(monthDay(0, 1), 'expense', 450_000, 2, { category_id: bills, priority: 'must' }),
    tx(daysAgo(0), 'expense', 45_000, 1, { category_id: food, priority: 'must' }),
    tx(daysAgo(1), 'expense', 30_000, 3, { category_id: food, priority: 'need' }),
    tx(daysAgo(2), 'expense', 25_000, 3, { category_id: transport, priority: 'must' }),
    tx(daysAgo(4), 'expense', 320_000, 2, { category_id: shopping, priority: 'want' }),
    tx(daysAgo(5), 'expense', 85_000, 1, { category_id: food, priority: 'need' }),
    tx(daysAgo(6), 'expense', 60_000, 3, { category_id: food, priority: 'need' }),
    tx(daysAgo(7), 'expense', 180_000, 2, { category_id: shopping, priority: 'need' }),
    tx(daysAgo(9), 'expense', 150_000, 2, { category_id: health, priority: 'need' }),
    tx(daysAgo(10), 'expense', 120_000, 1, { category_id: fun, priority: 'want' }),
    tx(daysAgo(12), 'expense', 55_000, 1, { category_id: food, priority: 'must' }),
    tx(daysAgo(14), 'expense', 90_000, 3, { category_id: transport, priority: 'need' }),
    tx(daysAgo(18), 'expense', 275_000, 2, { category_id: bills, priority: 'must' }),
    tx(daysAgo(22), 'expense', 400_000, 2, { category_id: shopping, priority: 'want' }),
    tx(daysAgo(25), 'expense', 70_000, 1, { category_id: fun, priority: 'want' }),
    tx(daysAgo(35), 'expense', 500_000, 2, { category_id: shopping, priority: 'want' }),
    tx(monthDay(1, 1), 'expense', 450_000, 2, { category_id: bills, priority: 'must' }),
    tx(monthDay(2, 1), 'expense', 450_000, 2, { category_id: bills, priority: 'must' }),
    tx(daysAgo(5), 'transfer', 1_000_000, 2, { to_wallet_id: 1 }),
    tx(daysAgo(6), 'transfer', 250_000, 2, { to_wallet_id: 3 }),
  ]

  const targets = [
    { id: 1, name: names.goal, amount: 10_000_000, deadline: monthDay(-6, 1) },
    { id: 2, name: names.laptop, amount: 8_000_000, deadline: null },
  ]
  const moves: Move[] = [
    { id: 1, target_id: 1, wallet_id: 2, amount: 1_500_000, date: daysAgo(15), tx_id: null },
    { id: 2, target_id: 1, wallet_id: 2, amount: 1_000_000, date: daysAgo(45), tx_id: null },
    { id: 3, target_id: 2, wallet_id: 3, amount: 750_000, date: daysAgo(20), tx_id: null },
  ]
  const budgets = [
    { id: 1, category_id: food, month: month(2), amount: 1_500_000 },
    { id: 2, category_id: food, month: month(1), amount: 1_500_000 },
    { id: 3, category_id: food, month: month(0), amount: 1_500_000 },
    { id: 4, category_id: transport, month: month(0), amount: 500_000 },
    { id: 5, category_id: shopping, month: month(0), amount: 600_000 },
    { id: 6, category_id: bills, month: month(0), amount: 500_000 },
    { id: 7, category_id: fun, month: month(0), amount: 250_000 },
  ]
  const rule = (id: number, name: string, every: Rule['every'], nextDate: string | null, category_id: number, priority: string): Rule => ({
    id, name, kind: 'expense', amount: id === 1 ? 25_000 : 2_500_000, wallet_id: id === 1 ? 3 : 2,
    to_wallet_id: null, category_id, priority, note: '', every, day: every === 'month' ? 1 : 0, next: nextDate, paused: 0, last: null,
  })
  const rules: Rule[] = [
    rule(1, names.coffee, null, null, food, 'need'),
    rule(2, names.rent, 'month', monthDay(-1, 1), bills, 'must'),
  ]
  const debts = [
    { id: 1, kind: 'owe' as const, name: names.friend, amount: 500_000, wallet_id: 1, date: daysAgo(20), deadline: daysAgo(-3) },
    { id: 2, kind: 'lend' as const, name: names.sister, amount: 300_000, wallet_id: 2, date: daysAgo(10), deadline: null },
  ]
  const payments = [
    { id: 1, debt_id: 1, amount: 150_000, wallet_id: 1, date: daysAgo(5) },
    { id: 2, debt_id: 2, amount: 100_000, wallet_id: 2, date: daysAgo(2) },
  ]
  return { wallets, categories, txs, targets, moves, budgets, rules, debts, payments }
}
