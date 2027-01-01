// Pengaturan: menu pendek, grid kategori, dan halaman Tentang.
import { Capacitor } from '@capacitor/core'
import { libs, version } from 'virtual:about'
import { clock, lang, LANGS, type Data, type Lang } from '@seno/core'
import { T } from './i18n'
import type { Category } from './db'
import { Icon, iconOf, Svg } from './icons'
import { Door } from './More'
import { LockDoor } from './device'
import { loadPrefs } from './notify'
import { Update } from './Update'

const SETTINGS = ['wallets', 'categories', 'reminders', 'data', 'language', 'about'] as const
export type Setting = typeof SETTINGS[number]

export function SettingsMenu({ data, open }: { data: Data; open: (s: Setting) => void }) {
  const prefs = loadPrefs()
  const count = (kind: Category['kind']) => data.categories.filter(c => c.kind === kind).length
  const reminders = [prefs.evening.on && T.settings.evening(clock(prefs.evening.at)), prefs.morning.on && T.settings.morning(clock(prefs.morning.at)), prefs.due.on && T.settings.due(clock(prefs.due.at))].filter(Boolean).join(T.common.separator)
  const info: Record<Setting, string> = {
    wallets: T.settings.wallets(data.wallets.length),
    categories: T.settings.categories(count('expense'), count('income')),
    reminders: reminders || T.settings.off,
    data: T.settings.data,
    language: LANGS[lang],
    about: T.settings.version(version),
  }
  const settings = SETTINGS.filter(k => k !== 'reminders' || Capacitor.isNativePlatform())
  return <div>{settings.map(k => <Door key={k} title={T.settings.pages[k]} info={info[k]} onClick={() => open(k)} />)}<LockDoor /></div>
}

// Nama bahasa ditulis dalam bahasanya sendiri, supaya bisa ditemukan walau sedang salah pilih.
export function Languages({ onPick }: { onPick: (l: Lang) => void }) {
  return <div className="list">
    {(Object.keys(LANGS) as Lang[]).map(k => <button type="button" key={k} className="row" lang={k} aria-pressed={k === lang} onClick={() => onPick(k)}>
      <span><b>{LANGS[k]}</b></span>{k === lang && <span><Svg d="M5 12.5l4.5 4.5L19 7.5" /></span>}
    </button>)}
  </div>
}

// Dipakai Pengaturan (dengan Tambah) dan pemilih kategori (dengan `on` sebagai pilihan sekarang).
export function CategoryGrid({ items, on, state, onPick, onAdd }: { items: Category[]; on?: number | null; state?: (key: string) => 'enter' | 'leave' | undefined; onPick: (c: Category) => void; onAdd?: () => void }) {
  return <div className="cats">
    {items.map(c => <button type="button" key={c.id} className={state?.('categories' + c.id)} aria-pressed={on === undefined ? undefined : on === c.id} onClick={() => onPick(c)}><Icon id={iconOf(c)} /><span>{c.name}</span></button>)}
    {onAdd && <button type="button" className="add" onClick={onAdd}><Svg d="M12 5v14M5 12h14" /><span>{T.common.add}</span></button>}
  </div>
}

// AndroidX tidak ada di node_modules, jadi ditulis di sini. SQLCipher sudah ada di `libs`.
const NATIVE = [['AndroidX', 'Apache-2.0, The Android Open Source Project']]

export function About() {
  return <div className="about">
    <h2>Seno</h2>
    <small>{T.settings.version(version)}</small>
    <p>{T.about.tagline}</p>
    <Update />

    <div className="head"><h2>{T.about.storageTitle}</h2></div>
    {T.about.storage.map(p => <p key={p}>{p}</p>)}

    <div className="head"><h2>{T.about.licenses}</h2></div>
    <div className="libs">
      {libs.map(l => <details key={l.name}><summary><span>{l.name}</span><small>{l.version}, {l.license}</small></summary><pre>{l.text}</pre></details>)}
      {NATIVE.map(([name, note]) => <div key={name}><span>{name}</span><small>{note}</small></div>)}
    </div>
  </div>
}
