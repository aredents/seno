// Kunci aplikasi dan pintasan ikon (DevicePlugin.java). Hanya di Android.
import { App as Native } from '@capacitor/app'
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { lang, type Lang } from '@seno/core'
import { gate } from './back'
import { Door } from './More'

const Device = registerPlugin<{
  unlock(o: { title: string }): Promise<{ ok: boolean; none: boolean }>
  privacy(o: { on: boolean }): Promise<void>
  shortcut(o: { label: string }): Promise<void>
  addListener(e: 'add', run: () => void): Promise<PluginListenerHandle>
}>('Device')

const TEXT: Record<Lang, Record<'title' | 'on' | 'off' | 'open' | 'none' | 'add', string>> = {
  en: { title: 'App lock', on: 'On, fingerprint or phone PIN', off: 'Off', open: 'Unlock', none: 'Set up a screen lock on your phone first', add: 'Add expense' },
  id: { title: 'Kunci aplikasi', on: 'Aktif, sidik jari atau PIN HP', off: 'Mati', open: 'Buka kunci', none: 'Pasang kunci layar di HP dulu', add: 'Catat pengeluaran' },
  ja: { title: 'アプリロック', on: 'オン（指紋またはPIN）', off: 'オフ', open: 'ロック解除', none: '先に端末の画面ロックを設定してください', add: '支出を記録' },
}

const native = Capacitor.isNativePlatform()
const KEY = 'seno.lock'
const GRACE = 30_000 // pindah aplikasi sebentar (mis. pilih file) tidak mengunci lagi
const enabled = () => { try { return native && localStorage.getItem(KEY) === '1' } catch { return false } }
const store = (on: boolean) => { localStorage.setItem(KEY, on ? '1' : '0'); Device.privacy({ on }) }
const ask = () => Device.unlock({ title: TEXT[lang].title }).catch(() => ({ ok: false, none: false }))

export function onAddShortcut(run: () => void) {
  const listener = native ? Device.addListener('add', run) : undefined
  return () => { listener?.then(l => l.remove()) }
}
export const nameShortcut = () => { if (native) Device.shortcut({ label: TEXT[lang].add }) }

export function Gate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(enabled)
  const busy = useRef(false)
  const away = useRef(0)
  gate.locked = locked
  const unlock = async () => {
    if (busy.current) return
    busy.current = true
    const r = await ask()
    busy.current = false
    // Kunci layar HP sudah dihapus: matikan supaya pemilik tidak terkunci selamanya.
    if (r.none) store(false)
    if (r.ok || r.none) { away.current = 0; setLocked(false) }
  }
  useEffect(() => {
    if (!native) return
    Device.privacy({ on: enabled() })
    const listener = Native.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) away.current ||= Date.now()
      else {
        if (enabled() && away.current && Date.now() - away.current > GRACE) setLocked(true)
        away.current = 0
      }
    })
    return () => { listener.then(l => l.remove()) }
  }, [])
  useEffect(() => { if (locked) { (document.activeElement as HTMLElement | null)?.blur(); unlock() } }, [locked])
  return <>
    <div style={{ display: 'contents' }} inert={locked}>{children}</div>
    {locked && <div className="lock" role="dialog" aria-modal="true"><h2>Seno</h2><button type="button" onClick={unlock}>{TEXT[lang].open}</button></div>}
  </>
}

// Baris di Pengaturan. Menyalakan maupun mematikan harus lolos kunci HP dulu.
export function LockDoor() {
  const [on, setOn] = useState(enabled)
  const [none, setNone] = useState(false)
  if (!native) return null
  const toggle = async () => {
    const r = await ask()
    setNone(r.none)
    if (r.ok) { store(!on); setOn(!on) }
  }
  return <Door title={TEXT[lang].title} info={TEXT[lang][none ? 'none' : on ? 'on' : 'off']} onClick={toggle} />
}
