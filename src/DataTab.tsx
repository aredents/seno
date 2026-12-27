import { useRef, useState } from 'react'
import { ask } from './confirm'
import writeXlsxFile from 'write-excel-file/browser'
import readXlsxFile from 'read-excel-file/browser'
import { clock, exportSheets, findTxSheet, importStatements, L, parseBackup, parseImport, restoreStatements, short, templateSheets, toBackup, type Data, type Period } from '@seno/core'
import { day } from './date'
import { runAll } from './db'
import { T } from './i18n'
import { saveFile } from './files'
import { Row, rupiah, Seg, today } from './ui'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const stamp = () => new Date().toLocaleString('sv').replace(/\D/g, '').replace(/^(\d{8})(\d{4}).*/, '$1-$2')
const excel = async (name: string, sheets: unknown) =>
  saveFile(name, new Blob([await writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0] & any[]).toBlob()], { type: XLSX }))

export function DataTab({ data, refresh }: { data: Data; refresh: () => Promise<unknown> }) {
  const [period, setPeriod] = useState<Period>('month')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  const excelInput = useRef<HTMLInputElement>(null)
  const jsonInput = useRef<HTMLInputElement>(null)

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

  const exportExcel = () => act(() => saved(excel(`seno-${stamp()}.xlsx`, exportSheets(data, period, today()))))
  const template = () => act(() => saved(excel('seno-template.xlsx', templateSheets(data))))
  const backup = () => act(() => saved(saveFile(`seno-backup-${stamp()}.json`,
    new Blob([JSON.stringify(toBackup(data, new Date()))], { type: 'application/json' }))))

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

  const restore = (file: File) => act(async () => {
    const b = parseBackup(await file.text())
    const at = new Date(b.exported_at)
    const date = Number.isNaN(at.getTime()) ? '?' : `${day(at.toLocaleDateString('sv'), true)} ${clock(at.getHours() * 60 + at.getMinutes())}`
    if (!await ask({ title: T.data.replaceTitle, action: T.data.replace, danger: true,
      body: T.data.replaceBody(date, b.wallets.length, b.transactions.length, data.txs.length) })) return
    await runAll(restoreStatements(b))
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
      <Row title={T.data.export} disabled={busy} onClick={exportExcel} />
      <Row title={T.data.import} disabled={busy} onClick={() => excelInput.current?.click()} />
      <Row title={T.data.template} disabled={busy} onClick={template} />
    </div>
    <div className="head"><h2>{T.data.backupTitle}</h2></div>
    <div className="list">
      <Row title={T.data.backup} disabled={busy} onClick={backup} />
      <Row title={T.data.restore} sub={T.data.overwrites} disabled={busy} onClick={() => jsonInput.current?.click()} />
    </div>
    {message && <p className={message.error ? 'error' : 'status'} role="status">{message.text}</p>}
    {picker(excelInput, importExcel, `.xlsx,${XLSX}`)}
    {picker(jsonInput, restore)}
  </>
}
