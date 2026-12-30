import { T } from './i18n'
import { useEffect, useRef, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Icon, Svg } from './icons'

export const fmt = new Intl.NumberFormat('id-ID')
export const today = () => new Date().toLocaleDateString('sv')
// Teks biasa untuk pesan dan konfirmasi.
export const rupiah = (n: number) => 'Rp' + fmt.format(n)
// Untuk tampilan: "Rp" kecil dan redup di depan angka.
export const Rp = ({ n, sign = '' }: { n: number; sign?: string }) => <>{sign}<em className="rp">Rp</em>{fmt.format(n)}</>

// Nominal bergulir per digit ala mesin gacha: naik kalau digit membesar, turun kalau mengecil.
// Kunci dihitung dari kanan supaya satuan tetap satuan saat panjang angka berubah.
export function Roll({ n, sign = '' }: { n: number; sign?: string }) {
  const chars = [...fmt.format(n)]
  return <><span className="sr">{sign}Rp {fmt.format(n)}</span><span aria-hidden="true">{sign}<em className="rp">Rp</em>{chars.map((c, i) => {
    const pos = chars.length - i
    return c < '0' || c > '9' ? <span key={'s' + pos}>{c}</span> : <span className="digit" key={pos}>
      <span>{c}</span>
      <span aria-hidden="true"><span style={{ transform: `translateY(${-Number(c) * 100}%)`, transitionDelay: `${Math.min(pos, 8) * 25}ms` }}>
        {[...'0123456789'].map(d => <span key={d}>{d}</span>)}
      </span></span>
    </span>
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
