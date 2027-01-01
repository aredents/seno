// Baris tombol shortcut di Beranda: sekali tap tercatat.
import type { Data } from '@seno/core'
import type { Rule } from './db'
import { T } from './i18n'
import { Icon, iconOf, Svg } from './icons'
import { ruleName } from './Rules'
import { rupiah } from './ui'

type Props = { data: Data; items: Rule[]; onTap: (r: Rule) => void; onAdd: () => void }

export const Shortcuts = ({ data, items, onTap, onAdd }: Props) =>
  <div className="shortcuts">
    {items.map(r => <button type="button" key={r.id} aria-label={`${ruleName(r, data)}, ${rupiah(r.amount)}`} onClick={() => onTap(r)}>
      <i><Icon id={r.kind === 'transfer' ? 'swap' : iconOf(data.categories.find(c => c.id === r.category_id))} /></i>
      <span>{ruleName(r, data)}</span>
    </button>)}
    <button type="button" className="add" aria-label={T.home.addShortcut} onClick={onAdd}><i><Svg d="M12 5v14M5 12h14" /></i><span>{T.common.add}</span></button>
  </div>
