import { Blank } from './art'
// Catatan: satu panel ringkasan bulan, lalu baris per hari berpemisah garis tipis.
import { useDeferredValue, type ReactNode } from 'react'
import { L, type Data, type DebtEntry } from '@seno/core'
import { T } from './i18n'
import { relDay } from './date'
import { useRolling } from './motion'
import { Rp } from './ui'

type Txs = Data['txs']
export type Entry = Txs[number] | DebtEntry
export const isDebt = (e: Entry): e is DebtEntry => 'debt_id' in e
// Transaksi dan utang piutang jadi satu daftar. Di tanggal yang sama, transaksi di atas.
export const merge = (txs: Txs, debts: DebtEntry[]): Entry[] => [...txs, ...debts].sort((a, b) => b.date.localeCompare(a.date))

// Transfer tidak dihitung: uangnya hanya pindah dompet.
export const total = (txs: Txs, kind: Txs[number]['kind']) => txs.reduce((n, t) => n + (t.kind === kind ? t.amount : 0), 0)
export const Signed = ({ n }: { n: number }) => <Rp n={Math.abs(n)} sign={n > 0 ? '+' : n < 0 ? '−' : ''} />

// Angka berjalan disimpan di komponen sekecil mungkin: hanya angkanya yang digambar ulang tiap frame, bukan seluruh daftar.
const Rolling = ({ n }: { n: number }) => <Rp n={useRolling(n)} />
const RollingSigned = ({ n }: { n: number }) => <Signed n={useRolling(n)} />

// Baris yang cukup untuk memenuhi layar pertama. Sisanya menyusul setelah itu.
const FIRST = 16
function MonthDays({ entries, row }: { entries: Entry[]; row: (e: Entry) => ReactNode }) {
  const limit = useDeferredValue(Infinity, FIRST)
  return <Days entries={entries} row={row} limit={limit} />
}

export function History({ month, txs, debts, row, any }: { month: string; any: boolean; txs: Txs; debts: DebtEntry[]; row: (e: Entry) => ReactNode }) {
  const income = total(txs, 'income')
  const expense = total(txs, 'expense')

  return <>
    <section className="hero summary">
      <div className="pair">
        <div><h2>{L.kind.income}</h2><p className="in"><Rolling n={income} /></p></div>
        <div><h2>{L.kind.expense}</h2><p><Rolling n={expense} /></p></div>
      </div>
      <div className="net"><span>{T.chart.net}</span><b><RollingSigned n={income - expense} /></b></div>
    </section>

    {!txs.length && !debts.length && <Blank art="tx" text={any ? T.home.noTxMonth : T.home.noTx} />}
    <MonthDays key={month} entries={merge(txs, debts)} row={row} />
  </>
}

// Baris per hari. `limit` membatasi baris yang digambar; selisih harian tetap dihitung dari semuanya.
// Utang piutang tidak masuk selisih harian.
export function Days({ entries, row, limit = Infinity }: { entries: Entry[]; row: (e: Entry) => ReactNode; limit?: number }) {
  const days = new Map<string, Entry[]>()
  for (const e of entries) days.get(e.date)?.push(e) ?? days.set(e.date, [e])
  let room = limit
  // Satu pembungkus: animasi masuk halaman berjalan sekali untuk seluruh daftar, bukan sekali per hari.
  return <div className="daylist">{[...days].map(([date, list]) => {
    if (room <= 0) return null
    const shown = list.slice(0, room)
    room -= shown.length
    const txs = list.filter(e => !isDebt(e)) as Txs
    const net = total(txs, 'income') - total(txs, 'expense')
    return <section key={date}>
      <div className="head"><h2>{relDay(date)}</h2>{net !== 0 && <small><Signed n={net} /></small>}</div>
      <div className="rows">{shown.map(row)}</div>
    </section>
  })}</div>
}
