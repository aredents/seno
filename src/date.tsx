// Tanggal selalu Indonesia, tidak ikut bahasa HP (input date bawaan ikut bahasa sistem).
import { useState } from 'react'
import { Svg } from './icons'
import { today } from './ui'

const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const parse = (d: string) => new Date(d + 'T00:00')

export const day = (d: string, year = false) => {
  const x = parse(d)
  return `${DAYS[x.getDay()]}, ${x.getDate()} ${MONTHS[x.getMonth()]!.slice(0, 3)}${year ? ' ' + x.getFullYear() : ''}`
}

// "Hari ini", "Kemarin", selebihnya tanggal; tahun ditulis hanya kalau bukan tahun ini.
export const relDay = (d: string) => {
  if (d === today()) return 'Hari ini'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (d === y.toLocaleDateString('sv')) return 'Kemarin'
  return day(d, !d.startsWith(today().slice(0, 4)))
}

export const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`

export function MonthNav({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  const x = parse(value + '-01')
  const shift = (n: number) => onChange(new Date(x.getFullYear(), x.getMonth() + n, 1).toLocaleDateString('sv').slice(0, 7))
  return <div className="month">
    <button type="button" aria-label="Bulan sebelumnya" onClick={() => shift(-1)}><Svg d="M15 6l-6 6 6 6" /></button>
    <button type="button" onClick={() => onChange(today().slice(0, 7))}>{monthName(value)}</button>
    <button type="button" aria-label="Bulan berikutnya" onClick={() => shift(1)}><Svg d="M9 6l6 6-6 6" /></button>
  </div>
}

export function Calendar({ value, onPick }: { value: string; onPick: (d: string) => void }) {
  const [month, setMonth] = useState(value.slice(0, 7))
  const x = parse(month + '-01')
  const blank = (x.getDay() + 6) % 7 // minggu mulai Senin
  const count = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()
  return <div className="calendar">
    <MonthNav value={month} onChange={setMonth} />
    <div className="days">
      {[...DAYS.slice(1), DAYS[0]].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: blank }, (_, i) => <span key={'b' + i} />)}
      {Array.from({ length: count }, (_, i) => {
        const d = `${month}-${String(i + 1).padStart(2, '0')}`
        return <button type="button" key={d} aria-pressed={d === value} className={d === today() ? 'now' : undefined} onClick={() => onPick(d)}>{i + 1}</button>
      })}
    </div>
  </div>
}

// Isi sheet pemilih bulan, dibuka dari pil di kop.
export function MonthPicker({ value, onPick }: { value: string; onPick: (m: string) => void }) {
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  return <div className="sheet">
    <div className="year">
      <button type="button" aria-label="Tahun sebelumnya" onClick={() => setYear(year - 1)}><Svg d="M15 6l-6 6 6 6" /></button>
      <b>{year}</b>
      <button type="button" aria-label="Tahun berikutnya" onClick={() => setYear(year + 1)}><Svg d="M9 6l6 6-6 6" /></button>
    </div>
    <div className="months">{MONTHS.map((name, i) => {
      const m = `${year}-${String(i + 1).padStart(2, '0')}`
      return <button type="button" key={m} aria-label={monthName(m)} aria-pressed={m === value} className={m === today().slice(0, 7) ? 'now' : undefined} onClick={() => onPick(m)}>{name.slice(0, 3)}</button>
    })}</div>
  </div>
}

export const shortMonth = (m: string) => MONTHS[Number(m.slice(5)) - 1]!.slice(0, 3) + (m.startsWith(today().slice(0, 4)) ? '' : ' ' + m.slice(0, 4))

export const todayTitle = () => {
  const x = new Date()
  return { weekday: x.toLocaleDateString('id-ID', { weekday: 'long' }), date: `${x.getDate()} ${MONTHS[x.getMonth()]}` }
}
