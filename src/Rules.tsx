// Shortcut (every = null) dan Transaksi Otomatis: satu tabel, satu daftar, satu form.
import { useState } from 'react'
import { Blank } from './art'
import { CategoryPick } from './CategoryPick'
import { ask } from './confirm'
import { firstRun, KIND, PRIO, type Data } from '@seno/core'
import { day } from './date'
import { remove, save, type Rule } from './db'
import { Chip, Chips, Field, Money, Row, Rp, Seg, SheetForm, today } from './ui'

const EVERY = { day: 'Harian', week: 'Mingguan', month: 'Bulanan' } as const
const WEEK = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

export const ruleName = (r: Rule, data: Data) => r.name || (r.kind === 'transfer' ? 'Transfer' : data.categories.find(c => c.id === r.category_id)?.name ?? KIND[r.kind])
export const newRule = (auto: boolean, wallet_id: number): Partial<Rule> =>
  ({ name: '', kind: 'expense', amount: 0, wallet_id, to_wallet_id: null, category_id: null, priority: null, note: '', every: auto ? 'month' : null, day: Number(today().slice(8)), paused: 0 })

export function RulesView({ data, auto, onEdit, state }: { data: Data; auto: boolean; onEdit: (r: Partial<Rule>) => void; state: (key: string) => 'enter' | 'leave' | undefined }) {
  const list = data.rules.filter(r => !!r.every === auto)
  const info = (r: Rule) => {
    const wallet = data.wallets.find(w => w.id === r.wallet_id)?.name
    if (!r.every) return `${KIND[r.kind]}, ${wallet}`
    const when = r.every === 'day' ? 'Harian' : r.every === 'week' ? `Tiap ${WEEK[r.day]}` : `Tiap tanggal ${r.day}`
    const status = r.paused ? 'dijeda' : r.next! <= today() ? 'tertunda, saldo kurang' : `berikutnya ${day(r.next!)}`
    return `${when}, ${wallet}, ${status}`
  }
  return <div>
    <div className="head"><h2>{auto ? 'Jadwal' : 'Tampil di Beranda'}</h2><button type="button" disabled={!data.wallets.length} onClick={() => onEdit(newRule(auto, data.wallets[0]!.id))}>Tambah</button></div>
    {!list.length ? <Blank art="tx" text={auto ? 'Belum ada jadwal.' : 'Belum ada shortcut.'} />
      : <div className="rows">{list.map(r => <Row key={r.id} state={state('rules' + r.id)} title={ruleName(r, data)} sub={info(r)}
        value={<Rp n={r.amount} sign={r.kind === 'income' ? '+' : r.kind === 'expense' ? '−' : ''} />} tone={r.kind === 'income' ? 'in' : undefined} onClick={() => onEdit(r)} />)}</div>}
  </div>
}

export function RuleSheet({ rule, data, close, refresh, removed }: { rule: Partial<Rule>; data: Data; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }) {
  const [v, setV] = useState(rule as Rule)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (p: Partial<Rule>) => { setV(o => ({ ...o, ...p })); setError('') }
  const auto = !!v.every, transfer = v.kind === 'transfer'

  const act = async (job: () => Promise<unknown>) => {
    setBusy(true)
    try { await job(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    if (!v.amount) return setError('Isi nominal')
    if (transfer && (!v.to_wallet_id || v.to_wallet_id === v.wallet_id)) return setError('Pilih dompet tujuan')
    if (v.every === 'month' && !v.day) return setError('Isi tanggal')
    // Jadwal dihitung ulang hanya kalau berubah. Yang hari ini sudah tercatat tidak diulang.
    let next = v.next ?? null
    if (v.every && (!rule.id || v.every !== rule.every || v.day !== rule.day)) {
      const from = new Date(today() + 'T00:00Z')
      if (rule.next && rule.next > today()) from.setUTCDate(from.getUTCDate() + 1)
      next = firstRun(v.every, v.day, from.toISOString().slice(0, 10))
    }
    act(async () => {
      await save('rules', { ...v, next, name: v.name.trim(), note: v.note.trim(), to_wallet_id: transfer ? v.to_wallet_id : null,
        category_id: transfer ? null : v.category_id, priority: v.kind === 'expense' ? v.priority : null })
      await refresh()
    })
  }
  const pause = () => act(async () => {
    // Saat dilanjutkan, jadwal yang lewat selama jeda dilewati.
    await save('rules', { id: v.id, paused: v.paused ? 0 : 1, ...(v.paused && v.next! < today() ? { next: firstRun(rule.every!, rule.day!, today()) } : {}) })
    await refresh()
  })
  const del = async () => {
    if (await ask({ title: `Hapus ${ruleName(v, data)}?`, body: 'Transaksi yang sudah tercatat tetap ada.', action: 'Hapus', danger: true }))
      act(async () => { await remove('rules', v.id); removed('rules' + v.id) })
  }
  const wallets = (label: string, value: number | null, pick: (id: number) => void) => <>
    <small>{label}</small>
    <Chips label={label}>{data.wallets.map(w => <Chip key={w.id} on={value === w.id} onClick={() => pick(w.id)}>{w.name}</Chip>)}</Chips>
  </>

  return <SheetForm title={`${v.id ? 'Ubah' : 'Tambah'} ${auto ? 'jadwal' : 'shortcut'}`} close={close} onSubmit={submit} onDelete={v.id ? del : undefined} busy={busy} error={error}>
    <Seg options={auto ? { expense: 'Keluar', income: 'Masuk' } as Record<Rule['kind'], string> : KIND} value={v.kind} onChange={kind => set({ kind, category_id: null })} />
    <Money value={v.amount} onChange={amount => set({ amount })} auto={!v.id} />
    <Field label="Nama"><input value={v.name} maxLength={24} placeholder="Opsional" onChange={e => set({ name: e.target.value })} /></Field>
    {wallets(transfer ? 'Dari' : 'Dompet', v.wallet_id, wallet_id => set({ wallet_id }))}
    {transfer ? wallets('Ke', v.to_wallet_id, to_wallet_id => set({ to_wallet_id })) : <CategoryPick key={v.kind} data={data} kind={v.kind as 'income' | 'expense'} value={v.category_id} onChange={category_id => set({ category_id })} />}
    {v.kind === 'expense' && <Chips label="Prioritas">{(Object.keys(PRIO) as (keyof typeof PRIO)[]).map(p => <Chip key={p} on={v.priority === p} onClick={() => set({ priority: v.priority === p ? null : p })}>{PRIO[p]}</Chip>)}</Chips>}
    <Field label="Catatan"><input value={v.note} maxLength={120} onChange={e => set({ note: e.target.value })} /></Field>
    {auto && <>
      <Seg options={EVERY} value={v.every!} onChange={every => set({ every, day: every === 'month' ? Number(today().slice(8)) : every === 'week' ? new Date().getDay() : 0 })} />
      {v.every === 'week' && <Chips label="Hari">{[1, 2, 3, 4, 5, 6, 0].map(d => <Chip key={d} on={v.day === d} onClick={() => set({ day: d })}>{WEEK[d]}</Chip>)}</Chips>}
      {v.every === 'month' && <Field label="Tanggal (1-31)"><input inputMode="numeric" value={v.day || ''} onChange={e => set({ day: Math.min(31, Number(e.target.value.replace(/\D/g, '').slice(-2))) })} onBlur={() => v.day || set({ day: 1 })} /></Field>}
      {v.id && <button type="button" disabled={busy} onClick={pause}>{v.paused ? 'Lanjutkan' : 'Jeda'}</button>}
    </>}
  </SheetForm>
}
