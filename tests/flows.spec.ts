// Alur utama: catat, transfer, dan restore. Tiap tes mulai dari database kosong.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const errors: Error[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', e => errors.push(e))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Add transaction' })).toBeEnabled()
})
test.afterEach(() => { expect(errors).toEqual([]) })

const sheet = (page: Page) => page.locator('form.sheet')
// Saldo dompet di Beranda, dan total yang bisa dipakai.
const wallet = (page: Page, name: string) => page.locator('.purses button').filter({ hasText: name }).locator('b')
const total = (page: Page) => page.locator('.hero .amount .sr')
const balances = async (page: Page, cash: string, bank: string, all: string) => {
  await expect(wallet(page, 'Cash')).toHaveText(`Rp${cash}`)
  await expect(wallet(page, 'Bank')).toHaveText(`Rp${bank}`)
  await expect(total(page)).toHaveText(`Rp ${all}`)
}
const recent = (page: Page) => page.locator('.rows > .row')

type Entry = { kind?: 'Income' | 'Transfer'; amount: string[]; wallet?: string; to?: string; fee?: string; category?: string; note?: string }

async function fill(page: Page, e: Entry) {
  await page.getByRole('button', { name: 'Add transaction' }).click()
  const form = sheet(page)
  if (e.kind) await form.getByRole('button', { name: e.kind, exact: true }).click()
  for (const key of e.amount) await form.locator('.keypad').getByRole('button', { name: key, exact: true }).click()
  if (e.wallet) await form.getByRole('group', { name: e.kind === 'Transfer' ? 'From wallet' : 'Wallet', exact: true }).getByRole('button', { name: e.wallet }).click()
  if (e.to) await form.getByRole('group', { name: 'To wallet' }).getByRole('button', { name: e.to }).click()
  if (e.category) await form.getByRole('button', { name: e.category, exact: true }).click()
  if (e.fee) await form.getByRole('textbox', { name: 'Fee' }).fill(e.fee)
  if (e.note) await form.getByRole('textbox', { name: 'Note' }).fill(e.note)
  await form.getByRole('button', { name: 'Save', exact: true }).click()
}
async function record(page: Page, e: Entry) {
  await fill(page, e)
  await expect(sheet(page)).toHaveCount(0)
}

async function openData(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: /^Data/ }).click()
}
const closeSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
}
const confirm = (page: Page, action: string) => page.getByRole('alertdialog').getByRole('button', { name: action, exact: true }).click()
// Input file tanpa `accept` = restore JSON.
const restoreInput = (page: Page) => page.locator('input[type=file]:not([accept])')

test('catat: pemasukan dan pengeluaran mengubah saldo dan tetap ada setelah dibuka ulang', async ({ page }) => {
  await record(page, { kind: 'Income', amount: ['1', '0', '0', '000'], category: 'Salary' })
  await balances(page, '100.000', '0', '100.000')
  await record(page, { amount: ['2', '5', '000'], category: 'Food', note: 'Nasi goreng' })
  await balances(page, '75.000', '0', '75.000')
  await expect(recent(page)).toHaveCount(2)
  await expect(recent(page).filter({ hasText: 'Nasi goreng' })).toContainText('25.000')

  await page.reload()
  await balances(page, '75.000', '0', '75.000')
  await expect(recent(page)).toHaveCount(2)
})

test('catat: pengeluaran melebihi saldo ditolak', async ({ page }) => {
  await fill(page, { amount: ['5', '000'] })
  await expect(sheet(page).getByRole('alert')).toHaveText('Not enough available in Cash')
  await sheet(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(sheet(page)).toHaveCount(0)
  await expect(recent(page)).toHaveCount(0)
})

test('transfer: saldo pindah, biaya admin tercatat dan ikut terhapus', async ({ page }) => {
  await record(page, { kind: 'Income', amount: ['2', '0', '0', '000'], wallet: 'Bank' })
  await record(page, { kind: 'Transfer', amount: ['5', '0', '000'], wallet: 'Bank', to: 'Cash', fee: '2500' })
  await balances(page, '50.000', '147.500', '197.500')
  await expect(recent(page).filter({ hasText: 'Bank to Cash' })).toContainText('50.000')
  await expect(recent(page).filter({ hasText: 'Admin fee' })).toContainText('2.500')

  await recent(page).filter({ hasText: 'Bank to Cash' }).click()
  await sheet(page).getByRole('button', { name: 'Delete', exact: true }).click()
  await confirm(page, 'Delete')
  await expect(sheet(page)).toHaveCount(0)
  await balances(page, '0', '200.000', '200.000')
  await expect(recent(page)).toHaveCount(1)
})

test('restore: data kembali sesuai file, bisa dibatalkan, file rusak ditolak', async ({ page }, info) => {
  await record(page, { kind: 'Income', amount: ['9', '0', '000'] })
  await openData(page)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /^JSON backup/ }).click()
  const file = info.outputPath('backup.json')
  await (await download).saveAs(file)
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ app: 'seno', transactions: [{ kind: 'income', amount: 90_000 }] })
  await closeSettings(page)

  await record(page, { amount: ['1', '0', '000'] })
  await balances(page, '80.000', '0', '80.000')

  await openData(page)
  await restoreInput(page).setInputFiles({ name: 'rusak.json', mimeType: 'application/json', buffer: Buffer.from('bukan json') })
  await expect(page.locator('main .error')).toBeVisible()
  await restoreInput(page).setInputFiles(file)
  await confirm(page, 'Replace')
  await expect(page.getByRole('status')).toHaveText('Data restored')
  await closeSettings(page)
  await balances(page, '90.000', '0', '90.000')
  await expect(recent(page)).toHaveCount(1)

  await openData(page)
  await page.getByRole('button', { name: /^Undo restore\/import/ }).click()
  await confirm(page, 'Undo restore/import')
  await expect(page.getByRole('status')).toHaveText('Data returned')
  await closeSettings(page)
  await balances(page, '80.000', '0', '80.000')
  await expect(recent(page)).toHaveCount(2)
})
