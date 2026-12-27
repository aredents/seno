// Nama bawaan (kategori dan dompet) ikut bahasa. Nama buatan sendiri tidak pernah disentuh.
import { L, MESSAGES } from './i18n'
import type { Category, Data, Statement, Wallet } from './types'

export type Group = 'expense' | 'income' | 'wallets'
const lower = (s: string) => s.toLowerCase()
export const slotOf = (group: Group, name: string) => {
  for (const m of Object.values(MESSAGES)) {
    const i = m.defaults[group].findIndex(x => lower(x) === lower(name))
    if (i >= 0) return i
  }
  return -1
}

// Cari berdasarkan nama persis dulu, lalu nama bawaan yang sama dalam bahasa lain.
export function findNamed<T extends { name: string }>(list: T[], group: Group, name: string): T[] {
  const exact = list.filter(x => lower(x.name) === lower(name))
  const slot = slotOf(group, name)
  return exact.length || slot < 0 ? exact : list.filter(x => slotOf(group, x.name) === slot)
}

// Dilewati kalau nama barunya sudah dipakai, supaya tidak muncul dua nama kembar.
export function localizeStatements({ categories, wallets }: { categories: Category[]; wallets: Pick<Wallet, 'id' | 'name'>[] }): Statement[] {
  const rename = (table: 'categories' | 'wallets', group: Group, list: Pick<Data['wallets'][number], 'id' | 'name'>[]) => {
    const taken = new Set(list.map(x => lower(x.name)))
    return list.flatMap(x => {
      const next = L.defaults[group][slotOf(group, x.name)]
      if (!next || next === x.name || (lower(next) !== lower(x.name) && taken.has(lower(next)))) return []
      taken.add(lower(next))
      return [{ statement: `UPDATE ${table} SET name=? WHERE id=?`, values: [next, x.id] as unknown[] }]
    })
  }
  return [
    ...rename('categories', 'expense', categories.filter(c => c.kind === 'expense')),
    ...rename('categories', 'income', categories.filter(c => c.kind === 'income')),
    ...rename('wallets', 'wallets', wallets),
  ]
}
