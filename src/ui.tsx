import { T } from './i18n'
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Icon, Svg } from './icons'

export const fmt = new Intl.NumberFormat('id-ID')
export const today = () => new Date().toLocaleDateString('sv')
// Teks biasa untuk pesan dan konfirmasi.
export const rupiah = (n: number) => 'Rp' + fmt.format(n)
// Sembunyikan saldo: hanya bagian yang dibungkus <Mask.Provider> yang tertutup.
export const Mask = createContext(false)
export const loadHidden = () => localStorage.getItem('seno.hide') === '1'
export const storeHidden = (on: boolean) => localStorage.setItem('seno.hide', on ? '1' : '0')
const DOTS = '••••••'

// Untuk tampilan: "Rp" kecil dan redup di depan angka.
export const Rp = ({ n, sign = '' }: { n: number; sign?: string }) => {
  const hide = useContext(Mask)
  return <>{hide ? '' : sign}<em className="rp">Rp</em>{hide ? DOTS : fmt.format(n)}</>
}

// Satu gulungan slot: angka acak berputar cepat lalu mendarat di `c`. Makin ke kanan makin lama berhenti.
function Digit({ c, n, order, spin }: { c: string; n: number; order: number; spin: boolean }) {
  const strip = useRef<HTMLSpanElement>(null)
  const reel = useMemo(() => [c, ...Array.from({ length: 9 + order * 2 }, () => String(Math.floor(Math.random() * 10)))], [c, n])
  useLayoutEffect(() => {
    if (!spin || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const run = strip.current!.animate([{ transform: `translateY(-${(reel.length - 1) * 100}%)` }, { transform: 'translateY(0)' }],
      { duration: 320 + order * 80, easing: 'cubic-bezier(.25,.6,.3,1)' })
    return () => run.cancel()
  }, [reel])
  return <span className="digit">
    <span>{c}</span>
    <span aria-hidden="true"><span ref={strip}>{reel.map((d, i) => <span key={i}>{d}</span>)}</span></span>
  </span>
}

// Nominal ala mesin slot. Tidak berputar saat pertama tampil, atau selama `still` (grafik sedang digeser).
export function Roll({ n, sign = '', still }: { n: number; sign?: string; still?: boolean }) {
  const hide = useContext(Mask)
  const first = useRef(n), moved = useRef(false)
  if (n !== first.current) moved.current = true
  if (hide) return <><em className="rp">Rp</em>{DOTS}</>
  const chars = [...fmt.format(n)]
  let order = 0
  return <><span className="sr">{sign}Rp {fmt.format(n)}</span><span aria-hidden="true">{sign}<em className="rp">Rp</em>{chars.map((c, i) => {
    // Kunci dihitung dari kanan supaya satuan tetap satuan saat panjang angka berubah.
    const pos = chars.length - i
    return c < '0' || c > '9' ? <span key={'s' + pos}>{c}</span> : <Digit key={pos} c={c} n={n} order={Math.min(order++, 8)} spin={moved.current && !still} />
  })}</span></>
}

// Pil dengan penanda yang bergeser, sama seperti nav.
export function Seg<K extends string>({ options, value, onChange }: { options: Record<K, string>; value: K; onChange: (k: K) => void }) {
  const keys = Object.keys(options) as K[]
  return <div className="seg" style={{ '--n': keys.length, '--i': keys.indexOf(value) } as CSSProperties}>{keys.map(k =>
    <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>{options[k]}</button>)}</div>
}

export const share = (n: number, of: number) => Math.min(100, n / of * 100)
// Baris progres: nama dan keterangan, bar tipis, "terisi dari total". Dipakai Beranda, Budget, dan Target.
export const Meter = ({ title, aside, held, of, note, tone, state, onClick }: { title: string; aside: ReactNode; held: number; of: number; note?: string; tone?: string; state?: 'enter' | 'leave'; onClick: () => void }) =>
  <button type="button" className={['meter', tone, state].filter(Boolean).join(' ')} onClick={onClick}>
    <span><span>{title}</span><span className="aside">{aside}</span></span>
    <div className="bar"><i style={{ width: `${share(held, of)}%` }} /></div>
    <small><span>{T.target.progress(fmt.format(held), fmt.format(of))}</span>{note && <span>{note}</span>}</small>
  </button>
export const Row = ({ title, sub, value, tone, disabled, state, onClick, icon }: { icon?: string; title: string; sub?: ReactNode; value?: ReactNode; tone?: string; disabled?: boolean; state?: 'enter' | 'leave'; onClick: () => void }) =>
  <button type="button" className={state ? `row ${state}` : 'row'} disabled={disabled} onClick={onClick}><span className="lead">{icon && <Icon id={icon} />}<span><b>{title}</b>{sub && <small>{sub}</small>}</span></span>{value ? <span className={tone}>{value}</span> : <span className="end"><Svg d="M9 6l6 6-6 6" /></span>}</button>

export const Money = ({ value, onChange, auto }: { value: number; onChange: (n: number) => void; auto?: boolean }) => {
  const text = value ? fmt.format(value) : ''
  return <span className="amountbox"><em className="rp">Rp</em>
    <input className={text.length > 11 ? 'money long' : 'money'} inputMode="numeric" placeholder="0" autoFocus={auto} value={text} style={{ width: `${Math.max(1, text.length) + .3}ch` }}
      onChange={e => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 13)))} />
  </span>
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label><span>{label}</span>{children}</label>

// Satu baris chip yang bisa digeser. Chip terpilih ditarik ke tengah saat pertama tampil.
export function Chips({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current!, on = el.querySelector<HTMLElement>('[aria-pressed=true]')
    if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
  }, [])
  return <div className="chips" ref={row} role="group" aria-label={label}>{children}</div>
}

export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) =>
  <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>

// Kerangka sheet isian: judul di tengah, Hapus di kanan, Simpan lebar di bawah.
export function SheetForm({ title, close, onSubmit, onDelete, busy, error, action = T.common.save, children }: { title: string; close: () => void; onSubmit: () => void; onDelete?: () => void; busy: boolean; error: string; action?: string; children: ReactNode }) {
  return <form className="sheet" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>
    <header>
      <button type="button" className="quiet" onClick={close}>{T.common.cancel}</button>
      <h2>{title}</h2>
      {onDelete ? <button type="button" className="quiet danger" disabled={busy} onClick={onDelete}>{T.common.delete}</button> : <span />}
    </header>
    {children}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary save" disabled={busy}>{action}</button>
  </form>
}
