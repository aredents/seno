// Beranda ringkas: satu kartu, shortcut, dompet, peringatan budget, transaksi terakhir.
import { useContext, useMemo, useState, type ReactNode } from 'react'
import { Blank } from './art'
import { backupDue, budgetRows, budgetTone, delayedRules, dueSoon, L, savedIn, type Data } from '@seno/core'
import { useAutoBackup } from './autoBackup'
import { loadBackup } from './backupState'
import { T } from './i18n'
import { Collapse } from './motion'
import { day } from './date'
import { UpdateCard } from './Update'
import { Svg } from './icons'
import { ruleName } from './Rules'
import { loadHidden, Mask, Meter, Roll, Row, Rp, storeHidden, today } from './ui'

type Wallet = Data['wallets'][number]

const Flow = ({ label, value, tone }: { label: string; value: number; tone?: string }) =>
  <div><span>{label}</span><b className={tone}><Roll n={value} /></b></div>

// Pengeluaran 7 hari terakhir. Ketuk batang untuk melihat nominal hari itu.
function Week({ txs }: { txs: Data['txs'] }) {
  const [pick, setPick] = useState(6)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    const date = d.toLocaleDateString('sv')
    return {
      date, label: L.date.shortDays[d.getDay()]!,
      spent: txs.reduce((n, t) => n + (t.kind === 'expense' && t.date.startsWith(date) ? t.amount : 0), 0),
    }
  })
  const top = Math.max(1, ...days.map(d => d.spent))
  const on = days[pick]!
  const hide = useContext(Mask)

  return <div className="week">
    <p><span>{pick === 6 ? T.home.spentToday : T.home.spentOn(on.label)}</span><span><Roll n={on.spent} /></span></p>
    <div>{days.map((d, i) =>
      <button type="button" key={d.date} aria-pressed={pick === i} aria-label={hide ? d.label : `${d.label}, Rp${d.spent}`} onClick={() => setPick(i)}>
        <span><i style={{ height: d.spent ? `${Math.max(8, d.spent / top * 100)}%` : 2 }} /></span>
        <small>{d.label}</small>
      </button>)}
    </div>
  </div>
}

// Dompet satu baris geser. Ketuk untuk rincian, termasuk dana yang disimpan di Target.
function Wallets({ data, onEdit }: { data: Data; onEdit: (w: Wallet) => void }) {
  const [shown, setShown] = useState(0)
  const [open, setOpen] = useState(false)
  const w = data.wallets.find(x => x.id === shown)
  const tap = (id: number) => { setOpen(!(open && id === shown)); setShown(id) }

  return <>
    <div className="head"><h2>{T.common.wallets}</h2></div>
    <div className="purses">{data.wallets.map(x =>
      <button type="button" key={x.id} aria-expanded={open && shown === x.id} onClick={() => tap(x.id)}>
        <small>{x.name}</small><b><Rp n={x.balance - x.saved} /></b>
      </button>)}
    </div>
    <Collapse open={open && !!w}>{w && <div className="purse">
      <dl>
        <dt>{T.home.available}</dt><dd><Rp n={w.balance - w.saved} /></dd>
        {data.targets.map(t => [t, savedIn(data.moves, t.id, w.id)] as const).filter(([, n]) => n).map(([t, n]) =>
          [<dt key={'t' + t.id}>{t.name}</dt>, <dd key={'d' + t.id}><Rp n={n} /></dd>])}
        <dt>{T.home.walletTotal}</dt><dd><Rp n={w.balance} /></dd>
      </dl>
      <button type="button" onClick={() => onEdit(w)}>{T.common.edit}</button>
    </div>}</Collapse>
  </>
}

type Props = { data: Data; recent: ReactNode; shortcuts: ReactNode; openHistory: () => void; openBudget: () => void; openAuto: () => void; openData: () => void; editDebt: (id: number) => void; editWallet: (w: Wallet) => void }

export function Home({ data, recent, shortcuts, openHistory, openBudget, openAuto, openData, editDebt, editWallet }: Props) {
  const { wallets, txs } = data
  const [hidden, setHidden] = useState(loadHidden)
  const month = today().slice(0, 7)
  const sum = (kind: 'income' | 'expense') => txs.reduce((n, t) => n + (t.kind === kind && t.date.startsWith(month) ? t.amount : 0), 0)
  const total = wallets.reduce((n, w) => n + w.balance - w.saved, 0)
  // Hanya kategori yang sudah 80% ke atas, yang terparah ditampilkan.
  const hot = budgetRows(data, month).filter(r => r.limit && budgetTone(r.spent, r.limit))
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
  const worst = hot[0]
  const late = delayedRules(data.rules, wallets, today())
  const first = late[0]
  const now = today()
  const due = dueSoon(data, now)
  const tomorrow = new Date(Date.parse(now) + 86_400_000).toISOString().slice(0, 10)
  const when = (date: string) => date < now ? T.home.overdue : date === now ? T.home.dueToday : date === tomorrow ? T.home.dueTomorrow : day(date, true)
  const auto = useAutoBackup()
  // Dihitung hanya saat data berubah, atau setelah backup otomatis menulis.
  const backup = useMemo(() => backupDue(data, loadBackup(), today()), [data, auto.at])

  return <>
    <UpdateCard />
    <Mask.Provider value={hidden}><section className="hero">
      <button type="button" className="eye" aria-pressed={hidden} aria-label={hidden ? T.chart.showBalance : T.chart.hideBalance}
        onClick={() => { storeHidden(!hidden); setHidden(!hidden) }}>
        <Svg d={'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6' + (hidden ? 'M4 4l16 16' : '')} />
      </button>
      <h2>{T.home.available}</h2>
      <p className="amount"><Roll n={total} /></p>
      <div className="flows">
        <Flow label={T.home.incomeMonth} value={sum('income')} tone="in" />
        <Flow label={T.home.expenseMonth} value={sum('expense')} />
      </div>
      <Week txs={txs} />
    </section></Mask.Provider>
    {shortcuts}
    <Mask.Provider value={hidden}><Wallets data={data} onEdit={editWallet} /></Mask.Provider>

    {first && <div className="rows alert late">
      <Row title={T.home.delayed(ruleName(first.rule, data))} value={<Rp n={first.rule.amount} />} onClick={openAuto}
        sub={<>{T.home.short(first.wallet.name, <Rp n={first.short} />)}{T.common.separator}{T.home.since(day(first.rule.next!))}{late.length > 1 && T.common.separator + T.home.moreDelayed(late.length - 1)}</>} />
    </div>}

    {worst && <div className="rows alert">
      <Meter title={T.home.budgetOf(worst.category.name)} held={worst.spent} of={worst.limit} tone={budgetTone(worst.spent, worst.limit)}
        note={hot.length > 1 ? T.home.moreCategories(hot.length - 1) : undefined} onClick={openBudget}
        aside={(worst.spent > worst.limit ? T.budget.overBy : T.budget.leftOf)(<Rp n={Math.abs(worst.limit - worst.spent)} />)} />
    </div>}

    {due.length > 0 && <Mask.Provider value={hidden}>
      <div className="head"><h2>{T.home.dueWeek}</h2></div>
      <div className="rows">{due.map(d => <Row key={d.id} title={d.name} sub={T.debt.kinds[d.kind] + T.common.separator + when(d.deadline)}
        value={<Rp n={d.rest} />} onClick={() => editDebt(d.id)} />)}</div>
    </Mask.Provider>}

    {/* Backup otomatis yang gagal lebih penting daripada pengingat biasa; cukup satu baris. */}
    {auto.failed ? <div className="rows alert">
      <Row title={T.home.autoFailed} sub={T.home.autoFix} onClick={openData} />
    </div> : backup && <div className="rows alert">
      <Row title={backup.days === null ? T.home.neverBackedUp : T.home.backupOld(backup.days)} sub={T.home.backupNow} onClick={openData} />
    </div>}

    <div className="head"><h2>{T.home.recent}</h2>{txs.length > 0 && <button type="button" onClick={openHistory}>{T.common.all}</button>}</div>
    {txs.length ? <div className="rows">{recent}</div> : <Blank art="tx" text={T.home.noTx} />}
  </>
}
