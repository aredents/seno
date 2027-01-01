// Tombol atau geser kembali Android: tutup lapisan teratas. Kalau sudah di Beranda, dua kali untuk keluar.
import { App } from '@capacitor/app'
import { useEffect, useRef } from 'react'

const layers: (() => void)[] = []
let armed = 0
export const gate = { locked: false }

// Selama `active`, kembali memanggil `close`. Yang aktif paling akhir ditutup lebih dulu.
export function useBack(active: boolean, close: () => void) {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!active) return
    const layer = () => latest.current()
    layers.push(layer)
    return () => { layers.splice(layers.indexOf(layer), 1) }
  }, [active])
}

export const listenBack = (warn: () => void) => App.addListener('backButton', () => {
  if (gate.locked) { App.minimizeApp(); return }
  const top = layers.at(-1)
  if (top) { armed = 0; top() }
  else if (Date.now() - armed < 2000) App.exitApp()
  else { armed = Date.now(); warn() }
})
