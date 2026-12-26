// Utang & Piutang: daftar, form catat, bayar sebagian, dan riwayat bayar.
import { useState } from 'react'
import { Blank } from './art'
import { useBack } from './back'
import { ask } from './confirm'
import { debtFlows, paidOf, short, type Data } from './data'
import { Calendar, day } from './date'
import { remove, save, type Debt } from './db'
import { Collapse } from './motion'
import { Chip, Chips, Field, Meter, Money, Rp, rupiah, Seg, share, SheetForm, today } from './ui'

const KINDS = { owe: 'Utang', lend: 'Piutang' } as const

export function DebtView({ data, onEdit, state }: { data: Data; onEdit: (d: Partial<Debt>) => void; state: (key: string) => 'enter' | 'leave' | undefined }) {
  // Yang belum lunas di atas.
  const list = data.debts.map(d => ({ ...d, paid: paidOf(data.payments, d.id) })).sort((a, b) => Number(a.paid >= a.amount) - Number(b.paid >= b.amount))
  return <div>
    {(Object.keys(KINDS) as Debt['kind'][]).map(kind => {
      const rows = list.filter(d => d.kind === kind)
      return <section key={kind}>
        <div className="head"><h2>{KINDS[kind]}</h2><button type="button" onClick={() => onEdit({ kind })}>Tambah</button></div>
        {!rows.length ? <Blank art="tx" text={`Belum ada ${KINDS[kind].toLowerCase()}.`} /> : <div className="rows">{rows.map(({ paid, ...d }) =>
          <Meter key={d.id} state={state('debts' + d.id)} title={d.name} aside={paid >= d.amount ? 'Lunas' : <Rp n={d.amount - paid} />} held={paid} of={d.amount}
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
  const [picking, setPicking] = useState(false)
  useBack(picking, () => setPicking(false))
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
    if (lack) setError(`Saldo bisa dipakai di ${lack.name} tidak cukup`)
    return !lack
  }

  const act = async (job: () => Promise<unknown>) => {
    setBusy(true)
    try { await job(); await refresh(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    if (mode === 'pay') {
      if (!amount) return setError('Isi nominal')
      if (amount > rest) return setError(`Maksimal ${rupiah(rest)}`)
      if (!enough(wallet_id, amount)) return
      return act(() => save('payments', { debt_id: id, amount, wallet_id, date: today() }))
    }
    if (!name.trim() || !total) return setError('Isi nama dan nominal')
    if (total < paid) return setError(`Minimal ${rupiah(paid)}, sudah dibayar`)
    if (!enough(id ? debt.wallet_id! : wallet_id, total, id ? debt.amount : 0)) return
    act(() => save('debts', id ? { id, name: name.trim(), amount: total, deadline } : { kind, name: name.trim(), amount: total, wallet_id, date: today(), deadline }))
  }

  // Menghapus membalik arus uangnya, jadi saldo diperiksa dulu.
  const erase = async (title: string, flows: ReturnType<typeof debtFlows>, job: () => Promise<unknown>) => {
    const lack = short(data.wallets, [], flows)
    if (lack) return setError(`Tidak bisa dihapus, saldo bisa dipakai di ${lack.name} tidak cukup`)
    if (await ask({ title, body: 'Saldo dompet dikembalikan.', action: 'Hapus', danger: true })) job()
  }
  const del = () => erase(`Hapus ${KINDS[kind].toLowerCase()} ${debt.name}?`, debtFlows(data).filter(f => f.debt_id === id),
    () => remove('debts', id!).then(() => { removed('debts' + id); close() }, e => setError(String(e?.message ?? e))))

  const chips = <>
    <small className="center">{out ? 'Dari dompet' : 'Ke dompet'}</small>
    <Chips key={mode} label="Dompet">
      {data.wallets.map(w => <Chip key={w.id} on={picked === w.id} onClick={() => { setPicked(w.id); setError('') }}>{w.name}<small><Rp n={w.balance - w.saved} /></small></Chip>)}
      <Chip on={!picked} onClick={() => { setPicked(0); setError('') }}>Tanpa dompet</Chip>
    </Chips>
  </>

  return <SheetForm title={id ? debt.name! : `Tambah ${KINDS[kind].toLowerCase()}`} close={close} onSubmit={submit} onDelete={id && mode === 'edit' ? del : undefined} busy={busy} error={error}>
    {id && rest > 0 && <Seg options={{ pay: kind === 'owe' ? 'Bayar' : 'Terima', edit: 'Ubah' }} value={mode} onChange={m => { setMode(m); setError('') }} />}
    {mode === 'pay' ? <>
      <Money value={amount} onChange={setAmount} />
      <button type="button" onClick={() => setAmount(rest)}>Lunasi {rupiah(rest)}</button>
      {chips}
    </> : <>
      <Field label={kind === 'owe' ? 'Pinjam dari' : 'Dipinjam oleh'}><input value={name} maxLength={40} onChange={e => setName(e.target.value)} /></Field>
      <Field label="Nominal"><Money value={total} onChange={setTotal} /></Field>
      {!id && chips}
      <button type="button" className="pick" aria-expanded={picking} onClick={() => setPicking(!picking)}><span>Tenggat</span>{deadline ? day(deadline, true) : 'Tidak ada'}</button>
      <Collapse open={picking}><Calendar value={deadline ?? today()} onPick={d => { setDeadline(d); setPicking(false) }} /></Collapse>
      {deadline && <button type="button" onClick={() => setDeadline(null)}>Hapus tenggat</button>}
    </>}
    {id && <div className="list">{data.payments.filter(p => p.debt_id === id).map(p =>
      <button type="button" key={p.id} className="row" aria-label="Hapus pembayaran" onClick={() => erase('Hapus pembayaran ini?', p.wallet_id ? [{ ...flow(0, p.wallet_id), kind: kind === 'owe' ? 'expense' as const : 'income' as const, amount: p.amount, debt_id: id, date: p.date }] : [], () => act(() => remove('payments', p.id)))}>
        <span>{day(p.date, true)}, {data.wallets.find(w => w.id === p.wallet_id)?.name ?? 'Tanpa dompet'}</span><span><Rp n={p.amount} /></span>
      </button>)}</div>}
  </SheetForm>
}
