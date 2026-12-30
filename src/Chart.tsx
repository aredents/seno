import { Blank } from './art'
// Grafik: panel total saldo dengan garis miring, lalu arus kas dan prioritas sebagai baris bergaris tipis.
import { useState } from 'react'
import { balanceTrend, cashFlow, iso, L, prioritySplit, type Data } from '@seno/core'
import { T } from './i18n'
import { day, monthName, relDay } from './date'
import { Plot } from './plot'
import { fmt, Roll, Rp, Seg, today } from './ui'

const sign = (n: number) => n > 0 ? '+' : n < 0 ? '−' : ''

function Balance({ data, month }: { data: Data; month: string }) {
  const [range, setRange] = useState<'1' | '3' | '12'>('1')
  const [at, setAt] = useState<number>() // titik yang sedang disentuh
  // Berakhir di akhir bulan yang dipilih, paling jauh hari ini.
  const monthEnd = iso(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0))
  const past = monthEnd < today(), end = past ? monthEnd : today()
  const upTo = <T extends { date: string }>(list: T[]) => past ? list.filter(x => x.date <= end) : list
  const all = balanceTrend({ wallets: data.wallets, txs: upTo(data.txs), debts: upTo(data.debts), payments: upTo(data.payments) }, Number(range), end)
  const saved = data.wallets.reduce((n, w) => n + w.saved, 0)
  // Hanya hari saat saldo berubah yang jadi titik, jaraknya sama rata: tidak ada bagian datar.
  const points = all.filter((p, i) => !i || p.total !== all[i - 1]!.total)
  if (points.length === 1 && all.length > 1) points.push(all.at(-1)!)
  const first = points[0], last = points.at(-1)
  const index = Math.min(at ?? points.length - 1, points.length - 1)
  const shown = points[index]
  const diff = shown && first ? shown.total - first.total : 0

  return <section className="hero balance">
    <h2>{T.chart.totalBalance}</h2>
    {!shown || !first || !last ? <Blank art="chart" text={data.txs.length ? T.home.noTxMonth : T.home.noTx} /> : <>
      <p className="amount"><Roll n={shown.total} /></p>
      <small>{at === undefined
        ? T.chart.since(<Rp n={Math.abs(diff)} sign={sign(diff)} />, day(first.date, true))
        : day(shown.date, true)}</small>
      {!past && saved > 0 && <small>{T.chart.withGoals(<Rp n={saved} />)}</small>}
      <Plot key={range + month} values={points.map(p => p.total)} height={148} at={at} onScrub={setAt}
        label={T.chart.trend(day(first.date, true), day(last.date, true))} />
      <div className="ends"><small>{relDay(first.date)}</small><small>{relDay(last.date)}</small></div>
    </>}
    <Seg options={T.chart.range} value={range} onChange={r => { setRange(r); setAt(undefined) }} />
  </section>
}

const Key = ({ tone, name, value, share, className, signed }: { tone?: string; name: string; value: number; share?: number; className?: string; signed?: boolean }) =>
  <div className="item">
    <span>{tone && <i className={`key ${tone}`} />}{name}{share !== undefined && <small>{share}%</small>}</span>
    <b className={className}><Roll n={Math.abs(value)} sign={signed ? sign(value) : ''} /></b>
  </div>

function Months({ txs, month }: { txs: Data['txs']; month: string }) {
  const rows = cashFlow(txs, month)
  // Ganti bulan tidak memasang ulang bagian ini, supaya nominalnya sempat bergulir.
  const [pick, setPick] = useState({ of: month, at: month })
  const picked = pick.of === month ? pick.at : month
  const row = rows.find(r => r.month === picked)!
  const max = Math.max(1, ...rows.flatMap(r => [r.income, r.expense]))
  const height = (v: number) => v ? Math.max(2, v / max * 100) : 0
  const split = prioritySplit(txs, picked)
  const total = split.reduce((n, s) => n + s.amount, 0)
  const parts = split.filter(s => s.amount)

  return <>
    <div className="head"><h2>{T.chart.cashFlow}</h2><small>{monthName(picked)}</small></div>
    {rows.every(r => !r.income && !r.expense) ? <Blank art="chart" text={txs.length ? T.chart.noFlow : T.home.noTx} /> : <>
    <div className="flow" key={month}>{rows.map((r, i) =>
      <button type="button" key={r.month} aria-pressed={r.month === picked} onClick={() => setPick({ of: month, at: r.month })}
        aria-label={T.chart.monthSummary(monthName(r.month), fmt.format(r.income), fmt.format(r.expense))}>
        <svg viewBox="0 0 18 100" preserveAspectRatio="none" aria-hidden="true">
          {[r.income, r.expense].map((v, j) => <rect key={j} className={j ? 'out' : 'inc'} x={j * 10} width="8" rx="2"
            y={100 - height(v)} height={height(v)} style={{ animationDelay: `${i * 30}ms` }} />)}
        </svg>
        <small>{L.date.shortMonths[Number(r.month.slice(5)) - 1]}</small>
      </button>)}
    </div>
    <div className="rows">
      <Key tone="inc" name={L.kind.income} value={row.income} className="in" />
      <Key tone="out" name={L.kind.expense} value={row.expense} />
      <Key name={T.chart.net} value={row.income - row.expense} signed />
    </div>
    </>}

    <div className="head"><h2>{T.common.priority}</h2><small>{monthName(picked)}</small></div>
    {!total ? <Blank art="budget" text={T.chart.noExpense} /> : <>
      <div key={picked} className="split wipe" aria-hidden="true">
        {parts.map(s => <i key={s.key} className={s.key} style={{ flexGrow: s.amount }} />)}
      </div>
      <div className="rows">{split.map(s => <Key key={s.key} tone={s.key} name={s.name} value={s.amount} share={Math.round(s.amount / total * 100)} />)}</div>
    </>}
  </>
}

export function ChartView({ data, month }: { data: Data; month: string }) {
  return <>
    <Balance data={data} month={month} />
    <Months txs={data.txs} month={month} />
  </>
}
