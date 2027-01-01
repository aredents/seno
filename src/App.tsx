import { useEffect, useRef, useState } from 'react'
import { iconOf, Svg } from './icons'
import { DataTab } from './DataTab'
import { Reminders } from './Reminder'
import { debtEntries, L, lang, localizeStatements, NO_FIND, recapMonth, savedIn, short, type Data, type DebtEntry, type Find, type Lang } from '@seno/core'
import { storeLang, T } from './i18n'
import { TxSheet } from './TxSheet'
import { Row, Rp, Seg, today, rupiah } from './ui'
import { day, monthName, MonthPicker, shortMonth, todayTitle } from './date'
import { Sheet } from './motion'
import { TargetSheet, TargetView } from './Target'
import { ChartView } from './Chart'
import { Home } from './Home'
import { History, isDebt, type Entry } from './History'
import { FindBox, Results } from './Search'
import { BudgetSheet, BudgetView } from './Budget'
import { listenBack, useBack } from './back'
import { More, type Page } from './More'
import { About, CategoryGrid, Languages, SettingsMenu, type Setting } from './Settings'
import { DebtSheet, DebtView } from './Debt'
import { newRule, RuleSheet, RulesView } from './Rules'
import { RecapView } from './Recap'
import { Shortcuts } from './Shortcuts'
import { save, remove, runAll, type Rule, type Category, type Tx } from './db'

import { Dock, type Tab } from './Dock'
import { Editor, type Edit } from './Editor'
import { nameShortcut, onAddShortcut } from './device'
import { startUpdates } from './updater'
import { useStore } from './useStore'
import { WalletList } from './WalletList'

const newExpense = (wallet_id: number): Edit => ({ t: 'tx', v: { kind: 'expense', amount: 0, wallet_id, to_wallet_id: null, category_id: null, priority: null, note: '', date: today() } })

export function App() {
  const tapped = useRef(false)
  const { data, error, month, setMonth, toast, setToast, notify, refresh, removed, state } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const [settings, setSettings] = useState(false)
  const [setting, setSetting] = useState<Setting>()
  // Sub-halaman di Lainnya, dan tab asal supaya kembali ke tempat semula.
  const [sub, setSub] = useState<{ page: Page; from: Tab }>()
  const [exiting, setExiting] = useState(false)
  const [kind, setKind] = useState<Category['kind']>('expense')
  const [edit, setEdit] = useState<Edit>()
  const [picking, setPicking] = useState(false)
  const [budgetMonth, setBudgetMonth] = useState('')
  // Ada isinya = Catatan sedang dalam mode cari.
  const [find, setFind] = useState<Find>()
  // Hanya untuk menggambar ulang; teksnya sendiri dibaca dari kamus aktif.
  const [, setLanguage] = useState<Lang>()
  const [wantAdd, setWantAdd] = useState(false)
  useEffect(() => onAddShortcut(() => setWantAdd(true)), [])
  useEffect(startUpdates, [])
  useEffect(nameShortcut, [lang])
  // Pintasan ikon: tunggu data siap; lembar yang sedang diisi tidak ditimpa.
  useEffect(() => {
    if (!wantAdd || !data?.wallets.length) return
    setWantAdd(false)
    setPicking(false)
    setEdit(e => e ?? newExpense(data.wallets[0]!.id))
  }, [wantAdd, data])
  useEffect(() => {
    let timer = 0
    const listener = listenBack(() => { setExiting(true); clearTimeout(timer); timer = window.setTimeout(() => setExiting(false), 2000) })
    return () => { clearTimeout(timer); listener.then(l => l.remove()) }
  }, [])
  const closeSub = () => { setTab(sub!.from); setSub(undefined); window.scrollTo(0, 0) }
  // Urutan penting: saat aktif bersamaan, yang bawah ditutup lebih dulu.
  useBack(tab !== 'home', () => { setTab('home'); window.scrollTo(0, 0) })
  useBack(!!sub, closeSub)
  const closeFind = () => { setFind(undefined); window.scrollTo(0, 0) }
  useBack(!!find, closeFind)
  const openSetting = (next?: Setting) => { setSetting(next); window.scrollTo(0, 0) }
  const closeSettings = () => { setSettings(false); setSetting(undefined); window.scrollTo(0, 0) }
  useBack(settings, closeSettings)
  useBack(!!setting, () => openSetting())
  if (error) return <main><p className="error" role="alert">{T.app.dbFailed(error)}</p></main>
  if (!data) return null
  const { wallets, categories, txs, moves, rules } = data
  // Sekali tap tercatat; ketukan beruntun diabaikan.
  const tap = async (r: Rule) => {
    if (tapped.current) return
    tapped.current = true
    const tx: Tx = { kind: r.kind, amount: r.amount, wallet_id: r.wallet_id, to_wallet_id: r.to_wallet_id, category_id: r.category_id, priority: r.priority, note: r.note, date: today() }
    const lack = short(wallets, [tx])
    try {
      if (lack) notify(T.app.notEnough(lack.name))
      else { const id = await save('transactions', tx); await refresh(); notify(T.app.recorded(rupiah(r.amount)), id) }
    } catch (e: any) { notify(String(e?.message ?? e)) }
    setTimeout(() => { tapped.current = false }, 1000)
  }
  const undo = async (id: number) => {
    setToast(undefined)
    const tx = txs.find(t => t.id === id)
    const lack = tx && short(wallets, [], [tx])
    if (lack) return notify(T.app.cantUndo(lack.name))
    try { await remove('transactions', id); await refresh() } catch (e: any) { notify(String(e?.message ?? e)) }
  }
  const shortcuts = rules.filter(r => !r.every)
  const wName = (id: number | null) => wallets.find(w => w.id === id)?.name ?? ''
  const shown = txs.filter(t => t.date.startsWith(month))
  const debts = debtEntries(data)
  const addTx = () => setEdit(newExpense(wallets[0]!.id))

  const txRow = (t: Data['txs'][number], dated?: boolean) => {
    const category = categories.find(c => c.id === t.category_id)
    return <Row key={t.id} state={state('transactions' + t.id)}
      icon={t.kind === 'transfer' ? 'swap' : iconOf(category)}
      title={t.kind === 'transfer' ? L.kind.transfer : category?.name ?? L.noCategory}
      sub={[dated && day(t.date), t.kind === 'transfer' ? T.app.transferRoute(wName(t.wallet_id), wName(t.to_wallet_id)) : wName(t.wallet_id), t.priority && L.priority[t.priority as keyof typeof L.priority], t.note].filter(Boolean).join(T.common.separator)}
      value={<Rp n={t.amount} sign={t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''} />}
      tone={t.kind === 'income' ? 'in' : t.kind === 'transfer' ? 'aside' : undefined} onClick={() => {
        // Biaya admin diubah lewat transfernya.
        const v = txs.find(x => x.id === t.fee_of) ?? t
        setEdit({ t: 'tx', v, use: moves.find(m => m.tx_id === v.id)?.target_id })
      }} />
  }
  // Baris utang piutang di Catatan: redup seperti transfer karena bukan masuk atau keluar.
  const debtRow = (e: DebtEntry) => <Row key={e.key} state={state(e.key)}
    title={L.debtEntry[e.kind](e.name)}
    sub={e.wallet_id === null ? T.debt.noWallet : wName(e.wallet_id)}
    value={<Rp n={e.amount} sign={e.wallet_id === null ? '' : e.income ? '+' : '−'} />}
    tone="aside" onClick={() => setEdit({ t: 'debt', v: data.debts.find(d => d.id === e.debt_id)! })} />
  const entryRow = (e: Entry) => isDebt(e) ? debtRow(e) : txRow(e)
  const go = (next: Tab, m?: string) => { if (m) setMonth(m); setSub(undefined); setFind(undefined); setTab(next); window.scrollTo(0, 0) }
  // Budget selalu dibuka di bulan ini, sama seperti ringkasannya.
  const openSub = (page: Page) => { if (page === 'budget') setBudgetMonth(today().slice(0, 7))
    if (page === 'recap') setBudgetMonth(recapMonth(today())); setSub({ page, from: tab }); setTab('more'); window.scrollTo(0, 0) }
  const monthly = !settings && tab !== 'home' && (tab !== 'more' || sub?.page === 'budget' || sub?.page === 'recap')

  const inBudget = sub?.page === 'budget' || sub?.page === 'recap' // keduanya punya bulan sendiri
  const picked = inBudget ? budgetMonth : month
  const walletList = <WalletList data={data} state={state} onEdit={v => setEdit({ t: 'wallet', v })} />
  const home = !settings && tab === 'home'
  const history = !settings && tab === 'history'
  const finding = history && !!find
  const now = todayTitle()

  // Ganti bahasa: nama bawaan ikut diganti, lalu jadwal notifikasi dihitung ulang lewat refresh.
  const pickLanguage = async (next: Lang) => {
    storeLang(next)
    setLanguage(next)
    setToast(undefined)
    try {
      const renames = localizeStatements(data)
      if (renames.length) await runAll(renames)
    } catch (e: any) { notify(String(e?.message ?? e)) }
    await refresh()
  }

  return <>
    <main key={settings ? 'settings' + (setting ?? '') : sub?.page ?? tab} className={settings ? 'page settings' : home ? 'page home' : history ? 'page history' : 'page'}>
      {finding ? <FindBox text={find.text} onChange={text => setFind({ ...find, text })} onClose={closeFind} /> :
        <header className="top">
          {(settings ? setting : sub) && <button type="button" className="back" aria-label={T.common.back} onClick={settings ? () => openSetting() : closeSub}><Svg d="M15 6l-6 6 6 6" /></button>}
          {home ? <h1><small>{now.weekday}</small>{now.date}</h1> : <h1>{settings ? setting ? T.settings.pages[setting] : T.app.settings : sub ? T.more.pages[sub.page] : T.app.tabs[tab]}</h1>}
          <div className="tools">
            {history && <button type="button" className="round" aria-label={T.find.open} onClick={() => { setFind(NO_FIND); window.scrollTo(0, 0) }}><Svg d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4" /></button>}
            {monthly && <button type="button" className="pill" aria-label={T.app.month(monthName(picked))} onClick={() => setPicking(true)}>{shortMonth(picked)}<Svg d="M7 10l5 5 5-5" /></button>}
            {settings ? !setting && <button type="button" className="round" aria-label={T.common.done} onClick={closeSettings}><Svg d="M6 6l12 12M18 6L6 18" /></button> : !sub &&
              <button type="button" className="round" aria-label={T.app.settings} onClick={() => setSettings(true)}>
                <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
                </svg>
              </button>}
          </div>
        </header>}
      {settings ? <>
        {!setting ? <SettingsMenu data={data} open={openSetting} />
          : setting === 'wallets' ? walletList
          : setting === 'categories' ? <div>
            <Seg options={{ expense: L.kind.expense, income: L.kind.income }} value={kind} onChange={setKind} />
            <CategoryGrid items={categories.filter(c => c.kind === kind)} state={state} onPick={v => setEdit({ t: 'category', v })} onAdd={() => setEdit({ t: 'category', v: { kind } })} />
          </div>
          : setting === 'reminders' ? <Reminders data={data} />
          : setting === 'data' ? <div><DataTab data={data} refresh={refresh} /></div>
          : setting === 'language' ? <Languages onPick={pickLanguage} />
          : <About />}
      </> : tab === 'home' ? <>
        <Home data={data} shortcuts={shortcuts.length > 0 && <Shortcuts data={data} items={shortcuts} onTap={tap} onAdd={() => setEdit({ t: 'rule', v: newRule(false, wallets[0]!.id) })} />} recent={txs.slice(0, 3).map(t => txRow(t, true))}
          openHistory={() => go('history', (txs[0]?.date ?? today()).slice(0, 7))}
          openBudget={() => openSub('budget')}
          openAuto={() => openSub('auto')}
          openData={() => { setSettings(true); openSetting('data') }}
          editWallet={w => setEdit({ t: 'wallet', v: w })}
          editDebt={id => setEdit({ t: 'debt', v: data.debts.find(d => d.id === id)! })} />
      </> : finding ? <Results data={data} find={find} onChange={setFind} row={entryRow} /> : tab === 'history' ? <History month={month} any={txs.length + debts.length > 0} txs={shown} debts={debts.filter(e => e.date.startsWith(month))} row={entryRow} /> : tab === 'chart' ? <ChartView data={data} month={month} />
        : sub?.page === 'recap' ? <RecapView data={data} month={budgetMonth} notify={notify} />
        : sub?.page === 'budget' ? <BudgetView data={data} month={budgetMonth} state={state} onEdit={v => setEdit({ t: 'budget', v })} />
        : sub?.page === 'target' ? <TargetView data={data} state={state} onEdit={v => setEdit({ t: 'target', v })} />
        : sub?.page === 'shortcut' || sub?.page === 'auto' ? <RulesView key={sub.page} data={data} auto={sub.page === 'auto'} state={state} onEdit={v => setEdit({ t: 'rule', v })} />
        : sub?.page === 'debt' ? <DebtView data={data} state={state} onEdit={v => setEdit({ t: 'debt', v })} />
        : <More data={data} open={openSub} />}
    </main>
    {/* Disembunyikan saat mencari, supaya tidak naik menutupi hasil ketika keyboard terbuka. */}
    {!settings && !finding && <Dock tab={tab} go={go} add={addTx} disabled={!wallets.length} />}
    {toast && !exiting && <p className="toast act" role="status">{toast.text}{toast.undo ? <button type="button" onClick={() => undo(toast.undo!)}>{T.app.undo}</button> : null}</p>}
    {exiting && <p className="toast" role="status">{T.app.pressAgain}</p>}
    {picking && <Sheet onClosed={() => setPicking(false)}>{close => <MonthPicker value={picked} onPick={m => { (inBudget ? setBudgetMonth : setMonth)(m); close() }} />}</Sheet>}
    {edit && <Sheet onClosed={() => setEdit(undefined)}>{close => edit.t === 'budget'
      ? <BudgetSheet key="budget" edit={edit.v} data={data} close={close} refresh={refresh} removed={removed} />
      : edit.t === 'debt'
      ? <DebtSheet key="debt" debt={edit.v} data={data} close={close} refresh={refresh} removed={removed} />
      : edit.t === 'rule'
      ? <RuleSheet key="rule" rule={edit.v} data={data} close={close} refresh={refresh} removed={removed} />
      : edit.t === 'target'
      ? <TargetSheet key="target" target={edit.v} data={data} close={close} refresh={refresh} removed={removed}
          openTx={id => setEdit({ t: 'tx', v: txs.find(t => t.id === id)!, use: edit.v.id })}
          use={() => setEdit({ t: 'tx', use: edit.v.id, v: { kind: 'expense', amount: 0, wallet_id: wallets.find(w => savedIn(moves, edit.v.id!, w.id) > 0)!.id, to_wallet_id: null, category_id: null, priority: null, note: edit.v.name!, date: today() } })} />
      : edit.t === 'tx'
      ? <TxSheet key="tx" tx={edit.v} use={edit.use} data={data} close={close} refresh={refresh} removed={removed} />
      : <Editor key="editor" edit={edit}
          taken={(edit.t === 'wallet' ? wallets : categories.filter(c => c.kind === (edit.v as Partial<Category>).kind)).filter(x => x.id !== edit.v.id).map(x => x.name.trim().toLowerCase())} wallets={wallets} rules={rules} close={close} refresh={refresh} removed={removed}
          budgeted={edit.t === 'category' && data.budgets.some(b => b.category_id === edit.v.id && b.amount > 0)}
          used={edit.t === 'wallet' && (wallets.some(w => w.id === edit.v.id && w.saved > 0) || [...data.debts, ...data.payments].some(x => x.wallet_id === edit.v.id) || txs.some(t => t.wallet_id === edit.v.id || t.to_wallet_id === edit.v.id))} />}
    </Sheet>}
  </>
}

