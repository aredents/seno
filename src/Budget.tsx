import { Blank } from './art'
import { useState } from 'react'
import { ask } from './confirm'
import { Icon, iconOf } from './icons'
import { budgetRows, budgetTone, type Data } from '@seno/core'
import { setBudget } from './db'
import { monthName } from './date'
import { useRolling } from './motion'
import { Chip, Chips, Field, Meter, Money, Rp, share, SheetForm } from './ui'

export type BudgetEdit = { category_id?: number; month: string }

const rest = (spent: number, limit: number) => spent > limit ? <>Lebih <Rp n={spent - limit} /></> : <>Sisa <Rp n={limit - spent} /></>

function Total({ spent, limit }: { spent: number; limit: number }) {
  const left = useRolling(limit - spent)
  return <section className={`hero total ${budgetTone(spent, limit) ?? ''}`}>
    <h2>{left < 0 ? 'Lewat budget' : 'Sisa budget'}</h2>
    <p className="amount"><Rp n={Math.abs(left)} /></p>
    <div className="bar"><i style={{ width: `${share(spent, limit)}%` }} /></div>
    <small><Rp n={spent} /> dari <Rp n={limit} /></small>
  </section>
}

export function BudgetView({ data, month, onEdit, state }: { data: Data; month: string; onEdit: (e: BudgetEdit) => void; state: (key: string) => 'enter' | 'leave' | undefined }) {
  const rows = budgetRows(data, month)
  const set = rows.filter(r => r.limit)
  const loose = rows.filter(r => !r.limit && r.spent)
  const sum = (key: 'limit' | 'spent') => set.reduce((n, r) => n + r[key], 0)

  return <div className="budget">
    {set.length > 0 && <Total spent={sum('spent')} limit={sum('limit')} />}
    <div className="head"><h2>Per kategori</h2>
      {set.length < rows.length && <button type="button" onClick={() => onEdit({ month })}>Tambah</button>}
    </div>
    {!set.length ? <Blank art="budget" text="Belum ada budget." /> : <div className="rows">{set.map(({ category, limit, spent }) =>
      <Meter key={category.id} state={state('budgets' + category.id)} title={category.name} aside={rest(spent, limit)} held={spent} of={limit}
        tone={budgetTone(spent, limit)} onClick={() => onEdit({ category_id: category.id, month })} />)}</div>}
    {loose.length > 0 && <>
      <div className="head"><h2>Tanpa budget</h2></div>
      <div className="rows">{loose.map(({ category, spent }) =>
        <button type="button" className="item" key={category.id} onClick={() => onEdit({ category_id: category.id, month })}><span>{category.name}</span><b><Rp n={spent} /></b></button>)}</div>
    </>}
  </div>
}

export function BudgetSheet({ edit, data, close, refresh, removed }: { edit: BudgetEdit; data: Data; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }) {
  const rows = budgetRows(data, edit.month)
  const current = rows.find(r => r.category.id === edit.category_id)
  const free = rows.filter(r => !r.limit)
  const [category, setCategory] = useState(edit.category_id ?? free[0]?.category.id ?? 0)
  const [limit, setLimit] = useState(current?.limit ?? 0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const act = async (amount: number, done: () => unknown) => {
    setBusy(true)
    try { await setBudget(category, edit.month, amount); await done(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    if (!category) return setError('Pilih kategori')
    if (!limit) return setError('Isi limit')
    act(limit, refresh)
  }

  const del = async () => {
    if (await ask({ title: 'Hapus budget?', body: `${current!.category.name}, mulai ${monthName(edit.month)}`, action: 'Hapus', danger: true })) act(0, () => removed('budgets' + category))
  }

  return <SheetForm title={current?.category.name ?? 'Tambah budget'} close={close} onSubmit={submit} onDelete={current?.limit ? del : undefined} busy={busy} error={error}>
    {!current && <Chips label="Kategori">
      {free.map(r => <Chip key={r.category.id} on={category === r.category.id} onClick={() => setCategory(r.category.id)}><Icon id={iconOf(r.category)} />{r.category.name}</Chip>)}
    </Chips>}
    <Field label="Limit per bulan"><Money value={limit} onChange={setLimit} auto={!current?.limit} /></Field>
    <small className="center">Berlaku mulai {monthName(edit.month)}</small>
  </SheetForm>
}
