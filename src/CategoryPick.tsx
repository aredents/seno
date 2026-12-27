// Pilih kategori: 5 tersering di satu baris, semuanya lewat "Semua" dengan grid yang sama seperti Pengaturan.
import { T } from './i18n'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { frequent, type Data } from '@seno/core'
import type { Category } from './db'
import { Icon, iconOf } from './icons'
import { Sheet } from './motion'
import { CategoryGrid } from './Settings'
import { Chip, Chips } from './ui'

export function CategoryPick({ data, kind, value, onChange }: { data: Data; kind: Category['kind']; value: number | null; onChange: (id: number | null) => void }) {
  // Pilihan awal atau dari grid tetap tampil di baris walau bukan yang tersering.
  const [kept, setKept] = useState(value)
  const [open, setOpen] = useState(false)
  const [picks, setPicks] = useState(0)
  const items = data.categories.filter(c => c.kind === kind)
  const shown = frequent(items, data.txs, kept)

  return <div className="catpick">
    {/* Dipasang ulang setelah memilih dari grid supaya chip terpilih ditarik ke tengah. */}
    <Chips key={picks} label={T.common.category}>
      {shown.map(c => <Chip key={c.id} on={value === c.id} onClick={() => onChange(value === c.id ? null : c.id)}><Icon id={iconOf(c)} />{c.name}</Chip>)}
    </Chips>
    {items.length > shown.length && <button type="button" className="chip" aria-haspopup="dialog" aria-label={T.editor.allCategories}
      onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setOpen(true) }}>{T.common.all}</button>}
    {open && createPortal(<Sheet onClosed={() => setOpen(false)}>{close => <div className="sheet">
      <header><button type="button" className="quiet" onClick={close}>{T.common.cancel}</button><h2>{T.common.category}</h2><span /></header>
      <CategoryGrid items={items} on={value} onPick={c => { onChange(c.id); setKept(c.id); setPicks(n => n + 1); close() }} />
    </div>}</Sheet>, document.body)}
  </div>
}
