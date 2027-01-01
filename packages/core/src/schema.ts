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

// Urutan = nomor versi. Migrasi lama jangan diubah; tambah yang baru di belakang.
export const MIGRATIONS = [V1, V2, V3, V4, V5, V6, V7, V8]
