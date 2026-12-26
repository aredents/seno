// Garis saldo ala grafik kripto, dipakai Beranda dan Grafik. Bisa digeser dengan jari kalau onScrub diisi.
import type { PointerEvent } from 'react'

type Props = { values: number[]; label: string; height?: number; at?: number; onScrub?: (i: number | undefined) => void }

export function Plot({ values, label, height = 86, at, onScrub }: Props) {
  const n = values.length
  const low = Math.min(...values), high = Math.max(...values)
  const x = (i: number) => i / (n - 1) * 300
  const y = (v: number) => high === low ? height / 2 : height - 8 - (v - low) / (high - low) * (height - 16)
  const dot = Math.min(at ?? n - 1, n - 1)

  const scrub = onScrub && ((e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    onScrub(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * (n - 1)))
  })
  const reset = onScrub && (() => onScrub(undefined))

  return <div className={onScrub ? 'trend scrub' : 'trend'} style={{ height }} role="img" aria-label={label}
    onPointerDown={scrub} onPointerMove={scrub} onPointerUp={reset} onPointerCancel={reset} onPointerLeave={reset}>
    <svg className="wipe" viewBox={`0 0 300 ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('')} />
      {at !== undefined && <path className="cursor" d={`M${x(dot)},0V${height}`} />}
    </svg>
    <i style={{ left: `${x(dot) / 3}%`, top: `${y(values[dot]!) / height * 100}%` }} />
  </div>
}
