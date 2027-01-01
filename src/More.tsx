// Tab Lainnya: satu baris ringkasan per fitur, masing-masing membuka sub-halaman.
import type { ReactNode } from 'react'
import { budgetRows, budgetTone, delayedRules, recapMonth, paidOf, savedIn, type Data } from '@seno/core'
import { Svg } from './icons'
import { Rp, today } from './ui'
import { T } from './i18n'
import { monthName } from './date'

export type Page = 'budget' | 'target' | 'shortcut' | 'auto' | 'debt' | 'recap'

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

  const late = delayedRules(data.rules, data.wallets, today()).length

  const rest = (kind: 'owe' | 'lend') => data.debts.reduce((n, d) => n + (d.kind === kind ? d.amount - paidOf(data.payments, d.id) : 0), 0)
  const owe = rest('owe'), lend = rest('lend')

  return <div className="more">
    <Door title={T.more.pages.recap} info={monthName(recapMonth(today()))} onClick={() => open('recap')} />
    <Door title={T.more.pages.budget} tone={limit ? budgetTone(spent, limit) : undefined} onClick={() => open('budget')}
      info={!limit ? T.common.none : (spent > limit ? T.more.budgetOver : T.more.budgetLeft)(<Rp n={Math.abs(limit - spent)} />)} />
    <Door title={T.more.pages.target} onClick={() => open('target')}
      info={!goal ? T.common.none : T.more.saved(<Rp n={held} />, <Rp n={goal} />)} />
    <Door title={T.more.pages.shortcut} onClick={() => open('shortcut')} info={shortcuts ? T.more.buttons(shortcuts) : T.common.none} />
    <Door title={T.more.pages.auto} tone={late ? 'warn' : undefined} onClick={() => open('auto')}
      info={late ? T.more.delayed(late) : autos ? T.more.schedules(autos) : T.common.none} />
    <Door title={T.more.pages.debt} onClick={() => open('debt')}
      info={owe || lend ? T.more.debts(<Rp n={owe} />, <Rp n={lend} />) : data.debts.length ? T.more.allPaid : T.common.none} />
  </div>
}
