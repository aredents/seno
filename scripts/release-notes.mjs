// Menulis catatan pembaruan satu versi (release-notes.json) ke bentuk isi rilis GitHub.
// Blok <!-- seno:xx --> dibaca aplikasi (packages/core/src/update.ts).
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const HEADINGS = { en: "What's new", id: 'Yang baru', ja: '新機能' }

export function releaseBody(entry) {
  return Object.entries(HEADINGS).map(([lang, heading]) => {
    const lines = entry?.[lang]
    if (!lines?.length) throw new Error(`release-notes.json: "${lang}" is missing`)
    return `<!-- seno:${lang} -->\n## ${heading}\n\n${lines.map(l => `- ${l}`).join('\n')}\n<!-- /seno -->`
  }).join('\n\n') + '\n'
}

export const notesFor = version => {
  const all = JSON.parse(readFileSync(new URL('../release-notes.json', import.meta.url), 'utf8'))
  if (!all[version]) throw new Error(`release-notes.json: no entry for ${version}`)
  return releaseBody(all[version])
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.stdout.write(notesFor(process.argv[2]))
