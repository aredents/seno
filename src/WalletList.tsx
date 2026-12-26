import { useState } from 'react'
import { savedIn, TYPE, type Data, type Wallet } from '@seno/core'
import { Svg } from './icons'
import { Collapse } from './motion'
import { Row, Rp } from './ui'

type Props = { data: Data; state: (key: string) => 'enter' | 'leave' | undefined; onEdit: (v: Partial<Wallet>) => void }

export function WalletList({ data: { wallets, targets, moves }, state, onEdit }: Props) {
  const [open, setOpen] = useState(0)
  return <>
    <div className="head"><h2>Bisa dipakai</h2><button onClick={() => onEdit({ type: 'cash' })}>Tambah</button></div>
    <div className="list">{wallets.map(w => <div key={w.id} className="wallet">
      <Row state={state('wallets' + w.id)} title={w.name} sub={TYPE[w.type]} value={<Rp n={w.balance - w.saved} />} onClick={() => onEdit(w)} />
      {w.saved > 0 && <>
        <button className="chev" aria-label={`Rincian ${w.name}`} aria-expanded={open === w.id} onClick={() => setOpen(open === w.id ? 0 : w.id)}><Svg d="M9 6l6 6-6 6" /></button>
        <Collapse open={open === w.id}><dl>
          <dt>Bisa dipakai</dt><dd><Rp n={w.balance - w.saved} /></dd>
          {targets.map(t => [t, savedIn(moves, t.id, w.id)] as const).filter(([, n]) => n).map(([t, n]) => [<dt key={'t' + t.id}>{t.name}</dt>, <dd key={'d' + t.id}><Rp n={n} /></dd>])}
          <dt>Total dompet</dt><dd><Rp n={w.balance} /></dd>
        </dl></Collapse>
      </>}
    </div>)}</div>
  </>
}
