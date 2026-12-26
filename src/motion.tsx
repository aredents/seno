import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useBack } from './back'

// Bottom sheet: close() memutar animasi keluar dulu, baru onClosed.
export function Sheet({ onClosed, children }: { onClosed: () => void; children: (close: () => void) => ReactNode }) {
  const [out, setOut] = useState(false)
  const close = () => setOut(true)
  useBack(!out, close)
  return <div className={out ? 'scrim out' : 'scrim'} onClick={e => e.target === e.currentTarget && close()}
    onAnimationEnd={e => { if (out && e.target === e.currentTarget) onClosed() }}>
    {children(close)}
  </div>
}

export const Collapse = ({ open, children }: { open: boolean; children: ReactNode }) =>
  <div className={open ? 'collapse open' : 'collapse'} inert={!open}><div>{children}</div></div>

// Angka berjalan dari nilai lama ke nilai baru.
export function useRolling(target: number) {
  const [shown, setShown] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    const from = current.current
    if (from === target) return
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500
    const start = performance.now()
    let id = requestAnimationFrame(function step(now) {
      const p = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
      current.current = Math.round(from + (target - from) * (1 - (1 - p) ** 4))
      setShown(current.current)
      if (p < 1) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [target])
  return shown
}
