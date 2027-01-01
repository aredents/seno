// Halaman Pengingat di Pengaturan.
import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { budgetAlert, clock, dueDays, type Data, type ReminderPrefs } from '@seno/core'
import { Sheet } from './motion'
import { T } from './i18n'
import { loadPrefs, Notify, storePrefs, syncReminders } from './notify'
import { Row, today } from './ui'

type Slot = keyof ReminderPrefs
const SLOTS: Slot[] = ['evening', 'morning', 'due']
const two = (n: number) => String(n).padStart(2, '0')

// Pemilih jam sendiri: input jam bawaan ikut bahasa HP.
function TimeSheet({ title, value, onPick, close }: { title: string; value: number; onPick: (at: number) => void; close: () => void }) {
  const [hour, setHour] = useState(Math.floor(value / 60))
  const [minute, setMinute] = useState(value % 60)
  const grid = (label: string, list: number[], on: number, pick: (n: number) => void) => <>
    <small>{label}</small>
    <div className="clock" role="group" aria-label={label}>{list.map(n => <button type="button" key={n} aria-pressed={n === on} onClick={() => pick(n)}>{two(n)}</button>)}</div>
  </>
  return <div className="sheet">
    <header>
      <button type="button" className="quiet" onClick={close}>{T.common.cancel}</button>
      <h2>{title}</h2>
      <span />
    </header>
    <p className="clockface">{clock(hour * 60 + minute)}</p>
    {grid(T.reminder.hour, Array.from({ length: 24 }, (_, i) => i), hour, setHour)}
    {grid(T.reminder.minute, Array.from({ length: 12 }, (_, i) => i * 5), minute, setMinute)}
    <button type="button" className="primary save" onClick={() => { onPick(hour * 60 + minute); close() }}>{T.common.save}</button>
  </div>
}

export function Reminders({ data }: { data: Data }) {
  const [prefs, setPrefs] = useState(loadPrefs)
  const [status, setStatus] = useState({ allowed: true, xiaomi: false })
  const [picking, setPicking] = useState<Slot>()
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  const native = Capacitor.isNativePlatform()
  const fail = (e: any) => setMessage({ text: String(e?.message ?? e), error: true })

  // Diperiksa lagi saat kembali dari pengaturan HP.
  useEffect(() => {
    if (!native) return
    const check = () => { if (!document.hidden) Notify.status().then(setStatus, fail) }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  const update = (slot: Slot, part: Partial<ReminderPrefs[Slot]>) => {
    const next = { ...prefs, [slot]: { ...prefs[slot], ...part } }
    storePrefs(next)
    setPrefs(next)
    setMessage(undefined)
    syncReminders(data, next).catch(fail)
  }
  const toggle = async (slot: Slot) => {
    const on = !prefs[slot].on
    update(slot, { on })
    if (on && native) await Notify.request().then(setStatus, fail)
  }
  const test = () => Notify.test().then(() => setMessage({ text: T.reminder.testSent }), fail)

  const active = SLOTS.some(s => prefs[s].on)
  const quiet = prefs.morning.on && !budgetAlert(data, today().slice(0, 7))

  return <>
    <div className="list">
      {SLOTS.map(slot => <div key={slot} className="remind">
        <button type="button" className="row" onClick={() => setPicking(slot)} aria-label={T.reminder.changeTime(T.reminder.slots[slot])}>
          <span><b>{T.reminder.slots[slot]}</b><small>{clock(prefs[slot].at)}{slot === 'morning' && T.common.separator + T.reminder.whenOver}{slot === 'due' && T.common.separator + T.reminder.whenDue}</small></span>
        </button>
        <button type="button" role="switch" className="switch" aria-checked={prefs[slot].on} aria-label={T.reminder.slots[slot]} onClick={() => toggle(slot)}><i /></button>
      </div>)}
      {active && !status.allowed && <Row title={T.reminder.blocked} sub={T.reminder.allow} onClick={() => Notify.open({ target: 'notifications' }).catch(fail)} />}
      {active && status.allowed && native && <Row title={T.reminder.test} onClick={test} />}
    </div>
    {quiet && <p className="status">{T.reminder.quiet}</p>}
    {prefs.due.on && !dueDays(data, today()).length && <p className="status">{T.reminder.dueQuiet}</p>}
    {active && status.xiaomi && <>
      <p className="status">{T.reminder.xiaomi}</p>
      <div className="list gap">
        <Row title={T.reminder.autostart} onClick={() => Notify.open({ target: 'autostart' }).catch(fail)} />
        <Row title={T.reminder.battery} sub={T.reminder.batterySub} onClick={() => Notify.open({ target: 'app' }).catch(fail)} />
      </div>
    </>}
    {message && <p className={message.error ? 'error' : 'status'} role="status">{message.text}</p>}
    {picking && createPortal(<Sheet onClosed={() => setPicking(undefined)}>{close =>
      <TimeSheet title={T.reminder.slots[picking]} value={prefs[picking].at} onPick={at => update(picking, { at })} close={close} />}</Sheet>, document.body)}
  </>
}
