// Pengaturan: menu pendek, grid kategori, dan halaman Tentang.
import { libs, version } from 'virtual:about'
import type { Data } from '@seno/core'
import type { Category } from './db'
import { Icon, iconOf, Svg } from './icons'
import { Door } from './More'
import { loadPrefs } from './notify'
import { clock } from '@seno/core'

export const SETTINGS = { wallets: 'Dompet', categories: 'Kategori', reminders: 'Pengingat', data: 'Data', about: 'Tentang' } as const
export type Setting = keyof typeof SETTINGS

export function SettingsMenu({ data, open }: { data: Data; open: (s: Setting) => void }) {
  const prefs = loadPrefs()
  const count = (kind: Category['kind']) => data.categories.filter(c => c.kind === kind).length
  const reminders = [prefs.evening.on && `Malam ${clock(prefs.evening.at)}`, prefs.morning.on && `Pagi ${clock(prefs.morning.at)}`].filter(Boolean).join(', ')
  const info: Record<Setting, string> = {
    wallets: `${data.wallets.length} dompet`,
    categories: `${count('expense')} keluar, ${count('income')} masuk`,
    reminders: reminders || 'Mati',
    data: 'Excel dan backup',
    about: `Versi ${version}`,
  }
  return <div>{(Object.keys(SETTINGS) as Setting[]).map(k => <Door key={k} title={SETTINGS[k]} info={info[k]} onClick={() => open(k)} />)}</div>
}

// Dipakai Pengaturan (dengan Tambah) dan pemilih kategori (dengan `on` sebagai pilihan sekarang).
export function CategoryGrid({ items, on, state, onPick, onAdd }: { items: Category[]; on?: number | null; state?: (key: string) => 'enter' | 'leave' | undefined; onPick: (c: Category) => void; onAdd?: () => void }) {
  return <div className="cats">
    {items.map(c => <button type="button" key={c.id} className={state?.('categories' + c.id)} aria-pressed={on === undefined ? undefined : on === c.id} onClick={() => onPick(c)}><Icon id={iconOf(c)} /><span>{c.name}</span></button>)}
    {onAdd && <button type="button" className="add" onClick={onAdd}><Svg d="M12 5v14M5 12h14" /><span>Tambah</span></button>}
  </div>
}

// Pustaka bawaan Android tidak ada di node_modules, jadi ditulis di sini.
const NATIVE = [['SQLCipher for Android', 'BSD-3-Clause, Copyright (c) Zetetic LLC'], ['AndroidX', 'Apache-2.0, The Android Open Source Project']]

export function About() {
  return <div className="about">
    <h2>Seno</h2>
    <small>Versi {version}</small>
    <p>Pencatat keuangan pribadi: dompet, transaksi, budget, target, dan utang piutang.</p>

    <div className="head"><h2>Penyimpanan data</h2></div>
    <p>Data disimpan di HP ini, tanpa akun. Seno tidak mengirimnya ke server mana pun.</p>
    <p>Cadangan bawaan Android aktif. Kalau pencadangan HP dinyalakan, data Seno bisa ikut tersalin ke akun Google atau ke HP baru.</p>
    <p>Database, file backup, dan file Excel tidak dienkripsi oleh Seno. Siapa pun yang memegang filenya bisa membacanya.</p>
    <p>Menghapus aplikasi menghapus data di HP. Simpan Backup JSON sendiri secara berkala.</p>

    <div className="head"><h2>Lisensi pustaka</h2></div>
    <div className="libs">
      {libs.map(l => <details key={l.name}><summary><span>{l.name}</span><small>{l.version}, {l.license}</small></summary><pre>{l.text}</pre></details>)}
      {NATIVE.map(([name, note]) => <div key={name}><span>{name}</span><small>{note}</small></div>)}
    </div>
  </div>
}
