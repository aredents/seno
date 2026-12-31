import { Capacitor } from '@capacitor/core'
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite'

import type { Budget, Category, Debt, Move, Payment, Rule, Saved, Table, Target, Wallet } from '@seno/core'

const sqlite = new SQLiteConnection(CapacitorSQLite)
const NAME = 'seno'
const web = !Capacitor.isNativePlatform()
const persist = async () => { if (web) await sqlite.saveToStore(NAME) }

// Uang disimpan sebagai integer Rupiah.
const V1 = `
CREATE TABLE wallets(id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN('cash','bank','ewallet')), initial_balance INTEGER NOT NULL DEFAULT 0);
CREATE TABLE categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('income','expense')));
CREATE TABLE transactions(id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN('income','expense','transfer')),
  amount INTEGER NOT NULL CHECK(amount>0), wallet_id INTEGER NOT NULL REFERENCES wallets(id),
  to_wallet_id INTEGER REFERENCES wallets(id), category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  priority TEXT CHECK(priority IN('must','need','want')), note TEXT NOT NULL DEFAULT '', date TEXT NOT NULL,
  CHECK((kind='transfer') = (to_wallet_id IS NOT NULL)), CHECK(to_wallet_id IS NULL OR to_wallet_id<>wallet_id));
CREATE INDEX tx_date ON transactions(date);
INSERT INTO wallets(name,type) VALUES('Cash','cash'),('Bank','bank'),('E-wallet','ewallet');
INSERT INTO categories(name,kind) VALUES('Food','expense'),('Transport','expense'),('Shopping','expense'),('Bills','expense'),
('Health','expense'),('Entertainment','expense'),('Other','expense'),('Salary','income'),('Bonus','income'),('Other','income');
PRAGMA user_version=1;`

const V2 = `
CREATE TABLE targets(id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), deadline TEXT);
CREATE TABLE moves(id INTEGER PRIMARY KEY, target_id INTEGER NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
  wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE, amount INTEGER NOT NULL CHECK(amount<>0), date TEXT NOT NULL);
PRAGMA user_version=2;`

// Limit berlaku mulai `month` sampai ada baris yang lebih baru; 0 = budget dihentikan.
const V3 = `
CREATE TABLE budgets(id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  month TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0), UNIQUE(category_id,month));
PRAGMA user_version=3;`

const V4 = `
ALTER TABLE categories ADD COLUMN icon TEXT;
PRAGMA user_version=4;`

// Shortcut (every NULL) dan transaksi otomatis. next = tanggal jatuh tempo berikutnya.
const V5 = `
CREATE TABLE rules(id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL CHECK(kind IN('income','expense','transfer')),
  amount INTEGER NOT NULL CHECK(amount>0), wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  to_wallet_id INTEGER REFERENCES wallets(id) ON DELETE CASCADE, category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  priority TEXT, note TEXT NOT NULL DEFAULT '', every TEXT CHECK(every IN('day','week','month')), day INTEGER NOT NULL DEFAULT 0,
  next TEXT, paused INTEGER NOT NULL DEFAULT 0);
PRAGMA user_version=5;`

// Utang (owe) dan piutang (lend). wallet_id NULL = catatan lama, saldo tidak berubah.
const V6 = `
CREATE TABLE debts(id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN('owe','lend')), name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0), wallet_id INTEGER REFERENCES wallets(id), date TEXT NOT NULL, deadline TEXT);
CREATE TABLE payments(id INTEGER PRIMARY KEY, debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK(amount>0), wallet_id INTEGER REFERENCES wallets(id), date TEXT NOT NULL);
PRAGMA user_version=6;`

// last = tanggal terakhir jadwal tercatat. tx_id menautkan "Pakai target": hapus transaksi, dana kembali.
const V7 = `
ALTER TABLE rules ADD COLUMN last TEXT;
ALTER TABLE moves ADD COLUMN tx_id INTEGER REFERENCES transactions(id) ON DELETE CASCADE;
UPDATE rules SET last=date('now','localtime') WHERE every IS NOT NULL AND EXISTS(SELECT 1 FROM transactions t
  WHERE t.date=date('now','localtime') AND t.kind=rules.kind AND t.amount=rules.amount AND t.wallet_id=rules.wallet_id);
PRAGMA user_version=7;`

// fee_of = biaya admin milik transfer. snapshot = data sebelum restore/import terakhir, untuk dibatalkan.
const V8 = `
ALTER TABLE transactions ADD COLUMN fee_of INTEGER REFERENCES transactions(id) ON DELETE CASCADE;
CREATE TABLE snapshot(id INTEGER PRIMARY KEY CHECK(id=1), at TEXT NOT NULL, data TEXT NOT NULL, prior TEXT NOT NULL);
PRAGMA user_version=8;`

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
  if (v < 1) await db.execute(V1)
  if (v < 2) await db.execute(V2)
  if (v < 3) await db.execute(V3)
  if (v < 4) await db.execute(V4)
  if (v < 5) await db.execute(V5)
  if (v < 6) await db.execute(V6)
  if (v < 7) await db.execute(V7)
  if (v < 8) await db.execute(V8)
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
