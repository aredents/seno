import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './tokens.css'
import { Icon, ICONS, iconOf, Svg } from './icons'
import { DataTab } from './DataTab'
import { syncReminders } from './notify'
import { Reminders } from './Reminder'
import { PRIO, TYPE, dueStatements, savedIn, short, type Data } from './data'
import { ask, Confirm } from './confirm'
import { TxSheet } from './TxSheet'
import { Field, fmt, Money, Row, Rp, Seg, SheetForm, today } from './ui'
import { day, monthName, MonthPicker, shortMonth, todayTitle } from './date'
import { Collapse, Sheet } from './motion'
import { TargetSheet, TargetView } from './Target'
import { ChartView } from './Chart'
import { Home } from './Home'
import { History } from './History'
import { BudgetSheet, BudgetView, type BudgetEdit } from './Budget'
import { listenBack, useBack } from './back'
import { More, PAGES, type Page } from './More'
import { About, CategoryGrid, SETTINGS, SettingsMenu, type Setting } from './Settings'
import { DebtSheet, DebtView } from './Debt'
import { newRule, ruleName, RuleSheet, RulesView } from './Rules'
import { load, runAll, save, remove, type Rule, type Category, type Debt, type Target, type Tx, type Wallet } from './db'

type Edit = { t: 'debt'; v: Partial<Debt> } | { t: 'rule'; v: Partial<Rule> } | { t: 'tx'; v: Tx; use?: number } | { t: 'target'; v: Partial<Target> } | { t: 'budget'; v: BudgetEdit } | { t: 'wallet'; v: Partial<Wallet> } | { t: 'category'; v: Partial<Category> }

function Editor({ edit, wallets, rules, budgeted, used, close, refresh, removed }: { edit: Extract<Edit, { t: 'wallet' | 'category' }>; wallets: Wallet[]; rules: Rule[]; budgeted: boolean; used: boolean; close: () => void; refresh: () => Promise<unknown>; removed: (key: string) => void }) {
  const [v, setV] = useState<any>(edit.v)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (p: object) => setV((o: object) => ({ ...o, ...p }))
  const table = edit.t === 'wallet' ? 'wallets' : 'categories'
  const act = async (job: () => Promise<unknown>, key?: string) => {
    setBusy(true)
    try { await job(); if (key) removed(key); else await refresh(); close() } catch (e: any) { setError(String(e?.message ?? e)); setBusy(false) }
  }
  const submit = () => {
    const lack = edit.t === 'wallet' && v.id ? short(wallets, [{ kind: 'income', amount: (v.initial_balance ?? 0) - edit.v.initial_balance!, wallet_id: v.id, to_wallet_id: null }]) : undefined
    if (lack) return setError(lack.saved > 0 ? 'Sebagian saldo ini sudah ada di target' : 'Saldo dompet akan jadi minus')
    const name = (v.name ?? '').trim()
    if (!name) return setError('Isi nama')
    const data = edit.t === 'wallet'
      ? { id: v.id, name, type: v.type, initial_balance: v.initial_balance ?? 0 }
      : { id: v.id, name, kind: v.kind, icon: iconOf(v) }
    act(() => save(table, data))
  }
  const del = async () => {
    if (edit.t === 'wallet' && used) return setError('Dompet masih punya transaksi, dana target, atau utang piutang.')
    if (edit.t === 'wallet' && wallets.length < 2) return setError('Minimal harus ada satu dompet')
    const title = `Hapus ${edit.t === 'wallet' ? 'dompet' : 'kategori'} ${edit.v.name}?`
    // Sebutkan yang ikut terhapus oleh database.
    const linked = edit.t === 'wallet' ? rules.filter(r => r.wallet_id === v.id || r.to_wallet_id === v.id).length : 0
    const body = edit.t === 'category' ? `Transaksinya tetap ada, tanpa kategori.${budgeted ? ' Budgetnya ikut terhapus.' : ''}`
      : linked ? `${linked} shortcut atau jadwal yang memakai dompet ini ikut terhapus.` : undefined
    if (await ask({ title, body, action: 'Hapus', danger: true })) act(() => remove(table, v.id), table + v.id)
  }
  const noun = edit.t === 'wallet' ? 'dompet' : 'kategori'
  return (
    <SheetForm title={`${v.id ? 'Ubah' : 'Tambah'} ${noun}`} close={close} onSubmit={submit} onDelete={v.id ? del : undefined} busy={busy} error={error}>
      <Field label="Nama"><input autoFocus={!v.id} value={v.name ?? ''} maxLength={40} onChange={e => set({ name: e.target.value })} /></Field>
      {edit.t === 'category' && <div className="icons" role="group" aria-label="Ikon">
        {Object.keys(ICONS).filter(k => k !== 'swap').map(k => <button type="button" key={k} aria-label={`Ikon ${k}`} aria-pressed={iconOf(v) === k} onClick={() => set({ icon: k })}><Icon id={k} /></button>)}
      </div>}
      {edit.t === 'wallet' && <>
        <Seg options={TYPE} value={v.type} onChange={type => set({ type })} />
        <Field label="Saldo awal"><Money value={v.initial_balance ?? 0} onChange={initial_balance => set({ initial_balance })} /></Field>
      </>}
    </SheetForm>
  )
}

const TABS = { home: 'Beranda', history: 'Catatan', chart: 'Grafik', more: 'Lainnya' } as const
type Tab = keyof typeof TABS
const NAV: Record<Tab, string> = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', history: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3', chart: 'M5 20v-7M12 20V4M19 20v-11', more: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z' }

function App() {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>()
  const [tab, setTab] = useState<Tab>('home')
  const [settings, setSettings] = useState(false)
  const [setting, setSetting] = useState<Setting>()
  // Sub-halaman di Lainnya, dan tab asal supaya kembali ke tempat semula.
  const [sub, setSub] = useState<{ page: Page; from: Tab }>()
  const [exiting, setExiting] = useState(false)
  const [open, setOpen] = useState(0)
  const [kind, setKind] = useState<Category['kind']>('expense')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [edit, setEdit] = useState<Edit>()
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState<string[]>([])
  const [leaving, setLeaving] = useState('')
  const known = useRef<Set<string>>(undefined)
  const current = useRef(today().slice(0, 7))

  const [toast, setToast] = useState<{ text: string; undo?: number }>()
  const timer = useRef(0), tapped = useRef(false), queue = useRef(Promise.resolve())
  const notify = (text: string, undo?: number) => { clearTimeout(timer.current); setToast({ text, undo }); timer.current = window.setTimeout(() => setToast(undefined), 5000) }
  // Muat data, lalu catat jadwal yang jatuh tempo.
  const sync = async () => {
    let next = await load()
    const due = dueStatements(next.rules, next.wallets, today())
    if (due.length) {
      await runAll(due)
      const count = next.txs.length
      next = await load()
      const added = next.txs.length - count
      if (added) notify(`${added} transaksi otomatis tercatat`)
    }
    return next
  }

  // Baris yang baru muncul sejak muat terakhir diberi animasi masuk.
  const refresh = () => queue.current = queue.current.then(sync).then(next => {
    const keys = [...next.wallets.map(w => 'wallets' + w.id), ...next.categories.map(c => 'categories' + c.id), ...next.targets.map(t => 'targets' + t.id), ...new Set(next.budgets.filter(b => b.amount).map(b => 'budgets' + b.category_id)), ...next.txs.map(t => 'transactions' + t.id), ...next.rules.map(r => 'rules' + r.id), ...next.debts.map(d => 'debts' + d.id)]
    const added = known.current ? keys.filter(k => !known.current!.has(k)) : []
    known.current = new Set(keys)
    setFresh(added.length > 8 ? [] : added)
    setData(next)
    // Bulan sudah berganti: yang sedang melihat "bulan ini" ikut pindah.
    const before = current.current, now = today().slice(0, 7)
    if (now !== before) { current.current = now; setMonth(m => m === before ? now : m) }
    // Pengingat dihitung ulang tiap data berubah. Gagal di sini tidak boleh mengganggu pencatatan.
    syncReminders(next).catch(e => console.warn(e))
    setTimeout(() => setFresh([]), 400)
  }, e => setError(String(e?.message ?? e)))
  useEffect(() => {
    refresh()
    const resume = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', resume)
    return () => document.removeEventListener('visibilitychange', resume)
  }, [])
  useEffect(() => {
    let timer = 0
    const listener = listenBack(() => { setExiting(true); clearTimeout(timer); timer = window.setTimeout(() => setExiting(false), 2000) })
    return () => { clearTimeout(timer); listener.then(l => l.remove()) }
  }, [])
  const closeSub = () => { setTab(sub!.from); setSub(undefined); window.scrollTo(0, 0) }
  // Urutan penting: saat aktif bersamaan, yang bawah ditutup lebih dulu.
  useBack(tab !== 'home', () => { setTab('home'); window.scrollTo(0, 0) })
  useBack(!!sub, closeSub)
  const openSetting = (next?: Setting) => { setSetting(next); window.scrollTo(0, 0) }
  const closeSettings = () => { setSettings(false); setSetting(undefined); window.scrollTo(0, 0) }
  useBack(settings, closeSettings)
  useBack(!!setting, () => openSetting())
  const removed = (key: string) => { setLeaving(key); setTimeout(() => refresh().then(() => setLeaving('')), 450) }
  const state = (key: string) => key === leaving ? 'leave' as const : fresh.includes(key) ? 'enter' as const : undefined

  if (error) return <main><p className="error" role="alert">Database gagal dibuka: {error}</p></main>
  if (!data) return null
  const { wallets, categories, txs, targets, moves, rules } = data
  // Sekali tap tercatat; ketukan beruntun diabaikan.
  const tap = async (r: Rule) => {
    if (tapped.current) return
    tapped.current = true
    const tx: Tx = { kind: r.kind, amount: r.amount, wallet_id: r.wallet_id, to_wallet_id: r.to_wallet_id, category_id: r.category_id, priority: r.priority, note: r.note, date: today() }
    const lack = short(wallets, [tx])
    try {
      if (lack) notify(`Saldo bisa dipakai di ${lack.name} tidak cukup`)
      else { const id = await save('transactions', tx); await refresh(); notify('Tercatat', id) }
    } catch (e: any) { notify(String(e?.message ?? e)) }
    setTimeout(() => { tapped.current = false }, 1000)
  }
  const undo = async (id: number) => { setToast(undefined); await remove('transactions', id); await refresh() }
  const shortcuts = rules.filter(r => !r.every)
  const wName = (id: number | null) => wallets.find(w => w.id === id)?.name ?? ''
  const shown = txs.filter(t => t.date.startsWith(month))
  const addTx = () => setEdit({ t: 'tx', v: { kind: 'expense', amount: 0, wallet_id: wallets[0]!.id, to_wallet_id: null, category_id: null, priority: null, note: '', date: today() } })

  const txRow = (t: Data['txs'][number], dated?: boolean) => {
    const category = categories.find(c => c.id === t.category_id)
    return <Row key={t.id} state={state('transactions' + t.id)}
      icon={t.kind === 'transfer' ? 'swap' : iconOf(category)}
      title={t.kind === 'transfer' ? 'Transfer' : category?.name ?? 'Tanpa kategori'}
      sub={[dated && day(t.date), t.kind === 'transfer' ? `${wName(t.wallet_id)} ke ${wName(t.to_wallet_id)}` : wName(t.wallet_id), t.priority && PRIO[t.priority as keyof typeof PRIO], t.note].filter(Boolean).join(', ')}
      value={<Rp n={t.amount} sign={t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''} />}
      tone={t.kind === 'income' ? 'in' : t.kind === 'transfer' ? 'aside' : undefined} onClick={() => setEdit({ t: 'tx', v: t })} />
  }
  const go = (next: Tab, m?: string) => { if (m) setMonth(m); setSub(undefined); setTab(next); window.scrollTo(0, 0) }
  // Budget selalu dibuka di bulan ini, sama seperti ringkasannya.
  const openSub = (page: Page) => { if (page === 'budget') setMonth(today().slice(0, 7)); setSub({ page, from: tab }); setTab('more'); window.scrollTo(0, 0) }
  const monthly = !settings && tab !== 'home' && (tab !== 'more' || sub?.page === 'budget')

  const walletList = <>
    <div className="head"><h2>Bisa dipakai</h2><button onClick={() => setEdit({ t: 'wallet', v: { type: 'cash' } })}>Tambah</button></div>
    <div className="list">{wallets.map(w => <div key={w.id} className="wallet">
      <Row state={state('wallets' + w.id)} title={w.name} sub={TYPE[w.type]} value={<Rp n={w.balance - w.saved} />} onClick={() => setEdit({ t: 'wallet', v: w })} />
      {w.saved > 0 && <>
        <button className="chev" aria-label={`Rincian ${w.name}`} aria-expanded={open === w.id} onClick={() => setOpen(open === w.id ? 0 : w.id)}><Svg d="M9 6l6 6-6 6" /></button>
        <Collapse open={open === w.id}><dl>
          <dt>Bisa dipakai</dt><dd><Rp n={w.balance - w.saved} /></dd>
          {targets.map(t => [t, savedIn(moves, t.id, w.id)] as const).filter(([, n]) => n).map(([t, n]) => [<dt key={'t' + t.id}>{t.name}</dt>, <dd key={'d' + t.id}><Rp n={n} /></dd>])}
          <dt>Total dompet</dt><dd><Rp n={w.balance} /></dd>
        </dl></Collapse>
      </>}
    </div>)}</div>
  </>

  const home = !settings && tab === 'home'
  const now = todayTitle()

  return <>
    <main key={settings ? 'settings' + (setting ?? '') : sub?.page ?? tab} className={settings ? 'page settings' : home ? 'page home' : !settings && tab === 'history' ? 'page history' : 'page'}>
      <header className="top">
        {(settings ? setting : sub) && <button type="button" className="back" aria-label="Kembali" onClick={settings ? () => openSetting() : closeSub}><Svg d="M15 6l-6 6 6 6" /></button>}
        {home ? <h1><small>{now.weekday}</small>{now.date}</h1> : <h1>{settings ? setting ? SETTINGS[setting] : 'Pengaturan' : sub ? PAGES[sub.page] : TABS[tab]}</h1>}
        <div className="tools">
          {monthly && <button type="button" className="pill" aria-label={`Bulan ${monthName(month)}`} onClick={() => setPicking(true)}>{shortMonth(month)}<Svg d="M7 10l5 5 5-5" /></button>}
          {settings ? !setting && <button type="button" className="round" aria-label="Selesai" onClick={closeSettings}><Svg d="M6 6l12 12M18 6L6 18" /></button> : !sub &&
            <button type="button" className="round" aria-label="Pengaturan" onClick={() => setSettings(true)}>
              <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
              </svg>
            </button>}
        </div>
      </header>
      {settings ? <>
        {!setting ? <SettingsMenu data={data} open={openSetting} />
          : setting === 'wallets' ? walletList
          : setting === 'categories' ? <div>
            <Seg options={{ expense: 'Keluar', income: 'Masuk' }} value={kind} onChange={setKind} />
            <CategoryGrid items={categories.filter(c => c.kind === kind)} state={state} onPick={v => setEdit({ t: 'category', v })} onAdd={() => setEdit({ t: 'category', v: { kind } })} />
          </div>
          : setting === 'reminders' ? <Reminders data={data} />
          : setting === 'data' ? <div><DataTab data={data} refresh={refresh} /></div>
          : <About />}
      </> : tab === 'home' ? <>
        <Home data={data} shortcuts={shortcuts.length > 0 && <div className="shortcuts">{shortcuts.map(r => <button type="button" key={r.id} onClick={() => tap(r)}><b>{ruleName(r, data)}</b><small><Rp n={r.amount} /></small></button>)}<button type="button" className="add" aria-label="Tambah shortcut" onClick={() => setEdit({ t: 'rule', v: newRule(false, wallets[0]!.id) })}><Svg d="M12 5v14M5 12h14" /></button></div>} recent={txs.slice(0, 3).map(t => txRow(t, true))}
          openHistory={() => go('history', (txs[0]?.date ?? today()).slice(0, 7))}
          openBudget={() => openSub('budget')}
          editWallet={w => setEdit({ t: 'wallet', v: w })} />
      </> : tab === 'history' ? <History txs={shown} row={t => txRow(t)} /> : tab === 'chart' ? <ChartView data={data} month={month} />
        : sub?.page === 'budget' ? <BudgetView data={data} month={month} state={state} onEdit={v => setEdit({ t: 'budget', v })} />
        : sub?.page === 'target' ? <TargetView data={data} state={state} onEdit={v => setEdit({ t: 'target', v })} />
        : sub?.page === 'shortcut' || sub?.page === 'auto' ? <RulesView key={sub.page} data={data} auto={sub.page === 'auto'} state={state} onEdit={v => setEdit({ t: 'rule', v })} />
        : sub?.page === 'debt' ? <DebtView data={data} state={state} onEdit={v => setEdit({ t: 'debt', v })} />
        : <More data={data} open={openSub} />}
    </main>
    {!settings && <>
      <div className="dock">
        <nav>
          <i style={{ transform: `translateX(${Object.keys(TABS).indexOf(tab) * 100}%)` }} />
          {(Object.keys(TABS) as Tab[]).map(k => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><Svg d={NAV[k]} />{TABS[k]}</button>)}
        </nav>
        <button className="fab" aria-label="Catat transaksi" disabled={!wallets.length} onClick={addTx}><Svg d="M12 5v14M5 12h14" /></button>
      </div>
    </>}
    {toast && !exiting && <p className="toast act" role="status">{toast.text}{toast.undo ? <button type="button" onClick={() => undo(toast.undo!)}>Urungkan</button> : null}</p>}
    {exiting && <p className="toast" role="status">Tekan sekali lagi untuk keluar</p>}
    {picking && <Sheet onClosed={() => setPicking(false)}>{close => <MonthPicker value={month} onPick={m => { setMonth(m); close() }} />}</Sheet>}
    {edit && <Sheet onClosed={() => setEdit(undefined)}>{close => edit.t === 'budget'
      ? <BudgetSheet key="budget" edit={edit.v} data={data} close={close} refresh={refresh} removed={removed} />
      : edit.t === 'debt'
      ? <DebtSheet key="debt" debt={edit.v} data={data} close={close} refresh={refresh} removed={removed} />
      : edit.t === 'rule'
      ? <RuleSheet key="rule" rule={edit.v} data={data} close={close} refresh={refresh} removed={removed} />
      : edit.t === 'target'
      ? <TargetSheet key="target" target={edit.v} data={data} close={close} refresh={refresh} removed={removed}
          use={() => setEdit({ t: 'tx', use: edit.v.id, v: { kind: 'expense', amount: 0, wallet_id: wallets.find(w => savedIn(moves, edit.v.id!, w.id) > 0)!.id, to_wallet_id: null, category_id: null, priority: null, note: edit.v.name!, date: today() } })} />
      : edit.t === 'tx'
      ? <TxSheet key="tx" tx={edit.v} use={edit.use} data={data} close={close} refresh={refresh} removed={removed} />
      : <Editor key="editor" edit={edit} wallets={wallets} rules={rules} close={close} refresh={refresh} removed={removed}
          budgeted={edit.t === 'category' && data.budgets.some(b => b.category_id === edit.v.id && b.amount > 0)}
          used={edit.t === 'wallet' && (wallets.some(w => w.id === edit.v.id && w.saved > 0) || [...data.debts, ...data.payments].some(x => x.wallet_id === edit.v.id) || txs.some(t => t.wallet_id === edit.v.id || t.to_wallet_id === edit.v.id))} />}
    </Sheet>}
  </>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /><Confirm /></StrictMode>)
