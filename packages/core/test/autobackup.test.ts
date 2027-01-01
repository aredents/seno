import { describe, expect, it } from 'vitest'
import { autoBackup, autoName, parseBackup, staleBackups, type Data } from '../src'

const P = 'seno-auto-'
const name = (day: string, time = '120000') => `${P}2027-01-${day}-${time}.json`
const data = (notes: string[]): Data => ({
  wallets: [{ id: 1, name: 'Cash', type: 'cash', initial_balance: 0, balance: 0, saved: 0 }], categories: [],
  txs: notes.map((note, i) => ({ id: i + 1, kind: 'income' as const, amount: 1000, wallet_id: 1, to_wallet_id: null, category_id: null, priority: null, note, date: '2027-01-01' })),
  targets: [], moves: [], budgets: [], rules: [], debts: [], payments: [],
})
function fake(start: string[] = []) {
  const files = new Map(start.map(n => [n, '']))
  return {
    files,
    list: async () => [...files.keys()],
    write: async (n: string, text: string) => { files.set(n, text); return n },
    remove: async (names: string[]) => { names.forEach(n => files.delete(n)) },
  }
}
const at = (day: number, hour = 12) => new Date(2027, 0, day, hour, 0, 0)

describe('backup otomatis', () => {
  it('nama memakai waktu lokal dan bisa diurutkan', () => {
    expect(autoName(P, new Date(2027, 0, 2, 3, 4, 5))).toBe('seno-auto-2027-01-02-030405.json')
  })

  it('menyimpan 5 terbaru dan tidak menyentuh file lain', () => {
    const others = ['seno-backup-20270101-1200.json', 'seno-dev-auto-2027-01-01-120000.json', 'catatan.txt', 'seno-auto-lama.json']
    const old = ['01', '02', '03', '04', '05'].map(d => name(d))
    expect(staleBackups([...others, ...old], P, name('06'))).toEqual([name('01')])
  })

  it('file hari yang sama buatan pemasangan ini diganti, milik pemasangan lain tidak', () => {
    const names = [name('01', '080000'), name('01', '090000')]
    expect(staleBackups(names, P, name('01', '100000'), name('01', '090000'))).toEqual([name('01', '090000')])
    expect(staleBackups(names, P, name('01', '100000'))).toEqual([])
  })

  it('menulis file yang bisa di-restore, lalu diam sampai data berubah', async () => {
    const folder = fake()
    const first = await autoBackup(folder, {}, data(['a']), at(1), P)
    expect(first?.file).toBe(name('01'))
    expect(parseBackup(folder.files.get(first!.file)!).transactions).toHaveLength(1)
    expect(await autoBackup(folder, first!, data(['a']), at(2), P)).toBeUndefined()
    const second = await autoBackup(folder, first!, data(['a', 'b']), at(1, 13), P)
    expect([...folder.files.keys()]).toEqual([second!.file])
  })

  it('menulis ulang kalau filenya hilang dari folder', async () => {
    const folder = fake()
    const first = await autoBackup(folder, {}, data(['a']), at(1), P)
    folder.files.clear()
    expect(await autoBackup(folder, first!, data(['a']), at(2), P)).toBeDefined()
  })

  it('tujuh hari berubah menyisakan lima file', async () => {
    const folder = fake()
    let memo = {}
    for (let d = 1; d <= 7; d++) memo = (await autoBackup(folder, memo, data(Array(d).fill('x')), at(d), P))!
    expect([...folder.files.keys()].sort()).toEqual(['03', '04', '05', '06', '07'].map(d => name(d)))
  })

  it('data kosong tidak menulis dan tidak menghapus apa pun', async () => {
    const folder = fake([name('01')])
    expect(await autoBackup(folder, {}, data([]), at(2), P)).toBeUndefined()
    expect([...folder.files.keys()]).toEqual([name('01')])
  })

  it('gagal menulis tidak menghapus file lama', async () => {
    const folder = fake(['01', '02', '03', '04', '05'].map(d => name(d)))
    folder.write = async () => { throw new Error('penuh') }
    await expect(autoBackup(folder, {}, data(['a']), at(6), P)).rejects.toThrow('penuh')
    expect(folder.files.size).toBe(5)
  })
})
