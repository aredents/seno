// Form catat transaksi: nominal besar, isian berbaris, keypad sendiri.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useBack } from './back'
import { CategoryPick } from './CategoryPick'
import { ask } from './confirm'
import { KIND, PRIO, savedIn, short, type Data } from './data'
import { Calendar, day, relDay } from './date'
import { remove, runAll, save, type Kind, type Tx } from './db'
import { Svg } from './icons'
import { Chip, Chips, fmt, rupiah, Seg, today } from './ui'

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
    <button type="button" aria-label="Hapus angka"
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
      else if (open) { open = false; note.current?.blur() }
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
    if (!v.amount) return setError('Isi nominal')
    if (transfer && (!v.to_wallet_id || v.to_wallet_id === v.wallet_id)) return setError('Pilih dompet tujuan')
    const next = { ...v, to_wallet_id: transfer ? v.to_wallet_id : null,
      category_id: transfer ? null : v.category_id, priority: expense ? v.priority : null, note: v.note.trim() }
    if (use) {
      const held = savedIn(moves, use, v.wallet_id)
      if (v.amount > held) return setError(`Dana target di dompet ini ${rupiah(held)}`)
      return act(() => runAll([
        { statement: 'INSERT INTO moves(target_id,wallet_id,amount,date) VALUES(?,?,?,?)', values: [use, v.wallet_id, -v.amount, v.date] },
        { statement: 'INSERT INTO transactions(kind,amount,wallet_id,category_id,priority,note,date) VALUES(?,?,?,?,?,?,?)', values: ['expense', v.amount, v.wallet_id, next.category_id, next.priority, next.note, v.date] },
      ]))
    }
    const lack = short(wallets, [next], v.id ? [tx] : [])
    if (lack) return setError(`Saldo bisa dipakai di ${lack.name} tidak cukup`)
    act(() => save('transactions', next))
  }
  const del = async () => {
    const lack = short(wallets, [], [tx])
    if (lack) return setError(`Tidak bisa dihapus, saldo bisa dipakai di ${lack.name} akan minus`)
    if (await ask({ title: 'Hapus transaksi?', body: `${KIND[tx.kind]} ${rupiah(tx.amount)}, ${day(tx.date, true)}`, action: 'Hapus', danger: true }))
      act(() => remove('transactions', tx.id!), 'transactions' + tx.id)
  }

  // Dompet asal yang pindah ke dompet tujuan menukar keduanya.
  const from = (id: number) => set({ wallet_id: id, to_wallet_id: id === v.to_wallet_id ? v.wallet_id : v.to_wallet_id })
  const sources = use ? wallets.filter(w => w.id === v.wallet_id || savedIn(moves, use, w.id) > 0) : wallets
  const text = v.amount ? fmt.format(v.amount) : '0'
  const size = text.length <= 9 ? '' : text.length <= 13 ? ' long' : ' longest'

  return <form className="sheet entry" onSubmit={e => { e.preventDefault(); submit() }}>
    <header>
      <button type="button" className="quiet" onClick={close}>Batal</button>
      <h2>{use ? 'Pakai target' : tx.id ? 'Ubah transaksi' : 'Catat'}</h2>
      {tx.id ? <button type="button" className="quiet danger" disabled={busy} onClick={del}>Hapus</button> : <span />}
    </header>
    {!use && <Seg options={KIND} value={v.kind as Kind} onChange={kind => set({ kind, category_id: null })} />}

    <div className="body">
      <output className={`nominal ${v.kind}${v.amount ? '' : ' zero'}${size}`} aria-label={`Nominal Rp${text}`} onClick={() => setPicking(false)}>
        <em className="rp">Rp</em>
        {[...text].map((c, i) => <span key={v.amount ? i : 'zero'}>{c}</span>)}
      </output>

      <div className="lines">
        <Line label={transfer ? 'Dari' : 'Dompet'}>
          <Chips label={transfer ? 'Dari dompet' : 'Dompet'}>
            {sources.map(w => <Chip key={w.id} on={v.wallet_id === w.id} onClick={() => from(w.id)}>{w.name}</Chip>)}
          </Chips>
        </Line>
        {transfer ? <Line key="to" label="Ke">
          <Chips label="Ke dompet">
            {wallets.filter(w => w.id !== v.wallet_id).map(w => <Chip key={w.id} on={v.to_wallet_id === w.id} onClick={() => set({ to_wallet_id: w.id })}>{w.name}</Chip>)}
          </Chips>
        </Line> : <div className="line" key={v.kind}>
          <CategoryPick data={data} kind={v.kind as 'income' | 'expense'} value={v.category_id} onChange={category_id => set({ category_id })} />
        </div>}
        {expense && <Line label="Prioritas">
          <div className="chips" role="group" aria-label="Prioritas">
            {(Object.keys(PRIO) as (keyof typeof PRIO)[]).map(p => <Chip key={p} on={v.priority === p} onClick={() => set({ priority: v.priority === p ? null : p })}>{PRIO[p]}</Chip>)}
          </div>
        </Line>}
        <div className="line">
          <button type="button" className="chip" aria-expanded={picking} aria-label={`Tanggal ${day(v.date, true)}`} onClick={() => setPicking(!picking)}><Svg d={CALENDAR} />{relDay(v.date)}</button>
          <input ref={note} className="note" value={v.note} maxLength={120} placeholder="Catatan" aria-label="Catatan" enterKeyHint="done"
            onChange={e => set({ note: e.target.value })} onFocus={() => { setTyping(true); setPicking(false) }} onBlur={() => setTyping(false)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
        </div>
      </div>
    </div>

    <footer>
      {error && <p className="error" role="alert">{error}</p>}
      {picking ? <Calendar value={v.date} onPick={date => { set({ date }); setPicking(false) }} />
        : !typing && <Keypad value={v.amount} onChange={amount => set({ amount })} />}
      <button className="primary save" disabled={busy}>Simpan</button>
    </footer>
  </form>
}
