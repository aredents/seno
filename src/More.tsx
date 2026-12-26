// Tab Lainnya: satu baris ringkasan per fitur, masing-masing membuka sub-halaman.
import type { ReactNode } from 'react'
import { budgetRows, budgetTone, paidOf, savedIn, type Data } from '@seno/core'
import { Svg } from './icons'
import { Rp, today } from './ui'

export const PAGES = { budget: 'Budget', target: 'Target', shortcut: 'Shortcut', auto: 'Otomatis', debt: 'Utang & Piutang' } as const
export type Page = keyof typeof PAGES

export const Door = ({ title, info, tone, onClick }: { title: string; info: ReactNode; tone?: string; onClick: () => void }) =>
  <button type="button" className={tone ? `door ${tone}` : 'door'} onClick={onClick}>
    <span><b>{title}</b><small>{info}</small></span>
    <span className="end"><Svg d="M9 6l6 6-6 6" /></span>
  </button>

export function More({ data, open }: { data: Data; open: (page: Page) => void }) {
  const budgets = budgetRows(data, today().slice(0, 7)).filter(r => r.limit)
  const limit = budgets.reduce((n, r) => n + r.limit, 0)
  const spent = budgets.reduce((n, r) => n + r.spent, 0)
  const goal = data.targets.reduce((n, t) => n + t.amount, 0)
  const held = data.targets.reduce((n, t) => n + savedIn(data.moves, t.id), 0)

  const shortcuts = data.rules.filter(r => !r.every).length
  const autos = data.rules.filter(r => r.every && !r.paused).length

  const rest = (kind: 'owe' | 'lend') => data.debts.reduce((n, d) => n + (d.kind === kind ? d.amount - paidOf(data.payments, d.id) : 0), 0)
  const owe = rest('owe'), lend = rest('lend')

  return <div className="more">
    <Door title={PAGES.budget} tone={limit ? budgetTone(spent, limit) : undefined} onClick={() => open('budget')}
      info={!limit ? 'Belum ada' : <>{spent > limit ? 'Lewat' : 'Sisa'} <Rp n={Math.abs(limit - spent)} /> bulan ini</>} />
    <Door title={PAGES.target} onClick={() => open('target')}
      info={!goal ? 'Belum ada' : <>Terkumpul <Rp n={held} /> dari <Rp n={goal} /></>} />
    <Door title={PAGES.shortcut} onClick={() => open('shortcut')} info={shortcuts ? `${shortcuts} tombol` : 'Belum ada'} />
    <Door title={PAGES.auto} onClick={() => open('auto')} info={autos ? `${autos} jadwal aktif` : 'Belum ada'} />
    <Door title={PAGES.debt} onClick={() => open('debt')}
      info={owe || lend ? <>Utang <Rp n={owe} />, piutang <Rp n={lend} /></> : data.debts.length ? 'Semua lunas' : 'Belum ada'} />
  </div>
}
