import { useEffect, useRef, useState } from 'react'
import { dueStatements } from '@seno/core'
import { flushAutoBackup, queueAutoBackup } from './autoBackup'
import { trackBackup } from './backupState'
import { load, runAll } from './db'
import { T } from './i18n'
import { syncReminders } from './notify'
import { today } from './ui'

// Data aplikasi, muat ulang, toast, dan penanda animasi baris.
export function useStore() {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>()
  const [month, setMonth] = useState(today().slice(0, 7))
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState<string[]>([])
  const [leaving, setLeaving] = useState('')
  const known = useRef<Set<string>>(undefined)
  const current = useRef(today().slice(0, 7))

  const [toast, setToast] = useState<{ text: string; undo?: number }>()
  const timer = useRef(0), queue = useRef(Promise.resolve())
  const notify = (text: string, undo?: number) => { clearTimeout(timer.current); setToast({ text, undo }); timer.current = window.setTimeout(() => setToast(undefined), 5000) }
  // Muat data, lalu catat jadwal yang jatuh tempo.
  const sync = async () => {
    let next = await load()
    const due = dueStatements(next.rules, next.wallets, today())
    if (due.length) {
      await runAll(due)
      const count = next.txs.length
      next = await load()
      const added = next.txs.length - count
      if (added) notify(T.app.autoRecorded(added))
    }
    return next
  }

  // Baris yang baru muncul sejak muat terakhir diberi animasi masuk.
  const refresh = () => queue.current = queue.current.then(sync).then(next => {
    const keys = [...next.wallets.map(w => 'wallets' + w.id), ...next.categories.map(c => 'categories' + c.id), ...next.targets.map(t => 'targets' + t.id), ...new Set(next.budgets.filter(b => b.amount).map(b => 'budgets' + b.category_id)), ...next.txs.map(t => 'transactions' + t.id), ...next.rules.map(r => 'rules' + r.id), ...next.debts.map(d => 'debts' + d.id), ...next.payments.map(p => 'payments' + p.id)]
    const added = known.current ? keys.filter(k => !known.current!.has(k)) : []
    known.current = new Set(keys)
    setFresh(added.length > 8 ? [] : added)
    trackBackup(next)
    setData(next)
    setError('')
    // Bulan sudah berganti: yang sedang melihat "bulan ini" ikut pindah.
    const before = current.current, now = today().slice(0, 7)
    if (now !== before) { current.current = now; setMonth(m => m === before ? now : m) }
    // Pengingat dihitung ulang tiap data berubah. Gagal di sini tidak boleh mengganggu pencatatan.
    syncReminders(next).catch(e => console.warn(e))
    queueAutoBackup(next)
    setTimeout(() => setFresh([]), 400)
  }, e => setError(String(e?.message ?? e)))
  useEffect(() => {
    refresh()
    // Ditinggalkan: backup yang masih menunggu langsung ditulis.
    const resume = () => { if (document.hidden) flushAutoBackup(); else refresh() }
    document.addEventListener('visibilitychange', resume)
    return () => document.removeEventListener('visibilitychange', resume)
  }, [])
  const removed = (key: string) => { setLeaving(key); setTimeout(() => refresh().then(() => setLeaving('')), 450) }
  const state = (key: string) => key === leaving ? 'leave' as const : fresh.includes(key) ? 'enter' as const : undefined

  return { data, error, fresh, leaving, month, setMonth, toast, setToast, notify, refresh, removed, state }
}
