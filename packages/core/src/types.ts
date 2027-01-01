export type Kind = 'expense' | 'income' | 'transfer'
export type Wallet = { id: number; name: string; type: 'cash' | 'bank' | 'ewallet'; initial_balance: number; balance: number; saved: number }
export type Target = { id: number; name: string; amount: number; deadline: string | null }
// amount positif = setor, negatif = tarik
export type Move = { id: number; target_id: number; wallet_id: number; amount: number; date: string; tx_id?: number | null }
export type Budget = { id: number; category_id: number; month: string; amount: number }
export type Table = 'wallets' | 'categories' | 'transactions' | 'targets' | 'moves' | 'rules' | 'debts' | 'payments'
export type Rule = Omit<Tx, 'id' | 'date'> & { id: number; name: string; every: 'day' | 'week' | 'month' | null; day: number; next: string | null; paused: number; last?: string | null }
export type Debt = { id: number; kind: 'owe' | 'lend'; name: string; amount: number; wallet_id: number | null; date: string; deadline: string | null }
export type Payment = { id: number; debt_id: number; amount: number; wallet_id: number | null; date: string }
export type Category = { id: number; name: string; kind: 'income' | 'expense'; icon?: string | null }
export type Tx = { id?: number; kind: Kind; amount: number; wallet_id: number; to_wallet_id: number | null; category_id: number | null; priority: string | null; note: string; date: string }

// fee_of = id transfer yang dikenai biaya ini.
export type Saved = Required<Tx> & { fee_of?: number | null }

export type Data = { wallets: Wallet[]; categories: Category[]; txs: Saved[]; targets: Target[]; moves: Move[]; budgets: Budget[]; rules: Rule[]; debts: Debt[]; payments: Payment[] }

export type Statement = { statement: string; values: unknown[] }
