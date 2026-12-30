import { useState, type ReactNode } from 'react'
import { useBack } from './back'

// Bottom sheet: close() memutar animasi keluar dulu, baru onClosed.
export function Sheet({ onClosed, children }: { onClosed: () => void; children: (close: () => void) => ReactNode }) {
  const [out, setOut] = useState(false)
  const close = () => setOut(true)
  useBack(!out, close)
  return <div className={out ? 'scrim out' : 'scrim'} role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && close()}
    onAnimationEnd={e => { if (out && e.target === e.currentTarget) onClosed() }}>
    {children(close)}
  </div>
}

export const Collapse = ({ open, children }: { open: boolean; children: ReactNode }) =>
  <div className={open ? 'collapse open' : 'collapse'} inert={!open}><div>{children}</div></div>
