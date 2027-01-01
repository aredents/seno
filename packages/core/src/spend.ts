import type { Statement, Tx } from './types'

// "Pakai target" = pengeluaran biasa + tarik dari target, ditautkan lewat moves.tx_id.
// Hapus transaksinya, dananya kembali (ON DELETE CASCADE).
export function spendStatements({ id, amount, wallet_id, category_id, priority, note, date }: Tx, target: number): Statement[] {
  const row = [amount, wallet_id, category_id, priority, note, date]
  return id ? [
    { statement: 'UPDATE transactions SET amount=?,wallet_id=?,category_id=?,priority=?,note=?,date=? WHERE id=?', values: [...row, id] },
    { statement: 'UPDATE moves SET wallet_id=?,amount=?,date=? WHERE tx_id=?', values: [wallet_id, -amount, date, id] },
  ] : [
    { statement: "INSERT INTO transactions(kind,amount,wallet_id,category_id,priority,note,date) VALUES('expense',?,?,?,?,?,?)", values: row },
    { statement: 'INSERT INTO moves(target_id,wallet_id,amount,date,tx_id) VALUES(?,?,?,?,last_insert_rowid())', values: [target, wallet_id, -amount, date] },
  ]
}
