import { Capacitor } from '@capacitor/core'
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite'

import { MIGRATIONS, type Budget, type Category, type Debt, type Move, type Payment, type Rule, type Saved, type Table, type Target, type Wallet } from '@seno/core'

const sqlite = new SQLiteConnection(CapacitorSQLite)
const NAME = 'seno'
const web = !Capacitor.isNativePlatform()
const persist = async () => { if (web) await sqlite.saveToStore(NAME) }

export type * from '@seno/core'

let ready: Promise<SQLiteDBConnection> | undefined

async function initWeb() {
  if (!web) return
  type Jeep = HTMLElement & { isStoreOpen?: () => Promise<boolean> }
  let jeep = document.querySelector('jeep-sqlite') as Jeep | null
  if (!jeep) {
    jeep = document.createElement('jeep-sqlite') as Jeep
    jeep.setAttribute('wasmPath', new URL('./assets', document.baseURI).href)
    document.body.appendChild(jeep)
  }
  // Muat SQLite web hanya di browser, bukan di APK Android.
  if (!customElements.get('jeep-sqlite')) {
    await import(/* @vite-ignore */ new URL('./assets/jeep-sqlite/jeep-sqlite.esm.js', document.baseURI).href)
  }
  await customElements.whenDefined('jeep-sqlite')
  // Tunggu elemen selesai membuka IndexedDB sebelum web store dipakai.
  for (let i = 0; i < 50 && jeep?.isStoreOpen && !(await jeep.isStoreOpen()); i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  await sqlite.initWebStore()
}

async function open() {
  await initWeb()
  await sqlite.checkConnectionsConsistency()
  const exists = (await sqlite.isConnection(NAME, false)).result
  const db = exists
    ? await sqlite.retrieveConnection(NAME, false)
    : await sqlite.createConnection(NAME, false, 'no-encryption', 1, false)
  await db.open()
  await db.execute('PRAGMA foreign_keys=ON;', false)
  const v = (await db.query('PRAGMA user_version')).values?.[0]?.user_version ?? 0
  for (const migration of MIGRATIONS.slice(v)) await db.execute(migration)
  // Perbaikan data: tanggal 0 sama dengan akhir bulan.
  await db.run("UPDATE rules SET day=31 WHERE every='month' AND day=0", [])
  await persist()
  return db
}

export const getDb = () => (ready ??= open().catch(e => { ready = undefined; throw e }))

async function all<T>(sql: string, p: unknown[] = []): Promise<T[]> {
  return (await (await getDb()).query(sql, p)).values ?? []
}
const run = async (sql: string, p: unknown[]) => {
  const res = await (await getDb()).run(sql, p)
  await persist()
  return res.changes?.lastId
}

export const load = async () => ({
  wallets: await all<Wallet>(`SELECT w.*, w.initial_balance + COALESCE((SELECT SUM(CASE WHEN t.wallet_id=w.id AND t.kind<>'income' THEN -t.amount ELSE t.amount END)
    FROM transactions t WHERE t.wallet_id=w.id OR t.to_wallet_id=w.id),0)
    + COALESCE((SELECT SUM(CASE d.kind WHEN 'owe' THEN d.amount ELSE -d.amount END) FROM debts d WHERE d.wallet_id=w.id),0)
    + COALESCE((SELECT SUM(CASE d.kind WHEN 'owe' THEN -p.amount ELSE p.amount END) FROM payments p JOIN debts d ON d.id=p.debt_id WHERE p.wallet_id=w.id),0) AS balance,
    COALESCE((SELECT SUM(amount) FROM moves m WHERE m.wallet_id=w.id),0) AS saved FROM wallets w ORDER BY w.id`),
  categories: await all<Category>('SELECT * FROM categories ORDER BY id'),
  txs: await all<Saved>('SELECT * FROM transactions ORDER BY date DESC, id DESC'),
  targets: await all<Target>('SELECT * FROM targets ORDER BY id'),
  moves: await all<Move>('SELECT * FROM moves ORDER BY date DESC, id DESC'),
  budgets: await all<Budget>('SELECT * FROM budgets ORDER BY month, id'),
  rules: await all<Rule>('SELECT * FROM rules ORDER BY id'),
  debts: await all<Debt>('SELECT * FROM debts ORDER BY id'),
  payments: await all<Payment>('SELECT * FROM payments ORDER BY date DESC, id DESC'),
})

// Nama tabel hanya dari kode, nilai selalu lewat parameter.
export async function save(table: Table, { id, ...data }: { id?: number } & Record<string, unknown>) {
  const keys = Object.keys(data), vals = Object.values(data)
  if (id) await run(`UPDATE ${table} SET ${keys.map(k => k + '=?')} WHERE id=?`, [...vals, id])
  else return run(`INSERT INTO ${table}(${keys}) VALUES(${keys.map(() => '?')})`, vals)
}
// Satu limit per kategori per bulan: simpan ulang menimpa baris bulan itu.
export const setBudget = (category_id: number, month: string, amount: number) =>
  run('INSERT OR REPLACE INTO budgets(category_id,month,amount) VALUES(?,?,?)', [category_id, month, amount])
export const remove = (table: Table, id: number) => run(`DELETE FROM ${table} WHERE id=?`, [id])

// Banyak perubahan dalam satu transaksi: gagal satu, batal semua.
export async function runAll(set: { statement: string; values: unknown[] }[]) {
  await (await getDb()).executeSet(set, true)
  await persist()
}

// Satu cadangan saja: ditulis dalam transaksi yang sama dengan perubahan yang dilindunginya.
export const keep = (data: string, prior: string) =>
  ({ statement: 'INSERT OR REPLACE INTO snapshot(id,at,data,prior) VALUES(1,?,?,?)', values: [new Date().toISOString(), data, prior] as unknown[] })
export const kept = async () => (await all<{ at: string; data: string; prior: string }>('SELECT * FROM snapshot'))[0]
