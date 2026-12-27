import type { Messages } from './en'

const SHORT_DAYS = ['日', '月', '火', '水', '木', '金', '土']
const MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}月`)

export const ja: Messages = {
  kind: { expense: '支出', income: '収入', transfer: '振替' },
  priority: { must: '必須', need: '必要', want: '欲しい' },
  walletType: { cash: '現金', bank: '銀行', ewallet: '電子マネー' },
  noLabel: 'ラベルなし',
  noCategory: '未分類',
  defaults: {
    expense: ['食費', '交通費', '買い物', '固定費', '健康', '娯楽', 'その他'],
    income: ['給料', 'ボーナス', 'その他'],
    wallets: ['現金', '銀行', '電子マネー'],
  },
  date: {
    weekdays: SHORT_DAYS.map(d => d + '曜日'),
    shortDays: SHORT_DAYS,
    months: MONTHS,
    shortMonths: MONTHS,
    day: (weekday, d, month, year) => `${year ? year + '年' : ''}${month + 1}月${d}日(${SHORT_DAYS[weekday]})`,
    dayMonth: (d, month) => `${month + 1}月${d}日`,
    monthYear: (month, year) => `${year}年${month + 1}月`,
    shortMonth: (month, year) => `${year ? year + '年' : ''}${month + 1}月`,
  },
  excel: {
    sheets: { summary: 'まとめ', tx: '取引', wallets: '財布', targets: '貯金目標', budgets: '予算', rules: '定期', debts: '貸し借り', options: '選択肢' },
    txHeaders: ['日付', '種類', '金額', '財布', '振替先', 'カテゴリ', '優先度', 'メモ'],
    optionHeaders: ['種類', '財布', '支出カテゴリ', '収入カテゴリ', '優先度'],
    period: '期間', all: '全期間', net: '収支', balanceNow: '現在の総残高',
    byCategory: 'カテゴリ別の支出', byPriority: '優先度別の支出', total: '合計',
    walletHeaders: ['名前', '種類', '開始残高', '現在の残高', '目標に確保', '利用可能'],
    targetHeaders: ['名前', '目標額', '貯金額', '期限'],
    budgetHeaders: ['月', 'カテゴリ', '上限', '使用額', '残り'],
    ruleHeaders: ['名前', '種類', '金額', '財布', '繰り返し', '次回'],
    every: { day: '毎日', week: '毎週', month: '毎月' }, shortcut: 'ショートカット',
    debtHeaders: ['名前', '種類', '金額', '返済済み', '残り', '財布', '日付', '期限'],
    owe: '借金', lend: '貸付',
  },
  import: {
    notTemplate: 'Senoのテンプレートではありません',
    row: (n, message) => `${n}行目: ${message}`,
    badDate: '日付が正しくありません',
    badKind: kinds => `種類は「${kinds[0]}」「${kinds[1]}」「${kinds[2]}」のいずれかです`,
    badAmount: '金額は1以上の整数にしてください',
    manyWallets: name => `「${name}」という財布が複数あります`,
    noWallet: name => `財布「${name}」がありません`,
    sameWallet: '振替先は別の財布にしてください',
    toOnlyTransfer: '「振替先」は振替のときだけ使います',
    badPriority: names => `優先度は「${names[0]}」「${names[1]}」「${names[2]}」のいずれかです`,
    longNote: 'メモが120文字を超えています',
    longCategory: 'カテゴリ名が40文字を超えています',
  },
  backup: { notJson: 'JSONファイルではありません', notSeno: 'Senoのバックアップではありません', version: '対応していないバージョンのバックアップです', broken: 'バックアップが壊れています' },
  reminder: {
    channel: 'リマインダー',
    testTitle: 'テスト通知', testBody: 'Senoの通知は正常に届きます。',
    eveningTitle: '今日の記録はしましたか？', eveningBody: '忘れないうちに今日の支出を記録しましょう。',
    over: '予算を超えました', full: '予算を使い切りました',
    reached: percent => `予算の${percent}%に達しました`,
    list: (items, rest) => items.join('、') + (rest > 0 ? `、ほか${rest}件` : ''),
  },
}
