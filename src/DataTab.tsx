import { Capacitor } from '@capacitor/core'
import { useRef, useState } from 'react'
import { ask } from './confirm'
import writeXlsxFile from 'write-excel-file/browser'
import readXlsxFile from 'read-excel-file/browser'
import { buildReport, bundle, clock, finishBook, findTxSheet, importStatements, L, localizeStatements, parseBackup, parseImport, REPORT_KEYS, restoreStatements, short, templateSheets, toBackup, type Data, type Period, type Report, type ReportKey } from '@seno/core'
import { loadBackup, markBackup, setBackupEvery } from './backupState'
import { day } from './date'
import { load, runAll } from './db'
import { T } from './i18n'
import { saveFile } from './files'
import { sampleData } from './sample'
import { Row, rupiah, Seg, today } from './ui'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const stamp = () => new Date().toLocaleString('sv').replace(/\D/g, '').replace(/^(\d{8})(\d{4}).*/, '$1-$2')
const workbook = (sheets: unknown) =>
  writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0] & any[], { fontFamily: 'Arial', fontSize: 10 }).toBlob()
const render = async ({ sheets, extras }: Report) =>
  finishBook(new Uint8Array(await (await workbook(sheets)).arrayBuffer()), extras)
const blob = (bytes: Uint8Array, type: string) => new Blob([bytes as Uint8Array<ArrayBuffer>], { type })
const web = !Capacitor.isNativePlatform()

export function DataTab({ data, refresh }: { data: Data; refresh: () => Promise<unknown> }) {
  const [period, setPeriod] = useState<Period>('month')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  const excelInput = useRef<HTMLInputElement>(null)
  const jsonInput = useRef<HTMLInputElement>(null)
  const record = loadBackup()

  // job mengembalikan teks status; kosong berarti dibatalkan.
  const act = async (job: () => Promise<string | void>) => {
    setBusy(true)
    setMessage(undefined)
    try {
      const text = await job()
      if (text) setMessage({ text })
    } catch (e: any) { setMessage({ text: String(e?.message ?? e), error: true }) }
    setBusy(false)
  }
  const saved = async (ok: Promise<boolean>) => (await ok) ? T.data.saved : undefined

  const exportOne = (key: ReportKey) => act(async () => {
    const report = buildReport(key, data, period, today())
    return saved(saveFile(`${report.file}-${stamp()}.xlsx`, blob(await render(report), XLSX)))
  })
  const exportAll = () => act(async () => {
    const at = stamp(), files: Record<string, Uint8Array> = {}
    for (const key of REPORT_KEYS) {
      const report = buildReport(key, data, period, today())
      files[`${report.file}-${at}.xlsx`] = await render(report)
    }
    return saved(saveFile(`seno-export-${at}.zip`, blob(bundle(files), 'application/zip')))
  })
  const template = () => act(async () => saved(saveFile('seno-template.xlsx', await workbook(templateSheets(data)))))
  const backup = () => act(async () => {
    const ok = await saveFile(`seno-backup-${stamp()}.json`,
      new Blob([JSON.stringify(toBackup(data, new Date()))], { type: 'application/json' }))
    if (!ok) return
    markBackup(data)
    await refresh()
    return T.data.saved
  })
  // refresh menggambar ulang pilihan yang baru disimpan.
  const remindEvery = (every: string) => { setBackupEvery(Number(every)); refresh() }

  const importExcel = (file: File) => act(async () => {
    const sheets = await readXlsxFile(file).catch(() => { throw new Error(T.data.unreadable) })
    const rows = findTxSheet(sheets)?.data
    if (!rows) throw new Error(L.import.notTemplate)
    const { txs, categories, skipped, errors } = parseImport(rows, data)
    if (errors.length) throw new Error([...errors.slice(0, 5), errors.length > 5 ? T.data.moreRows(errors.length - 5) : ''].filter(Boolean).join('\n'))
    if (!txs.length) return skipped ? T.data.nothingNew(skipped) : T.data.emptyFile
    const lack = short(data.wallets, txs)
    if (lack) throw new Error(T.app.notEnough(lack.name))
    const sum = (kind: string) => rupiah(txs.reduce((n, t) => n + (t.kind === kind ? t.amount : 0), 0))
    if (!await ask({ title: T.data.addTitle(txs.length), action: T.common.add, body: [...(['income', 'expense', 'transfer'] as const).map(k => `${L.kind[k]} ${sum(k)}`),
      categories.length ? T.data.newCategories(categories.map(c => c.name).join(T.common.separator)) : '',
      skipped ? T.data.skipped(skipped) : ''].filter(Boolean).join('\n') })) return
    await runAll(importStatements(categories, txs))
    await refresh()
    return T.data.added(txs.length)
  })

  const sample = () => act(async () => {
    if (!await ask({ title: T.data.sampleTitle, action: T.data.replace, danger: true, body: T.data.sampleBody })) return
    await runAll(restoreStatements(toBackup(sampleData(), new Date())))
    await refresh()
    return T.data.sampleDone
  })

  const restore = (file: File) => act(async () => {
    const b = parseBackup(await file.text())
    const at = new Date(b.exported_at)
    const date = Number.isNaN(at.getTime()) ? '?' : `${day(at.toLocaleDateString('sv'), true)} ${clock(at.getHours() * 60 + at.getMinutes())}`
    if (!await ask({ title: T.data.replaceTitle, action: T.data.replace, danger: true,
      body: T.data.replaceBody(date, b.wallets.length, b.transactions.length, data.txs.length) })) return
    await runAll([...restoreStatements(b), ...localizeStatements(b)])
    // Isi aplikasi sekarang sama dengan file itu, jadi tanggalnya dianggap backup terakhir.
    if (!Number.isNaN(at.getTime())) markBackup(await load(), at.toLocaleDateString('sv'))
    await refresh()
    return T.data.restored
  })

  const picker = (ref: typeof excelInput, use: (f: File) => void, accept?: string) =>
    <input ref={ref} type="file" hidden accept={accept} onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = '' // supaya file yang sama bisa dipilih lagi
      if (file) use(file)
    }} />

  return <>
    <div className="head"><h2>Excel</h2></div>
    <Seg options={T.data.periods} value={period} onChange={setPeriod} />
    <div className="list gap">
      {REPORT_KEYS.map(key => <Row key={key} title={L.excel.files[key]} sub={key === 'debts' || key === 'targets' ? T.data.allTime : undefined}
        disabled={busy} onClick={() => exportOne(key)} />)}
      <Row title={T.data.exportAll} disabled={busy} onClick={exportAll} />
    </div>
    <div className="list gap">
      <Row title={T.data.import} disabled={busy} onClick={() => excelInput.current?.click()} />
      <Row title={T.data.template} disabled={busy} onClick={template} />
    </div>
    <div className="head"><h2>{T.data.backupTitle}</h2></div>
    <div className="list">
      {web && <Row title={T.data.sample} disabled={busy} onClick={sample} />}
      <Row title={T.data.backup} sub={record.at && T.data.lastBackup(day(record.at, true))} disabled={busy} onClick={backup} />
      <Row title={T.data.restore} sub={T.data.overwrites} disabled={busy} onClick={() => jsonInput.current?.click()} />
    </div>
    <div className="head"><h2>{T.data.remind}</h2></div>
    <Seg options={{ 0: T.settings.off, 7: T.data.days(7), 14: T.data.days(14), 30: T.data.days(30) }} value={String(record.every)} onChange={remindEvery} />
    {message && <p className={message.error ? 'error' : 'status'} role="status">{message.text}</p>}
    {picker(excelInput, importExcel, `.xlsx,${XLSX}`)}
    {picker(jsonInput, restore)}
  </>
}
