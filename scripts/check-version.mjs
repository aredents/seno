// Memastikan versi sama di semua tempat, lalu mencetaknya.
import { readFileSync } from 'node:fs'
import { notesFor } from './release-notes.mjs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const json = path => JSON.parse(read(path))
const app = json('package.json')
const version = app.version
const lock = json('package-lock.json')
const errors = []

// versionCode Android = major * 10000 + minor * 100 + patch, jadi minor dan patch maksimal 99.
if (!/^\d+\.\d{1,2}\.\d{1,2}$/.test(version)) errors.push(`package.json: "${version}" must look like 1.2.3 (minor and patch up to 99)`)
const others = {
  'packages/core/package.json': json('packages/core/package.json').version,
  'package.json (@seno/core)': app.dependencies['@seno/core'],
  'package-lock.json': lock.version,
  'package-lock.json (packages/core)': lock.packages['packages/core'].version,
}
for (const [where, found] of Object.entries(others))
  if (found !== version) errors.push(`${where}: ${found}, expected ${version}`)
if (!read('README.md').includes(`seno-${version}.apk`)) errors.push(`README.md: does not mention seno-${version}.apk`)
// Catatan pembaruan yang ditampilkan aplikasi harus ada sebelum versi itu dirilis.
try { notesFor(version) } catch (e) { errors.push(e.message) }

if (errors.length) {
  for (const error of errors) console.error(`::error::${error}`)
  process.exit(1)
}
console.log(version)
