// Aturan pembaruan aplikasi: membaca rilis GitHub, kapan mengecek, dan kapan kartu ditampilkan.
import type { Lang } from './i18n'

export type Notes = Partial<Record<Lang, string[]>>
export type Release = { version: string; notes: Notes }
export type UpdateMemo = {
  auto: boolean
  checked?: string // tanggal cek terakhir yang dijawab server
  found?: Release
  later?: { version: string; until: string }
}

const LATER_DAYS = 3

export const isNewer = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true }) > 0

// Catatan pembaruan ditulis di isi rilis oleh scripts/release-notes.mjs, satu blok per bahasa.
export function parseNotes(body: string): Notes {
  const notes: Notes = {}
  for (const [, lang, block] of body.matchAll(/<!--\s*seno:(en|id|ja)\s*-->([\s\S]*?)<!--\s*\/seno\s*-->/g)) {
    const lines = block!.split('\n').map(l => l.trim()).filter(l => l.startsWith('- ')).map(l => l.slice(2, 202).trim()).filter(Boolean)
    if (lines.length) notes[lang as Lang] = lines.slice(0, 6)
  }
  return notes
}

// Rilis dipakai hanya kalau tag-nya vX.Y.Z dan APK beserta sha256-nya sudah ada.
export function parseRelease(json: unknown): Release | undefined {
  const r = json as { tag_name?: unknown; body?: unknown; assets?: unknown } | null
  const version = /^v(\d+\.\d+\.\d+)$/.exec(String(r?.tag_name))?.[1]
  if (!version || !Array.isArray(r?.assets)) return
  const names = r.assets.map(a => a?.name)
  if (!names.includes(`seno-${version}.apk`) || !names.includes(`seno-${version}.apk.sha256`)) return
  return { version, notes: parseNotes(typeof r.body === 'string' ? r.body : '') }
}

// Otomatis paling banyak sekali per hari.
export const checkDue = (memo: UpdateMemo, today: string) => memo.auto && memo.checked !== today

function addDays(date: string, days: number) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const snooze = (memo: UpdateMemo, today: string): UpdateMemo =>
  memo.found ? { ...memo, later: { version: memo.found.version, until: addDays(today, LATER_DAYS) } } : memo

// Rilis yang lebih baru dari aplikasi ini, kalau ada.
export const pending = (memo: UpdateMemo, current: string) =>
  memo.found && isNewer(memo.found.version, current) ? memo.found : undefined

// Kartu Beranda: sama seperti di atas, kecuali sedang ditunda atau cek otomatis dimatikan. Versi yang lebih baru lagi langsung muncul.
export function updateCard(memo: UpdateMemo, current: string, today: string) {
  const release = pending(memo, current)
  if (!memo.auto || !release || (memo.later?.version === release.version && today < memo.later.until)) return
  return release
}
