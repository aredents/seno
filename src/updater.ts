// Status pembaruan, dipakai bersama kartu Beranda dan halaman Tentang. Unduhan jalan terus walau pindah layar.
// Aturannya ada di engine (update.ts); unduh dan pasang di UpdatePlugin.java.
import { App } from '@capacitor/app'
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useSyncExternalStore } from 'react'
import { repo, version } from 'virtual:about'
import { checkDue, isNewer, parseRelease, snooze, type UpdateMemo } from '@seno/core'
import { today } from './ui'

const Update = registerPlugin<{
  install(o: { repo: string; version: string }): Promise<{ status: 'permission' | 'installer' }>
  addListener(e: 'progress', run: (p: { percent: number }) => void): Promise<PluginListenerHandle>
}>('Update')

export const native = Capacitor.isNativePlatform()
export type Failed = 'DOWNLOAD' | 'CHECKSUM' | 'PACKAGE' | 'FAILED'
export type Install =
  | { step: 'idle' | 'permission' | 'ready' }
  | { step: 'loading'; percent: number }
  | { step: 'failed'; code: Failed }

const KEY = 'pembaruan'
function load(): UpdateMemo {
  try { return { auto: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { auto: true } }
}

let state = {
  memo: load(),
  current: version,
  dev: false, // Seno Dev: rilis apa pun ditawarkan, supaya alurnya bisa diuji
  check: 'idle' as 'idle' | 'busy' | 'latest' | 'fail',
  install: { step: 'idle' } as Install,
}
const listeners = new Set<() => void>()
const set = (part: Partial<typeof state>) => {
  state = { ...state, ...part }
  listeners.forEach(run => run())
}
const remember = (memo: UpdateMemo) => {
  try { localStorage.setItem(KEY, JSON.stringify(memo)) } catch { /* penuh: cukup di memori */ }
  set({ memo })
}

export const useUpdate = () => useSyncExternalStore(run => { listeners.add(run); return () => listeners.delete(run) }, () => state)

export async function check(manual: boolean) {
  if (!repo || state.check === 'busy') return
  set({ check: 'busy' })
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { signal: AbortSignal.timeout(10_000) })
    // Server menjawab: hari ini sudah dicek, walau jawabannya penolakan. Tanpa jaringan dicoba lagi nanti.
    remember({ ...state.memo, checked: today() })
    if (!r.ok) throw new Error(String(r.status))
    const found = parseRelease(await r.json())
    if (!found) throw new Error('release')
    // Diketuk sendiri berarti ingin melihatnya, jadi tundaan dihapus.
    remember({ ...state.memo, found, later: manual ? undefined : state.memo.later })
    const same = found.version === state.memo.found?.version
    set({ check: isNewer(found.version, state.current) ? 'idle' : 'latest', install: same ? state.install : { step: 'idle' } })
  } catch { set({ check: manual ? 'fail' : 'idle' }) }
}

const autoCheck = () => { if (checkDue(state.memo, today())) check(false) }

// Dipasang sekali di App: cek saat dibuka dan saat kembali ke depan. Web selalu versi terbaru.
export function startUpdates() {
  if (!native) return () => {}
  App.getInfo()
    .then(info => { if (info.id.endsWith('.dev')) set({ dev: true, current: '0.0.0' }) })
    .catch(() => {})
    .finally(autoCheck)
  const listener = App.addListener('appStateChange', ({ isActive }) => { if (isActive) autoCheck() })
  return () => { listener.then(l => l.remove()) }
}

export const later = () => remember(snooze(state.memo, today()))
export const setAuto = (auto: boolean) => { remember({ ...state.memo, auto }); if (auto) autoCheck() }

export async function install(release: string) {
  if (state.install.step === 'loading') return
  set({ install: { step: 'loading', percent: 0 } })
  let listener: PluginListenerHandle | undefined
  try {
    listener = await Update.addListener('progress', ({ percent }) => {
      if (state.install.step === 'loading') set({ install: { step: 'loading', percent } })
    })
    const { status } = await Update.install({ repo, version: release })
    set({ install: { step: status === 'permission' ? 'permission' : 'ready' } })
  } catch (e: any) {
    const code: Failed = ['DOWNLOAD', 'CHECKSUM', 'PACKAGE'].includes(e?.code) ? e.code : 'FAILED'
    set({ install: { step: 'failed', code } })
  }
  listener?.remove()
}
