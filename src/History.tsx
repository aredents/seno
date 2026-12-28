import { Blank } from './art'
// Catatan: satu panel ringkasan bulan, lalu baris per hari berpemisah garis tipis.
import type { ReactNode } from 'react'
import { L, type Data } from '@seno/core'
import { T } from './i18n'
import { relDay } from './date'
import { useRolling } from './motion'
import { Rp } from './ui'

type Txs = Data['txs']

// Transfer tidak dihitung: uangnya hanya pindah dompet.
export const total = (txs: Txs, kind: Txs[number]['kind']) => txs.reduce((n, t) => n + (t.kind === kind ? t.amount : 0), 0)
export const Signed = ({ n }: { n: number }) => <Rp n={Math.abs(n)} sign={n > 0 ? '+' : n < 0 ? '−' : ''} />

export function History({ txs, row, any }: { any: boolean; txs: Txs; row: (t: Txs[number]) => ReactNode }) {
  const income = useRolling(total(txs, 'income'))
  const expense = useRolling(total(txs, 'expense'))

  return <>
    <section className="hero summary">
      <div className="pair">
        <div><h2>{L.kind.income}</h2><p className="in"><Rp n={income} /></p></div>
        <div><h2>{L.kind.expense}</h2><p><Rp n={expense} /></p></div>
      </div>
      <div className="net"><span>{T.chart.net}</span><b><Signed n={income - expense} /></b></div>
    </section>

    {!txs.length && <Blank art="tx" text={any ? T.home.noTxMonth : T.home.noTx} />}
    <Days txs={txs} row={row} />
  </>
}

// Baris per hari. `limit` membatasi baris yang digambar; selisih harian tetap dihitung dari semuanya.
export function Days({ txs, row, limit = Infinity }: { txs: Txs; row: (t: Txs[number]) => ReactNode; limit?: number }) {
  const days = new Map<string, Txs>()
  for (const t of txs) days.get(t.date)?.push(t) ?? days.set(t.date, [t])
  let room = limit
  return <>{[...days].map(([date, list]) => {
    if (room <= 0) return null
    const shown = list.slice(0, room)
    room -= shown.length
    const net = total(list, 'income') - total(list, 'expense')
    return <section key={date}>
      <div className="head"><h2>{relDay(date)}</h2>{net !== 0 && <small><Signed n={net} /></small>}</div>
      <div className="rows">{shown.map(row)}</div>
    </section>
  })}</>
}
