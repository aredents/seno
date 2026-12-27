import { Blank } from './art'
import { useState } from 'react'
import { useBack } from './back'
import { ask } from './confirm'
import { savedIn, type Data } from '@seno/core'
import { T } from './i18n'
import { save, remove, type Target } from './db'
import { Calendar, day } from './date'
import { Collapse, useRolling } from './motion'
import { Chip, Chips, Field, Meter, Money, Rp, rupiah, Seg, share, SheetForm, today } from './ui'

function Total({ held, goal }: { held: number; goal: number }) {
  const shown = useRolling(held)
  return <section className="hero total">
    <h2>{T.target.saved}</h2>
    <p className="amount"><Rp n={shown} /></p>
    <div className="bar"><i style={{ width: `${share(held, goal)}%` }} /></div>
    <small>{T.target.ofGoal(<Rp n={goal} />)}</small>
  </section>
}

export function TargetView({ data, onEdit, state }: { data: Data; onEdit: (t: Partial<Target>) => void; state: (key: string) => 'enter' | 'leave' | undefined }) {
  const goals = data.targets.map(t => ({ ...t, held: savedIn(data.moves, t.id) }))
  return <div className="goals">
    {goals.length > 0 && <Total held={goals.reduce((n, t) => n + t.held, 0)} goal={goals.reduce((n, t) => n + t.amount, 0)} />}
    <div className="head"><h2>{T.target.title}</h2><button type="button" onClick={() => onEdit({})}>{T.common.add}</button></div>
    {!goals.length ? <Blank art="target" text={T.target.none} /> : <div className="rows">{goals.map(({ held, ...t }) =>
      <Meter key={t.id} state={state('targets' + t.id)} title={t.name} aside={`${Math.floor(share(held, t.amount))}%`} held={held} of={t.amount}
        note={t.deadline ? day(t.deadline, true) : undefined} onClick={() => onEdit(t)} />)}</div>}
  </div>
}

type Props = { target: Partial<Target>; data: Data; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void; use: () => void }

export function TargetSheet({ target, data, close, refresh, removed, use }: Props) {
  const id = target.id
  const [mode, setMode] = useState<'in' | 'out' | 'use' | 'edit'>(id ? 'in' : 'edit')
  const [name, setName] = useState(target.name ?? '')
  const [goal, setGoal] = useState(target.amount ?? 0)
  const [deadline, setDeadline] = useState(target.deadline ?? null)
  const [picking, setPicking] = useState(false)
  useBack(picking && mode === 'edit', () => setPicking(false))
  const [amount, setAmount] = useState(0)
  const [picked, setPicked] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const held = (wallet: number) => id ? savedIn(data.moves, id, wallet) : 0
  // Setor dibatasi saldo bisa dipakai, tarik dibatasi dana target di dompet itu.
  const limit = (w: Data['wallets'][number]) => mode === 'in' ? w.balance - w.saved : held(w.id)
  const sources = data.wallets.filter(w => limit(w) > 0)
  const wallet = sources.find(w => w.id === picked) ?? sources[0]
  const total = id ? savedIn(data.moves, id) : 0

  const act = async (job: () => Promise<unknown>) => {
    setBusy(true)
    try { await job(); await refresh(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    if (mode === 'use') return total > 0 ? use() : setError(T.target.empty)
    if (mode === 'edit') {
      if (!name.trim() || !goal) return setError(T.target.nameAndAmount)
      return act(() => save('targets', { id, name: name.trim(), amount: goal, deadline }))
    }
    if (!wallet) return setError(mode === 'in' ? T.target.nothingToSave : T.target.empty)
    if (!amount) return setError(T.common.enterAmount)
    if (amount > limit(wallet)) return setError(T.target.max(rupiah(limit(wallet))))
    act(() => save('moves', { target_id: id, wallet_id: wallet.id, amount: mode === 'in' ? amount : -amount, date: today() }))
  }

  const del = async () => {
    if (await ask({ title: T.target.deleteTitle(target.name!), body: T.target.deleteBody, action: T.common.delete, danger: true }))
      remove('targets', id!).then(() => { removed('targets' + id); close() }, e => setError(String(e?.message ?? e)))
  }

  return <SheetForm title={target.name ?? T.target.add} close={close} onSubmit={submit} onDelete={id && mode === 'edit' ? del : undefined} busy={busy} error={error} action={mode === 'use' ? T.common.next : T.common.save}>
    {id && <Seg options={T.target.modes} value={mode} onChange={m => { setMode(m); setError('') }} />}
    {mode === 'edit' ? <>
      <Field label={T.common.name}><input value={name} maxLength={40} onChange={e => setName(e.target.value)} /></Field>
      <Field label={T.target.amount}><Money value={goal} onChange={setGoal} /></Field>
      <button type="button" className="pick" aria-expanded={picking} onClick={() => setPicking(!picking)}><span>{T.common.deadline}</span>{deadline ? day(deadline, true) : T.common.noDeadline}</button>
      <Collapse open={picking}><Calendar value={deadline ?? today()} onPick={d => { setDeadline(d); setPicking(false) }} /></Collapse>
      {deadline && <button type="button" onClick={() => setDeadline(null)}>{T.common.removeDeadline}</button>}
    </> : mode !== 'use' && <>
      <Money value={amount} onChange={setAmount} />
      <small className="center">{mode === 'in' ? T.common.fromWallet : T.common.toWallet}</small>
      <Chips key={mode} label={mode === 'in' ? T.common.fromWallet : T.common.toWallet}>
        {sources.map(w => <Chip key={w.id} on={wallet?.id === w.id} onClick={() => setPicked(w.id)}>{w.name}<small><Rp n={limit(w)} /></small></Chip>)}
      </Chips>
    </>}
    {id && mode !== 'edit' && <div className="list">{data.moves.filter(m => m.target_id === id).map(m => <div key={m.id} className="move">
      <span>{day(m.date, true)}{T.common.separator}{data.wallets.find(w => w.id === m.wallet_id)?.name}</span><span><Rp n={Math.abs(m.amount)} sign={m.amount > 0 ? '+' : '−'} /></span>
    </div>)}</div>}
  </SheetForm>
}
