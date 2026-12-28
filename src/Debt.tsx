// Utang & Piutang: daftar, form catat, bayar sebagian, dan riwayat bayar.
import { useState } from 'react'
import { Blank } from './art'
import { ask } from './confirm'
import { debtFlows, paidOf, short, type Data } from '@seno/core'
import { T } from './i18n'
import { DateField, day } from './date'
import { remove, save, type Debt } from './db'
import { Chip, Chips, Field, Meter, Money, Rp, rupiah, Seg, SheetForm, today } from './ui'

const KINDS = ['owe', 'lend'] as const

export function DebtView({ data, onEdit, state }: { data: Data; onEdit: (d: Partial<Debt>) => void; state: (key: string) => 'enter' | 'leave' | undefined }) {
  // Yang belum lunas di atas.
  const list = data.debts.map(d => ({ ...d, paid: paidOf(data.payments, d.id) })).sort((a, b) => Number(a.paid >= a.amount) - Number(b.paid >= b.amount))
  return <div>
    {KINDS.map(kind => {
      const rows = list.filter(d => d.kind === kind)
      return <section key={kind}>
        <div className="head"><h2>{T.debt.kinds[kind]}</h2><button type="button" onClick={() => onEdit({ kind })}>{T.common.add}</button></div>
        {!rows.length ? <Blank art="tx" text={T.debt.none[kind]} /> : <div className="rows">{rows.map(({ paid, ...d }) =>
          <Meter key={d.id} state={state('debts' + d.id)} title={d.name} aside={paid >= d.amount ? T.debt.paid : <Rp n={d.amount - paid} />} held={paid} of={d.amount}
            tone={paid < d.amount && d.deadline && d.deadline < today() ? 'over' : undefined}
            note={d.deadline ? day(d.deadline, true) : undefined} onClick={() => onEdit(d)} />)}</div>}
      </section>
    })}
  </div>
}

type Props = { debt: Partial<Debt>; data: Data; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }

export function DebtSheet({ debt, data, close, refresh, removed }: Props) {
  const id = debt.id, kind = debt.kind!
  const paid = id ? paidOf(data.payments, id) : 0
  const rest = (debt.amount ?? 0) - paid
  const [mode, setMode] = useState<'pay' | 'edit'>(id && rest > 0 ? 'pay' : 'edit')
  const [name, setName] = useState(debt.name ?? '')
  const [total, setTotal] = useState(debt.amount ?? 0)
  const [deadline, setDeadline] = useState(debt.deadline ?? null)
  // Tanggal utang/piutang, dan tanggal pembayaran yang sedang dicatat.
  const [date, setDate] = useState(debt.date ?? today())
  const [paidOn, setPaidOn] = useState(today())
  const first = data.payments.reduce((a, p) => p.debt_id === id && (!a || p.date < a) ? p.date : a, '')
  const [amount, setAmount] = useState(0)
  // 0 = tanpa dompet
  const [picked, setPicked] = useState((id ? debt.wallet_id : data.wallets[0]?.id) ?? 0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const wallet_id = picked || null
  // Uang keluar dari dompet: saat meminjamkan, atau saat membayar utang.
  const out = mode === 'pay' ? kind === 'owe' : kind === 'lend'
  const flow = (value: number, wallet: number) => ({ kind: out ? 'expense' as const : 'income' as const, amount: value, wallet_id: wallet, to_wallet_id: null })
  const enough = (wallet: number | null, value: number, old = 0) => {
    const lack = wallet ? short(data.wallets, [flow(value, wallet)], old ? [flow(old, wallet)] : []) : undefined
    if (lack) setError(T.app.notEnough(lack.name))
    return !lack
  }

  const act = async (job: () => Promise<unknown>) => {
    setBusy(true)
    try { await job(); await refresh(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    if (mode === 'pay') {
      if (!amount) return setError(T.common.enterAmount)
      if (amount > rest) return setError(T.target.max(rupiah(rest)))
      if (paidOn < debt.date!) return setError(T.debt.payTooEarly(day(debt.date!, true)))
      if (!enough(wallet_id, amount)) return
      return act(() => save('payments', { debt_id: id, amount, wallet_id, date: paidOn }))
    }
    if (!name.trim() || !total) return setError(T.debt.nameAndAmount)
    if (total < paid) return setError(T.debt.minPaid(rupiah(paid)))
    if (first && date !== debt.date && date > first) return setError(T.debt.dateTooLate(day(first, true)))
    if (!enough(id ? debt.wallet_id! : wallet_id, total, id ? debt.amount : 0)) return
    act(() => save('debts', id ? { id, name: name.trim(), amount: total, date, deadline } : { kind, name: name.trim(), amount: total, wallet_id, date, deadline }))
  }

  // Menghapus membalik arus uangnya, jadi saldo diperiksa dulu.
  const erase = async (title: string, flows: ReturnType<typeof debtFlows>, job: () => Promise<unknown>) => {
    const lack = short(data.wallets, [], flows)
    if (lack) return setError(T.debt.cantDelete(lack.name))
    if (await ask({ title, body: T.debt.restores, action: T.common.delete, danger: true })) job()
  }
  const del = () => erase(T.debt.delete[kind](debt.name!), debtFlows(data).filter(f => f.debt_id === id),
    () => remove('debts', id!).then(() => { removed('debts' + id); close() }, e => setError(String(e?.message ?? e))))

  const chips = <>
    <small className="center">{out ? T.common.fromWallet : T.common.toWallet}</small>
    <Chips key={mode} label={T.common.wallet}>
      {data.wallets.map(w => <Chip key={w.id} on={picked === w.id} onClick={() => { setPicked(w.id); setError('') }}>{w.name}<small><Rp n={w.balance - w.saved} /></small></Chip>)}
      <Chip on={!picked} onClick={() => { setPicked(0); setError('') }}>{T.debt.noWallet}</Chip>
    </Chips>
  </>

  return <SheetForm title={id ? debt.name! : T.debt.add[kind]} close={close} onSubmit={submit} onDelete={id && mode === 'edit' ? del : undefined} busy={busy} error={error}>
    {id && rest > 0 && <Seg options={{ pay: kind === 'owe' ? T.debt.pay : T.debt.receive, edit: T.common.edit }} value={mode} onChange={m => { setMode(m); setError('') }} />}
    {mode === 'pay' ? <>
      <Money value={amount} onChange={setAmount} />
      <button type="button" onClick={() => setAmount(rest)}>{T.debt.payOff(rupiah(rest))}</button>
      {chips}
      <DateField key="paid" label={T.common.date} value={paidOn} onPick={d => { setPaidOn(d); setError('') }} />
    </> : <>
      <Field label={kind === 'owe' ? T.debt.borrowedFrom : T.debt.lentTo}><input value={name} maxLength={40} onChange={e => setName(e.target.value)} /></Field>
      <Field label={T.common.amount}><Money value={total} onChange={setTotal} /></Field>
      {!id && chips}
      <DateField key="date" label={T.common.date} value={date} onPick={d => { setDate(d); setError('') }} />
      <DateField key="deadline" label={T.common.deadline} value={deadline} empty={T.common.noDeadline} onPick={setDeadline} />
      {deadline && <button type="button" onClick={() => setDeadline(null)}>{T.common.removeDeadline}</button>}
    </>}
    {id && <div className="list">{data.payments.filter(p => p.debt_id === id).map(p =>
      <button type="button" key={p.id} className="row" aria-label={T.debt.deletePayment} onClick={() => erase(T.debt.deletePaymentTitle, p.wallet_id ? [{ ...flow(0, p.wallet_id), kind: kind === 'owe' ? 'expense' as const : 'income' as const, amount: p.amount, debt_id: id, date: p.date }] : [], () => act(() => remove('payments', p.id)))}>
        <span>{day(p.date, true)}{T.common.separator}{data.wallets.find(w => w.id === p.wallet_id)?.name ?? T.debt.noWallet}</span><span><Rp n={p.amount} /></span>
      </button>)}</div>}
  </SheetForm>
}
