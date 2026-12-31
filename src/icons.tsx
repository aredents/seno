// Ikon garis 24px, monokrom: warnanya mengikuti teks di sekitarnya.
import { slotOf } from '@seno/core'
export const ICONS: Record<string, string> = {
  food: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2 1-3 4-3 7v3h3',
  coffee: 'M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1a2.5 2.5 0 0 1 0 5h-1M9 2v3M13 2v3',
  car: 'M5 17h14v-5l-2-5H7l-2 5zM5 12h14M7 17v2M17 17v2',
  bag: 'M5 8h14l-1 13H6zM9 10V6a3 3 0 0 1 6 0v4',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  health: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z',
  play: 'M4 5h16v14H4zM10 9l5 3-5 3z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  phone: 'M7 3h10v18H7zM11 18h2',
  book: 'M4 5c3-1 6 0 8 2 2-2 5-3 8-2v13c-3-1-6 0-8 2-2-2-5-3-8-2zM12 7v13',
  gift: 'M4 9h16v4H4zM6 13v8h12v-8M12 9v12M12 9C9 9 7 3 12 9c5-6 3 0 0 0',
  work: 'M4 8h16v12H4zM9 8V4h6v4M4 13h16',
  money: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  star: 'M12 3l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z',
  tag: 'M3 12V4h8l10 10-7 7zM7.5 8.5h.01',
  swap: 'M4 8h15l-4-4M20 16H5l4 4',
}
// Ikon untuk nama bawaan yang belum punya ikon sendiri, urut seperti `defaults` di engine.
const BY_SLOT = { expense: ['food', 'car', 'bag', 'bill', 'health', 'play', 'tag', 'bill'], income: ['work', 'gift'] }

const byName = (name: string) => BY_SLOT.expense[slotOf('expense', name)] ?? BY_SLOT.income[slotOf('income', name)]
export const iconOf = (c?: { name?: string; icon?: string | null }) =>
  c?.icon && Object.hasOwn(ICONS, c.icon) ? c.icon : byName(c?.name ?? '') ?? 'tag'

export const Svg = ({ d }: { d: string }) =>
  <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>

export const Icon = ({ id }: { id: string }) => <Svg d={ICONS[id]!} />
