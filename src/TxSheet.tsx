// Form catat transaksi: nominal besar, isian berbaris, keypad sendiri.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useBack } from './back'
import { CategoryPick } from './CategoryPick'
import { ask } from './confirm'
import { L, savedIn, short, spareSince, transferStatements, type Data } from '@seno/core'
import { T } from './i18n'
import { Calendar, day, relDay } from './date'
import { remove, runAll, save, type Kind, type Tx } from './db'
import { Svg } from './icons'
import { Chip, Chips, fmt, rupiah, Seg } from './ui'

type Props = { tx: Tx; use?: number; data: Data; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }

const DIGITS = 13
const CALENDAR = 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4'
const BACKSPACE = 'M9 5h12v14H9l-7-7zM12 9l6 6M18 9l-6 6'

function Keypad({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  // Tahan tombol hapus untuk mengosongkan.
  const hold = useRef<number>(undefined)
  const held = useRef(false)
  const release = () => clearTimeout(hold.current)
  useEffect(() => release, [])
  const type = (keys: string) => {
    const next = String(value) + keys
    if (Number(next) && String(Number(next)).length <= DIGITS) onChange(Number(next))
  }
  return <div className="keypad">
    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'].map(k => <button type="button" key={k} onClick={() => type(k)}>{k}</button>)}
    <button type="button" aria-label={T.tx.removeDigit}
      onPointerDown={() => { held.current = false; hold.current = window.setTimeout(() => { held.current = true; onChange(0) }, 500) }}
      onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={e => e.preventDefault()}
      onClick={() => { if (!held.current) onChange(Math.floor(value / 10)) }}><Svg d={BACKSPACE} /></button>
  </div>
}

// Satu isian per baris: nama di kiri, pilihan di kanan.
const Line = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="line"><small>{label}</small>{children}</div>

export function TxSheet({ tx, use, data, close, refresh, removed }: Props) {
  const { wallets, moves } = data
  const [v, setV] = useState(tx)
  // Saat mengubah "Pakai target", catatan tariknya sendiri tidak ikut mengurangi dana tersedia.
  const others = tx.id ? moves.filter(m => m.tx_id !== tx.id) : moves
  const charge = tx.id ? data.txs.find(t => t.fee_of === tx.id) : undefined
  const [fee, setFee] = useState(charge?.amount ?? 0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [typing, setTyping] = useState(false)
  const set = (p: Partial<Tx>) => { setV(o => ({ ...o, ...p })); setError('') }
  const note = useRef<HTMLInputElement>(null)
  const transfer = v.kind === 'transfer', expense = v.kind === 'expense'

  useBack(picking, () => setPicking(false))

  // Keyboard sistem ditutup lewat tombol kembali tidak melepas fokus, jadi keypad tidak muncul lagi.
  // Fokus dilepas hanya kalau keyboard sudah terbuka lalu layar penuh lagi dan diam 300ms:
  // saat keyboard baru muncul, ukuran layar bisa naik-turun sesaat.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    let full = view.height, open = false, timer = 0
    const settle = () => {
      full = Math.max(full, view.height)
      if (view.height < full - 120) open = true
      else if (open) { open = false; (document.activeElement as HTMLElement | null)?.blur() }
    }
    const resize = () => { clearTimeout(timer); timer = window.setTimeout(settle, 300) }
    view.addEventListener('resize', resize)
    return () => { clearTimeout(timer); view.removeEventListener('resize', resize) }
  }, [])

  const act = async (job: () => Promise<unknown>, key?: string) => {
    setBusy(true)
    try { await job(); if (key) removed(key); else await refresh(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    if (!v.amount) return setError(T.common.enterAmount)
    if (transfer && (!v.to_wallet_id || v.to_wallet_id === v.wallet_id)) return setError(T.rules.pickDestination)
    const next = { ...v, to_wallet_id: transfer ? v.to_wallet_id : null,
      category_id: transfer ? null : v.category_id, priority: expense ? v.priority : null, note: v.note.trim() }
    if (use) {
      const held = savedIn(others, use, v.wallet_id)
      if (v.amount > held) return setError(T.tx.goalInWallet(rupiah(held)))
      // Sama seperti tombol Tarik: tanggal mundur tidak boleh mendahului setorannya.
      const spare = spareSince(others, use, v.wallet_id, v.date)
      if (v.amount > spare) return setError(spare > 0 ? T.target.max(rupiah(spare)) : T.target.emptyOn(day(v.date, true)))
      const row = [v.amount, v.wallet_id, next.category_id, next.priority, next.note, v.date]
      return act(() => runAll(tx.id ? [
        { statement: 'UPDATE transactions SET amount=?,wallet_id=?,category_id=?,priority=?,note=?,date=? WHERE id=?', values: [...row, tx.id] },
        { statement: 'UPDATE moves SET wallet_id=?,amount=?,date=? WHERE tx_id=?', values: [v.wallet_id, -v.amount, v.date, tx.id] },
      ] : [
        { statement: "INSERT INTO transactions(kind,amount,wallet_id,category_id,priority,note,date) VALUES('expense',?,?,?,?,?,?)", values: row },
        { statement: 'INSERT INTO moves(target_id,wallet_id,amount,date,tx_id) VALUES(?,?,?,?,last_insert_rowid())', values: [use, v.wallet_id, -v.amount, v.date] },
      ]))
    }
    const charged = transfer && fee ? [{ kind: 'expense' as const, amount: fee, wallet_id: v.wallet_id, to_wallet_id: null }] : []
    const lack = short(wallets, [next, ...charged], v.id ? [tx, ...charge ? [charge] : []] : [])
    if (lack) return setError(T.app.notEnough(lack.name))
    act(() => transfer || charge ? runAll(transferStatements(next, fee, charge?.category_id ?? null)) : save('transactions', next))
  }
  const del = async () => {
    const lack = short(wallets, [], [tx, ...charge ? [charge] : []])
    if (lack) return setError(T.tx.cantDelete(lack.name))
    if (await ask({ title: T.tx.deleteTitle, body: `${L.kind[tx.kind]} ${rupiah(tx.amount)}${T.common.separator}${day(tx.date, true)}`, action: T.common.delete, danger: true }))
      act(() => remove('transactions', tx.id!), 'transactions' + tx.id)
  }

  // Dompet asal yang pindah ke dompet tujuan menukar keduanya.
  const from = (id: number) => set({ wallet_id: id, to_wallet_id: id === v.to_wallet_id ? v.wallet_id : v.to_wallet_id })
  const sources = use ? wallets.filter(w => w.id === v.wallet_id || savedIn(others, use, w.id) > 0) : wallets
  const text = v.amount ? fmt.format(v.amount) : '0'
  const size = text.length <= 9 ? '' : text.length <= 13 ? ' long' : ' longest'

  return <form className="sheet entry" onSubmit={e => { e.preventDefault(); submit() }}>
    <header>
      <button type="button" className="quiet" onClick={close}>{T.common.cancel}</button>
      <h2>{tx.id ? T.tx.edit : use ? T.tx.useGoal : T.tx.new}</h2>
      {tx.id ? <button type="button" className="quiet danger" disabled={busy} onClick={del}>{T.common.delete}</button> : <span />}
    </header>
    {!use && <Seg options={L.kind} value={v.kind as Kind} onChange={kind => set({ kind, category_id: null })} />}

    <div className="body">
      <output className={`nominal ${v.kind}${v.amount ? '' : ' zero'}${size}`} aria-label={T.tx.amountLabel(`Rp${text}`)} onClick={() => setPicking(false)}>
        <em className="rp">Rp</em>
        {[...text].map((c, i) => <span key={v.amount ? i : 'zero'}>{c}</span>)}
      </output>

      <div className="lines">
        <Line label={transfer ? T.common.from : T.common.wallet}>
          <Chips label={transfer ? T.common.fromWallet : T.common.wallet}>
            {sources.map(w => <Chip key={w.id} on={v.wallet_id === w.id} onClick={() => from(w.id)}>{w.name}</Chip>)}
          </Chips>
        </Line>
        {transfer ? <Line key="to" label={T.common.to}>
          <Chips label={T.common.toWallet}>
            {wallets.filter(w => w.id !== v.wallet_id).map(w => <Chip key={w.id} on={v.to_wallet_id === w.id} onClick={() => set({ to_wallet_id: w.id })}>{w.name}</Chip>)}
          </Chips>
        </Line> : <div className="line" key={v.kind}>
          <CategoryPick data={data} kind={v.kind as 'income' | 'expense'} value={v.category_id} onChange={category_id => set({ category_id })} />
        </div>}
        {transfer && <Line label={T.tx.fee}>
          <input className="note" inputMode="numeric" value={fee ? fmt.format(fee) : ''} placeholder="0" aria-label={T.tx.fee} enterKeyHint="done"
            onChange={e => { setFee(Number(e.target.value.replace(/\D/g, '').slice(0, DIGITS))); setError('') }} onFocus={() => { setTyping(true); setPicking(false) }} onBlur={() => setTyping(false)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
        </Line>}
        {expense && <Line label={T.common.priority}>
          <div className="chips" role="group" aria-label={T.common.priority}>
            {(Object.keys(L.priority) as (keyof typeof L.priority)[]).map(p => <Chip key={p} on={v.priority === p} onClick={() => set({ priority: v.priority === p ? null : p })}>{L.priority[p]}</Chip>)}
          </div>
        </Line>}
        <div className="line">
          <button type="button" className="chip" aria-expanded={picking} aria-label={T.tx.dateLabel(day(v.date, true))} onClick={() => setPicking(!picking)}><Svg d={CALENDAR} />{relDay(v.date)}</button>
          <input ref={note} className="note" value={v.note} maxLength={120} placeholder={T.common.note} aria-label={T.common.note} enterKeyHint="done"
            onChange={e => set({ note: e.target.value })} onFocus={() => { setTyping(true); setPicking(false) }} onBlur={() => setTyping(false)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
        </div>
      </div>
    </div>

    <footer>
      {error && <p className="error" role="alert">{error}</p>}
      {picking ? <Calendar value={v.date} onPick={date => { set({ date }); setPicking(false) }} />
        : !typing && <Keypad value={v.amount} onChange={amount => set({ amount })} />}
      <button className="primary save" disabled={busy}>{T.common.save}</button>
    </footer>
  </form>
}
