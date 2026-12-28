import { Blank } from './art'
import { useState } from 'react'
import { ask } from './confirm'
import { savedIn, spareSince, type Data } from '@seno/core'
import { T } from './i18n'
import { save, remove, type Move, type Target } from './db'
import { DateField, day } from './date'
import { useRolling } from './motion'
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

type Props = { target: Partial<Target>; data: Data; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void; use: () => void; openTx: (id: number) => void }

export function TargetSheet({ target, data, close, refresh, removed, use, openTx }: Props) {
  const id = target.id
  const [mode, setMode] = useState<'in' | 'out' | 'use' | 'edit'>(id ? 'in' : 'edit')
  const [name, setName] = useState(target.name ?? '')
  const [goal, setGoal] = useState(target.amount ?? 0)
  const [deadline, setDeadline] = useState(target.deadline ?? null)
  const [date, setDate] = useState(today())
  const [amount, setAmount] = useState(0)
  const [picked, setPicked] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Setor dibatasi saldo bisa dipakai, tarik dibatasi dana target di dompet itu pada tanggalnya.
  const limit = (w: Data['wallets'][number]) => mode === 'in' ? w.balance - w.saved : id ? spareSince(data.moves, id, w.id, date) : 0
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
    if (!wallet) return setError(mode === 'in' ? T.target.nothingToSave : total > 0 ? T.target.emptyOn(day(date, true)) : T.target.empty)
    if (!amount) return setError(T.common.enterAmount)
    if (amount > limit(wallet)) return setError(T.target.max(rupiah(limit(wallet))))
    act(() => save('moves', { target_id: id, wallet_id: wallet.id, amount: mode === 'in' ? amount : -amount, date }))
  }

  // Hapus setor/tarik. Tarikan dari "Pakai target" dihapus lewat transaksinya.
  const erase = async (m: Move) => {
    if (m.tx_id) return openTx(m.tx_id)
    const w = data.wallets.find(x => x.id === m.wallet_id)!
    if (m.amount > 0 && spareSince(data.moves, m.target_id, m.wallet_id, m.date) < m.amount) return setError(T.target.alreadyOut)
    if (m.amount < 0 && w.balance - w.saved < -m.amount) return setError(T.debt.cantDelete(w.name))
    const body = [day(m.date, true), w.name, rupiah(Math.abs(m.amount))].join(T.common.separator)
    if (await ask({ title: T.target.deleteMove[m.amount > 0 ? 'in' : 'out'], body, action: T.common.delete, danger: true })) act(() => remove('moves', m.id))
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
      <DateField key="deadline" label={T.common.deadline} value={deadline} empty={T.common.noDeadline} onPick={setDeadline} />
      {deadline && <button type="button" onClick={() => setDeadline(null)}>{T.common.removeDeadline}</button>}
    </> : mode !== 'use' && <>
      <Money value={amount} onChange={setAmount} />
      <small className="center">{mode === 'in' ? T.common.fromWallet : T.common.toWallet}</small>
      <Chips key={mode} label={mode === 'in' ? T.common.fromWallet : T.common.toWallet}>
        {sources.map(w => <Chip key={w.id} on={wallet?.id === w.id} onClick={() => setPicked(w.id)}>{w.name}<small><Rp n={limit(w)} /></small></Chip>)}
      </Chips>
      <DateField key="date" label={T.common.date} value={date} onPick={d => { setDate(d); setError('') }} />
    </>}
    {id && mode !== 'edit' && <div className="list moves">{data.moves.filter(m => m.target_id === id).map(m => <button type="button" key={m.id} className="row" disabled={busy} onClick={() => erase(m)}>
      <span>{day(m.date, true)}{T.common.separator}{data.wallets.find(w => w.id === m.wallet_id)?.name}{m.tx_id ? <small>{T.tx.useGoal}</small> : null}</span><span><Rp n={Math.abs(m.amount)} sign={m.amount > 0 ? '+' : '−'} /></span>
    </button>)}</div>}
  </SheetForm>
}
