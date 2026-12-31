// Biaya admin transfer = pengeluaran dari dompet asal yang menempel pada transfernya (fee_of).
// Transfer dihapus, biayanya ikut terhapus (ON DELETE CASCADE).
import { L, MESSAGES } from './i18n'
import { insert } from './sql'
import type { Statement, Tx } from './types'

const SLOT = 7
const names = () => Object.values(MESSAGES).map(m => m.defaults.expense[SLOT]!)
const find = `SELECT id FROM categories WHERE kind='expense' AND name IN (?,?,?) ORDER BY id LIMIT 1`

// Menyimpan transfer beserta biayanya dalam satu transaksi. fee 0 = tanpa biaya.
// category = kategori biaya lama, supaya pilihan yang sudah ada tidak berubah.
export function transferStatements({ id, fee_of, ...tx }: Tx & { fee_of?: number | null }, fee: number, category: number | null = null): Statement[] {
  const all = names()
  const make: Statement[] = fee && category === null ? [{ statement: `INSERT INTO categories(name,kind) SELECT ?,'expense' WHERE NOT EXISTS(${find})`, values: [L.defaults.expense[SLOT], ...all] }] : []
  const row = Object.values(tx)
  const parent: Statement[] = id ? [
    { statement: `UPDATE transactions SET ${Object.keys(tx).map(k => k + '=?')} WHERE id=?`, values: [...row, id] },
    { statement: 'DELETE FROM transactions WHERE fee_of=?', values: [id] },
  ] : [insert('transactions', tx)]
  const charge: Statement[] = fee && tx.kind === 'transfer' ? [{
    statement: `INSERT INTO transactions(kind,amount,wallet_id,category_id,date,fee_of) VALUES('expense',?,?,COALESCE(?,(${find})),?,${id ? '?' : 'last_insert_rowid()'})`,
    values: [fee, tx.wallet_id, category, ...all, tx.date, ...(id ? [id] : [])],
  }] : []
  return [...make, ...parent, ...charge]
}
