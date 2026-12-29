// Cari dan saring Catatan. Semua syarat harus cocok.
import { debtEntries } from './finance'
import { L } from './i18n'
import type { Category, Data, Kind } from './types'

// kind 'debt' = hanya utang piutang. month '' = semua waktu. category 0 = tanpa kategori. priority 'none' = tanpa label.
export type Find = { text: string; month: string; kind: Kind | 'debt' | null; wallet: number | null; category: number | null; priority: string | null }
export const NO_FIND: Find = { text: '', month: '', kind: null, wallet: null, category: null, priority: null }

// NFKC: angka dan huruf lebar penuh dari keyboard Jepang disamakan dengan yang biasa.
const fold = (s: string) => s.normalize('NFKC').toLowerCase()
const AMOUNT = /^(rp\.?)?\d[\d.,]*$/
const split = (s: string) => fold(s).split(/\s+/).filter(w => w && w !== 'rp')
const matches = (words: string[], parts: (string | undefined)[], amount: number) => {
  const text = fold(parts.filter(Boolean).join(' '))
  return words.every(w => text.includes(w) || (AMOUNT.test(w) && String(amount).startsWith(w.replace(/\D/g, ''))))
}

// Tiap kata harus ada di catatan, kategori, dompet, atau label. Kata berupa angka juga
// cocok dengan awal nominal: "25" atau "25.000" menemukan Rp25.000.
export function search(data: Pick<Data, 'txs' | 'wallets' | 'categories'>, find: Find) {
  const words = split(find.text)
  const wallets = new Map(data.wallets.map(w => [w.id, w.name]))
  const categories = new Map(data.categories.map(c => [c.id, c.name]))
  return data.txs.filter(t => {
    if (find.month && !t.date.startsWith(find.month)) return false
    if (find.kind && t.kind !== find.kind) return false
    if (find.wallet !== null && t.wallet_id !== find.wallet && t.to_wallet_id !== find.wallet) return false
    if (find.category !== null && (t.kind === 'transfer' || (t.category_id ?? 0) !== find.category)) return false
    if (find.priority !== null && (t.kind !== 'expense' || (t.priority ?? 'none') !== find.priority)) return false
    if (!words.length) return true
    return matches(words, [
      t.note,
      t.kind === 'transfer' ? L.kind.transfer : categories.get(t.category_id ?? 0) ?? L.noCategory,
      wallets.get(t.wallet_id),
      wallets.get(t.to_wallet_id ?? 0),
      L.priority[t.priority as keyof typeof L.priority],
    ], t.amount)
  })
}

// Utang piutang tidak punya kategori atau prioritas, jadi kedua saringan itu menyingkirkannya.
export function searchDebts(data: Pick<Data, 'debts' | 'payments' | 'wallets'>, find: Find) {
  if ((find.kind && find.kind !== 'debt') || find.category !== null || find.priority !== null) return []
  const words = split(find.text)
  const wallets = new Map(data.wallets.map(w => [w.id, w.name]))
  return debtEntries(data).filter(e => {
    if (find.month && !e.date.startsWith(find.month)) return false
    if (find.wallet !== null && e.wallet_id !== find.wallet) return false
    // Jenisnya ikut dicari, supaya kata "utang" menemukan juga pembayarannya.
    const type = e.kind === 'borrow' || e.kind === 'pay' ? L.excel.owe : L.excel.lend
    return matches(words, [L.debtEntry[e.kind](e.name), type, wallets.get(e.wallet_id ?? 0)], e.amount)
  })
}

// Ganti satu saringan, lalu lepas saringan lain yang jadi mustahil cocok.
export function narrow(find: Find, patch: Partial<Find>, categories: Category[]): Find {
  const next = { ...find, ...patch }
  const kindOf = (id: number | null) => categories.find(c => c.id === id)?.kind
  // Prioritas hanya ada di pengeluaran.
  if (patch.priority && kindOf(next.category) === 'income') next.category = null
  if (patch.category && kindOf(patch.category) === 'income') next.priority = null
  if (patch.kind === 'transfer' || patch.kind === 'debt') next.category = next.priority = null
  if (patch.kind === 'income') next.priority = null
  if (patch.kind && kindOf(next.category) && kindOf(next.category) !== patch.kind) next.category = null
  return next
}
