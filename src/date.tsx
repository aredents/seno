// Tanggal ikut bahasa aplikasi, bukan bahasa HP (input date bawaan ikut bahasa sistem).
import { useState } from 'react'
import { clock, L } from '@seno/core'
import { T } from './i18n'
import { Svg } from './icons'
import { useBack } from './back'
import { Collapse } from './motion'
import { today } from './ui'

const parse = (d: string) => new Date(d + 'T00:00')

export const day = (d: string, year = false) => {
  const x = parse(d)
  return L.date.day(x.getDay(), x.getDate(), x.getMonth(), year ? x.getFullYear() : undefined)
}

// "Hari ini", "Kemarin", selebihnya tanggal; tahun ditulis hanya kalau bukan tahun ini.
export const stampOf = (at: Date) => `${day(at.toLocaleDateString('sv'), true)} ${clock(at.getHours() * 60 + at.getMinutes())}`
export const relDay = (d: string) => {
  if (d === today()) return T.common.today
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (d === y.toLocaleDateString('sv')) return T.common.yesterday
  return day(d, !d.startsWith(today().slice(0, 4)))
}

export const monthName = (m: string) => L.date.monthYear(Number(m.slice(5)) - 1, Number(m.slice(0, 4)))

export function MonthNav({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  const x = parse(value + '-01')
  const shift = (n: number) => onChange(new Date(x.getFullYear(), x.getMonth() + n, 1).toLocaleDateString('sv').slice(0, 7))
  return <div className="month">
    <button type="button" aria-label={T.date.prevMonth} onClick={() => shift(-1)}><Svg d="M15 6l-6 6 6 6" /></button>
    <button type="button" onClick={() => onChange(today().slice(0, 7))}>{monthName(value)}</button>
    <button type="button" aria-label={T.date.nextMonth} onClick={() => shift(1)}><Svg d="M9 6l6 6-6 6" /></button>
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
      {[...L.date.shortDays.slice(1), L.date.shortDays[0]].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: blank }, (_, i) => <span key={'b' + i} />)}
      {Array.from({ length: count }, (_, i) => {
        const d = `${month}-${String(i + 1).padStart(2, '0')}`
        return <button type="button" key={d} aria-pressed={d === value} className={d === today() ? 'now' : undefined} onClick={() => onPick(d)}>{i + 1}</button>
      })}
    </div>
  </div>
}

// Baris tanggal yang membuka kalender di bawahnya.
export function DateField({ label, value, empty, onPick }: { label: string; value: string | null; empty?: string; onPick: (d: string) => void }) {
  const [open, setOpen] = useState(false)
  useBack(open, () => setOpen(false))
  return <>
    <button type="button" className="pick" aria-expanded={open} onClick={() => setOpen(!open)}><span>{label}</span>{value ? day(value, true) : empty}</button>
    <Collapse open={open}><Calendar value={value ?? today()} onPick={d => { onPick(d); setOpen(false) }} /></Collapse>
  </>
}

// Isi sheet pemilih bulan, dibuka dari pil di kop.
// `all` menambah pilihan semua waktu (value '') di atas daftar bulan.
export function MonthPicker({ value, onPick, all }: { value: string; onPick: (m: string) => void; all?: string }) {
  const [year, setYear] = useState(Number((value || today()).slice(0, 4)))
  return <div className="sheet">
    {all && <button type="button" className="chip alltime" aria-pressed={!value} onClick={() => onPick('')}>{all}</button>}
    <div className="year">
      <button type="button" aria-label={T.date.prevYear} onClick={() => setYear(year - 1)}><Svg d="M15 6l-6 6 6 6" /></button>
      <b>{year}</b>
      <button type="button" aria-label={T.date.nextYear} onClick={() => setYear(year + 1)}><Svg d="M9 6l6 6-6 6" /></button>
    </div>
    <div className="months">{L.date.shortMonths.map((name, i) => {
      const m = `${year}-${String(i + 1).padStart(2, '0')}`
      return <button type="button" key={m} aria-label={monthName(m)} aria-pressed={m === value} className={m === today().slice(0, 7) ? 'now' : undefined} onClick={() => onPick(m)}>{name}</button>
    })}</div>
  </div>
}

export const shortMonth = (m: string) => L.date.shortMonth(Number(m.slice(5)) - 1, m.startsWith(today().slice(0, 4)) ? undefined : Number(m.slice(0, 4)))

export const todayTitle = () => {
  const x = new Date()
  return { weekday: L.date.weekdays[x.getDay()]!, date: L.date.dayMonth(x.getDate(), x.getMonth()) }
}
