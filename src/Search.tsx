// Mode cari di Catatan: kotak cari menggantikan kop, chip saringan, ringkasan, lalu hasil per hari.
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { L, narrow, NO_FIND, search, searchDebts, type Category, type Data, type Find } from '@seno/core'
import { T } from './i18n'
import { Blank } from './art'
import { MonthPicker, shortMonth } from './date'
import { Days, merge, total, type Entry } from './History'
import { Svg } from './icons'
import { Sheet } from './motion'
import { CategoryGrid } from './Settings'
import { Chip, Chips, Roll } from './ui'

const STEP = 100
const CLOSE = 'M6 6l12 12M18 6L6 18'

export function FindBox({ text, onChange, onClose }: { text: string; onChange: (s: string) => void; onClose: () => void }) {
  return <header className="top">
    <button type="button" className="back" aria-label={T.common.back} onClick={onClose}><Svg d="M15 6l-6 6 6 6" /></button>
    <div className="findbox">
      <input type="text" inputMode="search" enterKeyHint="search" autoFocus maxLength={80} autoComplete="off"
        aria-label={T.find.open} placeholder={T.find.placeholder} value={text}
        onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      {text && <button type="button" aria-label={T.find.clear} onClick={() => onChange('')}><Svg d={CLOSE} /></button>}
    </div>
  </header>
}

type Picker = 'month' | 'kind' | 'wallet' | 'category' | 'priority'

export function Results({ data, find, onChange, row }: { data: Data; find: Find; onChange: (f: Find) => void; row: (e: Entry) => ReactNode }) {
  const [picker, setPicker] = useState<Picker>()
  // Jumlah baris kembali ke awal tiap kali saringan berubah.
  const key = JSON.stringify(find)
  const [more, setMore] = useState({ key, limit: STEP })
  const limit = more.key === key ? more.limit : STEP

  const found = search(data, find)
  const debts = searchDebts(data, find)
  const count = found.length + debts.length
  const debtOnly = find.kind === 'debt'
  // Kalau hasilnya hanya utang piutang, ringkasannya uang yang masuk dan keluar dompet, bukan Rp0.
  const flows = debtOnly || (!found.length && debts.length > 0)
  const moved = (income: boolean) => debts.reduce((n, e) => n + (e.wallet_id !== null && e.income === income ? e.amount : 0), 0)
  const pick = (patch: Partial<Find>) => onChange(narrow(find, patch, data.categories))
  const filtered = JSON.stringify({ ...find, text: '' }) !== JSON.stringify(NO_FIND)
  const income = flows ? moved(true) : total(found, 'income'), expense = flows ? moved(false) : total(found, 'expense')

  const category = find.category === 0 ? L.noCategory : data.categories.find(c => c.id === find.category)?.name
  const chips: [Picker, string, boolean][] = [
    ['month', find.month ? shortMonth(find.month) : T.find.allTime, !!find.month],
    ['kind', debtOnly ? T.more.pages.debt : find.kind ? L.kind[find.kind as Exclude<Find['kind'], 'debt' | null>] : T.find.type, !!find.kind],
    ['wallet', data.wallets.find(w => w.id === find.wallet)?.name ?? T.common.wallet, find.wallet !== null],
    ['category', category ?? T.common.category, find.category !== null],
    ['priority', find.priority === 'none' ? L.noLabel : L.priority[find.priority as keyof typeof L.priority] ?? T.common.priority, find.priority !== null],
  ]
  // Saringan yang tidak berlaku untuk jenis terpilih tidak ditampilkan.
  const visible = chips.filter(([k]) => k === 'category' ? find.kind !== 'transfer' && !debtOnly : k === 'priority' ? !find.kind || find.kind === 'expense' : true)

  return <>
    <div className="filters">
      <Chips label={T.find.open}>
        {visible.map(([k, label, on]) => <Chip key={k} on={on} onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setPicker(k) }}>{label}<Svg d="M7 10l5 5 5-5" /></Chip>)}
      </Chips>
    </div>

    <section className="hero summary found">
      <h2 role="status">{T.find.results(count)}</h2>
      {find.kind && find.kind !== 'debt'
        ? <p className={find.kind === 'income' ? 'sum in' : 'sum'}>{find.kind === 'transfer' && <small>{T.find.moved}</small>}<Roll n={total(found, find.kind)} /></p>
        : <>
          <div className="pair">
            <div><h2>{flows ? T.find.moneyIn : L.kind.income}</h2><p className="in"><Roll n={income} /></p></div>
            <div><h2>{flows ? T.find.moneyOut : L.kind.expense}</h2><p><Roll n={expense} /></p></div>
          </div>
          <div className="net"><span>{T.chart.net}</span><b><Roll n={Math.abs(income - expense)} sign={income > expense ? '+' : income < expense ? '−' : ''} /></b></div>
        </>}
    </section>

    {filtered && <button type="button" className="reset" onClick={() => onChange({ ...NO_FIND, text: find.text })}>{T.find.reset}</button>}
    {!count && <Blank art="tx" text={data.txs.length || data.debts.length ? T.find.none : T.home.noTx} />}
    <Days entries={merge(found, debts)} row={row} limit={limit} />
    {count > limit && <button type="button" className="chip showmore" onClick={() => setMore({ key, limit: limit + STEP })}>{T.find.more}</button>}

    {picker && createPortal(<Sheet onClosed={() => setPicker(undefined)}>{close => <FilterSheet picker={picker} data={data} find={find} close={close} pick={patch => { pick(patch); window.scrollTo(0, 0); close() }} />}</Sheet>, document.body)}
  </>
}

function FilterSheet({ picker, data, find, pick, close }: { picker: Picker; data: Data; find: Find; pick: (p: Partial<Find>) => void; close: () => void }) {
  if (picker === 'month') return <MonthPicker value={find.month} all={T.find.allTime} onPick={month => pick({ month })} />

  const head = (title: string) => <header><button type="button" className="quiet" onClick={close}>{T.common.cancel}</button><h2>{title}</h2><span /></header>
  const list = <V extends string | number>(value: V | null, options: [V | null, string][], choose: (v: V | null) => void) =>
    <div className="list options">{options.map(([v, label]) => <button type="button" className="row" key={v ?? 'all'} aria-pressed={v === value} onClick={() => choose(v)}>
      <span><b>{label}</b></span>{v === value && <span><Svg d="M5 12.5l4.5 4.5L19 7.5" /></span>}
    </button>)}</div>

  if (picker === 'category') {
    const groups = (['expense', 'income'] as Category['kind'][]).filter(k => !find.kind || find.kind === k)
    const orphan = data.txs.some(t => t.category_id === null && groups.includes(t.kind as Category['kind']))
    return <div className="sheet">
      {head(T.common.category)}
      <button type="button" className="chip alltime" aria-pressed={find.category === null} onClick={() => pick({ category: null })}>{T.find.allCategories}</button>
      {groups.map(kind => <div key={kind}>
        {groups.length > 1 && <h2 className="group">{L.kind[kind]}</h2>}
        <CategoryGrid items={data.categories.filter(c => c.kind === kind)} on={find.category} onPick={c => pick({ category: c.id })} />
      </div>)}
      {orphan && <button type="button" className="chip alltime" aria-pressed={find.category === 0} onClick={() => pick({ category: 0 })}>{L.noCategory}</button>}
    </div>
  }
  return <div className="sheet">
    {head(picker === 'kind' ? T.find.type : picker === 'wallet' ? T.common.wallet : T.common.priority)}
    {picker === 'kind'
      ? list<NonNullable<Find['kind']>>(find.kind, [[null, T.find.allTypes], ['expense', L.kind.expense], ['income', L.kind.income], ['transfer', L.kind.transfer],
        ...(data.debts.length || find.kind === 'debt' ? [['debt', T.more.pages.debt] as ['debt', string]] : [])], kind => pick({ kind }))
      : picker === 'wallet'
      ? list<number>(find.wallet, [[null, T.find.allWallets], ...data.wallets.map(w => [w.id, w.name] as [number, string])], wallet => pick({ wallet }))
      : list<string>(find.priority, [[null, T.find.allPriorities], ...Object.entries(L.priority), ['none', L.noLabel]], priority => pick({ priority }))}
  </div>
}
