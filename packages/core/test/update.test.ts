import { expect, test } from 'vitest'
import { checkDue, isNewer, parseNotes, parseRelease, pending, snooze, updateCard, type UpdateMemo } from '../src'
// @ts-expect-error skrip rilis berupa JavaScript biasa
import { notesFor, releaseBody } from '../../../scripts/release-notes.mjs'

const release = (v: string, body = '') => ({
  tag_name: `v${v}`, body, assets: [{ name: `seno-${v}.apk` }, { name: `seno-${v}.apk.sha256` }],
})

test('versi dibandingkan sebagai angka', () => {
  expect(isNewer('1.10.0', '1.9.9')).toBe(true)
  expect(isNewer('1.3.0', '1.3.0')).toBe(false)
  expect(isNewer('1.2.0', '1.3.0')).toBe(false)
})

test('catatan dari skrip rilis terbaca lagi, juga dengan baris baru Windows dan daftar commit di bawahnya', () => {
  const entry = { en: ['One', 'Two'], id: ['Satu'], ja: ['一'] }
  const body = releaseBody(entry) + "\n## What's Changed\n- fix: something by @x\n"
  expect(parseNotes(body)).toEqual(entry)
  expect(parseNotes(body.replaceAll('\n', '\r\n'))).toEqual(entry)
  expect(parseNotes("## What's Changed\n- a")).toEqual({})
  expect(parseNotes(notesFor('1.2.0')).id?.length).toBeGreaterThan(0)
})

test('rilis hanya dipakai kalau tag, APK, dan sha256 lengkap', () => {
  expect(parseRelease(release('1.3.0'))).toEqual({ version: '1.3.0', notes: {} })
  expect(parseRelease({ ...release('1.3.0'), assets: [{ name: 'seno-1.3.0.apk' }] })).toBeUndefined()
  expect(parseRelease({ ...release('1.3.0'), tag_name: 'dev-test' })).toBeUndefined()
  expect(parseRelease({ message: 'Not Found' })).toBeUndefined()
  expect(parseRelease(null)).toBeUndefined()
})

test('cek otomatis sekali sehari dan bisa dimatikan', () => {
  expect(checkDue({ auto: true }, '2027-01-01')).toBe(true)
  expect(checkDue({ auto: true, checked: '2027-01-01' }, '2027-01-01')).toBe(false)
  expect(checkDue({ auto: true, checked: '2027-01-01' }, '2027-01-02')).toBe(true)
  expect(checkDue({ auto: false }, '2027-01-01')).toBe(false)
})

test('Nanti menyembunyikan kartu 3 hari, kecuali ada versi yang lebih baru lagi', () => {
  const memo: UpdateMemo = { auto: true, found: { version: '1.4.0', notes: {} } }
  const later = snooze(memo, '2026-12-30')
  expect(updateCard(memo, '1.3.0', '2026-12-30')?.version).toBe('1.4.0')
  expect(updateCard(later, '1.3.0', '2027-01-01')).toBeUndefined()
  expect(updateCard(later, '1.3.0', '2027-01-02')?.version).toBe('1.4.0')
  expect(updateCard({ ...later, found: { version: '1.5.0', notes: {} } }, '1.3.0', '2026-12-31')?.version).toBe('1.5.0')
  expect(updateCard({ ...memo, auto: false }, '1.3.0', '2026-12-30')).toBeUndefined()
  // Sudah terpasang: tidak ada lagi yang ditawarkan.
  expect(pending(memo, '1.4.0')).toBeUndefined()
})
