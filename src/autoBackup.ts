// Backup otomatis: folder pilihan, kapan menulis, dan statusnya untuk layar.
// Aturannya ada di engine (autobackup.ts). Pilihannya milik HP ini, jadi tidak ikut backup.
import { App } from '@capacitor/app'
import { useSyncExternalStore } from 'react'
import { autoBackup, type Data } from '@seno/core'
import { markBackup } from './backupState'
import { Files } from './files'

export type Auto = { folder?: { uri: string; name: string }; file?: string; mark?: string; at?: string; failed?: boolean }

const KEY = 'seno.auto'
const WAIT = 1500 // beberapa perubahan beruntun cukup ditulis sekali

function load(): Auto {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}
let state = load()
const listeners = new Set<() => void>()
const replace = (next: Auto) => {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* penuh: cukup di memori */ }
  listeners.forEach(run => run())
}
export const useAutoBackup = () => useSyncExternalStore(run => { listeners.add(run); return () => listeners.delete(run) }, () => state)

let latest: Data | undefined
let timer = 0
let queue = Promise.resolve()

async function run() {
  const uri = state.folder?.uri, data = latest
  if (!uri || !data) return
  // Folder diganti atau dimatikan selagi menulis: hasil yang lama tidak dicatat.
  const same = () => state.folder?.uri === uri
  try {
    // Seno Dev memakai nama sendiri, supaya tidak menghapus file Seno di folder yang sama.
    const prefix = (await App.getInfo()).id.endsWith('.dev') ? 'seno-dev-auto-' : 'seno-auto-'
    const done = await autoBackup({
      list: async () => (await Files.listFolder({ folder: uri })).names,
      write: async (name, text) => (await Files.writeToFolder({ folder: uri, name, text })).name,
      remove: names => Files.deleteFromFolder({ folder: uri, names }),
    }, state, data, new Date(), prefix)
    if (!same()) return
    if (done) {
      markBackup(data) // dihitung sebagai backup, jadi pengingat backup tidak muncul
      replace({ ...state, ...done, at: new Date().toISOString(), failed: false })
    } else if (state.failed) replace({ ...state, failed: false })
  } catch (e) {
    console.warn(e)
    if (same()) replace({ ...state, failed: true })
  }
}

// Antre satu per satu supaya dua penulisan tidak berjalan bersamaan.
export const flushAutoBackup = () => {
  clearTimeout(timer)
  return queue = queue.then(run)
}
// Dipanggil tiap data selesai dimuat. Aplikasi sedang ditinggalkan: tulis sekarang, jangan menunggu.
export function queueAutoBackup(data: Data) {
  latest = data
  clearTimeout(timer)
  if (document.hidden) flushAutoBackup()
  else timer = window.setTimeout(flushAutoBackup, WAIT)
}

export async function chooseFolder() {
  const { uri, name = '' } = await Files.pickFolder()
  if (!uri) return
  const old = state.folder?.uri
  if (old && old !== uri) Files.releaseFolder({ folder: old }).catch(() => {})
  replace({ ...(old === uri ? state : {}), folder: { uri, name }, failed: false })
  await flushAutoBackup()
}

// File yang sudah tersimpan dibiarkan.
export function stopAutoBackup() {
  const uri = state.folder?.uri
  replace({})
  if (uri) Files.releaseFolder({ folder: uri }).catch(() => {})
}
