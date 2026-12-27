import { useState } from 'react'
import { Icon, ICONS, iconOf } from './icons'
import { L, short } from '@seno/core'
import { T } from './i18n'
import { ask } from './confirm'
import { Field, Money, Seg, SheetForm } from './ui'
import { type BudgetEdit } from './Budget'
import { save, remove, type Rule, type Category, type Debt, type Target, type Tx, type Wallet } from './db'

export type Edit = { t: 'debt'; v: Partial<Debt> } | { t: 'rule'; v: Partial<Rule> } | { t: 'tx'; v: Tx; use?: number } | { t: 'target'; v: Partial<Target> } | { t: 'budget'; v: BudgetEdit } | { t: 'wallet'; v: Partial<Wallet> } | { t: 'category'; v: Partial<Category> }

export function Editor({ edit, taken, wallets, rules, budgeted, used, close, refresh, removed }: { edit: Extract<Edit, { t: 'wallet' | 'category' }>; wallets: Wallet[]; rules: Rule[]; budgeted: boolean; taken: string[]; used: boolean; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }) {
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
    if (lack) return setError(lack.saved > 0 ? T.editor.inGoals : T.editor.negative)
    const name = (v.name ?? '').trim()
    if (!name) return setError(T.editor.enterName)
    if (taken.includes(name.toLowerCase())) return setError(T.editor.nameTaken)
    const data = edit.t === 'wallet'
      ? { id: v.id, name, type: v.type, initial_balance: v.initial_balance ?? 0 }
      : { id: v.id, name, kind: v.kind, icon: iconOf(v) }
    act(() => save(table, data))
  }
  const del = async () => {
    if (edit.t === 'wallet' && used) return setError(T.editor.walletUsed)
    if (edit.t === 'wallet' && wallets.length < 2) return setError(T.editor.lastWallet)
    const title = (edit.t === 'wallet' ? T.editor.deleteWallet : T.editor.deleteCategory)(edit.v.name!)
    // Sebutkan yang ikut terhapus oleh database.
    const linked = edit.t === 'wallet' ? rules.filter(r => r.wallet_id === v.id || r.to_wallet_id === v.id).length : 0
    const body = edit.t === 'category' ? T.editor.categoryBody(budgeted) : linked ? T.editor.linked(linked) : undefined
    if (await ask({ title, body, action: T.common.delete, danger: true })) act(() => remove(table, v.id), table + v.id)
  }
  return (
    <SheetForm title={edit.t === 'wallet' ? (v.id ? T.editor.editWallet : T.editor.addWallet) : v.id ? T.editor.editCategory : T.editor.addCategory} close={close} onSubmit={submit} onDelete={v.id ? del : undefined} busy={busy} error={error}>
      <Field label={T.common.name}><input autoFocus={!v.id} value={v.name ?? ''} maxLength={40} onChange={e => set({ name: e.target.value })} /></Field>
      {edit.t === 'category' && <div className="icons" role="group" aria-label={T.editor.icon}>
        {Object.keys(ICONS).filter(k => k !== 'swap').map(k => <button type="button" key={k} aria-label={T.editor.iconLabel(k)} aria-pressed={iconOf(v) === k} onClick={() => set({ icon: k })}><Icon id={k} /></button>)}
      </div>}
      {edit.t === 'wallet' && <>
        <Seg options={L.walletType} value={v.type} onChange={type => set({ type })} />
        <Field label={T.editor.opening}><Money value={v.initial_balance ?? 0} onChange={initial_balance => set({ initial_balance })} /></Field>
      </>}
    </SheetForm>
  )
}

