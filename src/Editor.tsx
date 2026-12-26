import { useState } from 'react'
import { Icon, ICONS, iconOf } from './icons'
import { TYPE, short } from '@seno/core'
import { ask } from './confirm'
import { Field, Money, Seg, SheetForm } from './ui'
import { type BudgetEdit } from './Budget'
import { save, remove, type Rule, type Category, type Debt, type Target, type Tx, type Wallet } from './db'

export type Edit = { t: 'debt'; v: Partial<Debt> } | { t: 'rule'; v: Partial<Rule> } | { t: 'tx'; v: Tx; use?: number } | { t: 'target'; v: Partial<Target> } | { t: 'budget'; v: BudgetEdit } | { t: 'wallet'; v: Partial<Wallet> } | { t: 'category'; v: Partial<Category> }

export function Editor({ edit, wallets, rules, budgeted, used, close, refresh, removed }: { edit: Extract<Edit, { t: 'wallet' | 'category' }>; wallets: Wallet[]; rules: Rule[]; budgeted: boolean; used: boolean; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }) {
  const [v, setV] = useState<any>(edit.v)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (p: object) => setV((o: object) => ({ ...o, ...p }))
  const table = edit.t === 'wallet' ? 'wallets' : 'categories'
  const act = async (job: () => Promise<unknown>, key?: string) => {
    setBusy(true)
    try { await job(); if (key) removed(key); else await refresh(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    const lack = edit.t === 'wallet' && v.id ? short(wallets, [{ kind: 'income', amount: (v.initial_balance ?? 0) - edit.v.initial_balance!, wallet_id: v.id, to_wallet_id: null }]) : undefined
    if (lack) return setError(lack.saved > 0 ? 'Sebagian saldo ini sudah ada di target' : 'Saldo dompet akan jadi minus')
    const name = (v.name ?? '').trim()
    if (!name) return setError('Isi nama')
    const data = edit.t === 'wallet'
      ? { id: v.id, name, type: v.type, initial_balance: v.initial_balance ?? 0 }
      : { id: v.id, name, kind: v.kind, icon: iconOf(v) }
    act(() => save(table, data))
  }
  const del = async () => {
    if (edit.t === 'wallet' && used) return setError('Dompet masih punya transaksi, dana target, atau utang piutang.')
    if (edit.t === 'wallet' && wallets.length < 2) return setError('Minimal harus ada satu dompet')
    const title = `Hapus ${edit.t === 'wallet' ? 'dompet' : 'kategori'} ${edit.v.name}?`
    // Sebutkan yang ikut terhapus oleh database.
    const linked = edit.t === 'wallet' ? rules.filter(r => r.wallet_id === v.id || r.to_wallet_id === v.id).length : 0
    const body = edit.t === 'category' ? `Transaksinya tetap ada, tanpa kategori.${budgeted ? ' Budgetnya ikut terhapus.' : ''}`
      : linked ? `${linked} shortcut atau jadwal yang memakai dompet ini ikut terhapus.` : undefined
    if (await ask({ title, body, action: 'Hapus', danger: true })) act(() => remove(table, v.id), table + v.id)
  }
  const noun = edit.t === 'wallet' ? 'dompet' : 'kategori'
  return (
    <SheetForm title={`${v.id ? 'Ubah' : 'Tambah'} ${noun}`} close={close} onSubmit={submit} onDelete={v.id ? del : undefined} busy={busy} error={error}>
      <Field label="Nama"><input autoFocus={!v.id} value={v.name ?? ''} maxLength={40} onChange={e => set({ name: e.target.value })} /></Field>
      {edit.t === 'category' && <div className="icons" role="group" aria-label="Ikon">
        {Object.keys(ICONS).filter(k => k !== 'swap').map(k => <button type="button" key={k} aria-label={`Ikon ${k}`} aria-pressed={iconOf(v) === k} onClick={() => set({ icon: k })}><Icon id={k} /></button>)}
      </div>}
      {edit.t === 'wallet' && <>
        <Seg options={TYPE} value={v.type} onChange={type => set({ type })} />
        <Field label="Saldo awal"><Money value={v.initial_balance ?? 0} onChange={initial_balance => set({ initial_balance })} /></Field>
      </>}
    </SheetForm>
  )
}

