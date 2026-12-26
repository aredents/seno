import { useRef, useState } from 'react'
import { ask } from './confirm'
import writeXlsxFile from 'write-excel-file/browser'
import readXlsxFile from 'read-excel-file/browser'
import { exportSheets, importStatements, parseBackup, parseImport, restoreStatements, short, templateSheets, toBackup, type Data, type Period } from '@seno/core'
import { runAll } from './db'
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
  const saved = async (ok: Promise<boolean>) => (await ok) ? 'File tersimpan' : undefined

  const exportExcel = () => act(() => saved(excel(`seno-${stamp()}.xlsx`, exportSheets(data, period, today()))))
  const template = () => act(() => saved(excel('seno-template.xlsx', templateSheets(data))))
  const backup = () => act(() => saved(saveFile(`seno-backup-${stamp()}.json`,
    new Blob([JSON.stringify(toBackup(data, new Date()))], { type: 'application/json' }))))

  const importExcel = (file: File) => act(async () => {
    const sheets = await readXlsxFile(file).catch(() => { throw new Error('File Excel tidak bisa dibaca') })
    const rows = sheets.find(s => s.sheet === 'Transaksi')?.data
    if (!rows) throw new Error('Bukan template Seno')
    const { txs, categories, skipped, errors } = parseImport(rows, data)
    if (errors.length) throw new Error([...errors.slice(0, 5), errors.length > 5 ? `dan ${errors.length - 5} baris lain` : ''].filter(Boolean).join('\n'))
    if (!txs.length) return skipped ? `Tidak ada yang baru, ${skipped} transaksi sudah ada` : 'File kosong'
    const lack = short(data.wallets, txs)
    if (lack) throw new Error(`Saldo bisa dipakai di ${lack.name} tidak cukup`)
    const sum = (kind: string) => rupiah(txs.reduce((n, t) => n + (t.kind === kind ? t.amount : 0), 0))
    if (!await ask({ title: `Tambah ${txs.length} transaksi?`, action: 'Tambah', body: [`Masuk ${sum('income')}`, `Keluar ${sum('expense')}`, `Transfer ${sum('transfer')}`,
      categories.length ? `Kategori baru: ${categories.map(c => c.name).join(', ')}` : '',
      skipped ? `Dilewati karena sudah ada: ${skipped}` : ''].filter(Boolean).join('\n') })) return
    await runAll(importStatements(categories, txs))
    await refresh()
    return `${txs.length} transaksi ditambahkan`
  })

  const restore = (file: File) => act(async () => {
    const b = parseBackup(await file.text())
    const date = new Date(b.exported_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    if (!await ask({ title: 'Timpa semua data?', action: 'Timpa', danger: true,
      body: `Backup ${date}\n${b.wallets.length} dompet, ${b.transactions.length} transaksi.\nData sekarang (${data.txs.length} transaksi) akan hilang.` })) return
    await runAll(restoreStatements(b))
    await refresh()
    return 'Data dipulihkan'
  })

  const picker = (ref: typeof excelInput, use: (f: File) => void, accept?: string) =>
    <input ref={ref} type="file" hidden accept={accept} onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = '' // supaya file yang sama bisa dipilih lagi
      if (file) use(file)
    }} />

  return <>
    <div className="head"><h2>Excel</h2></div>
    <Seg options={{ month: 'Bulan ini', year: 'Tahun ini', all: 'Semua' }} value={period} onChange={setPeriod} />
    <div className="list gap">
      <Row title="Export" disabled={busy} onClick={exportExcel} />
      <Row title="Import" disabled={busy} onClick={() => excelInput.current?.click()} />
      <Row title="Template import" disabled={busy} onClick={template} />
    </div>
    <div className="head"><h2>Backup</h2></div>
    <div className="list">
      <Row title="Backup JSON" disabled={busy} onClick={backup} />
      <Row title="Restore" sub="Menimpa semua data" disabled={busy} onClick={() => jsonInput.current?.click()} />
    </div>
    {message && <p className={message.error ? 'error' : 'status'} role="status">{message.text}</p>}
    {picker(excelInput, importExcel, `.xlsx,${XLSX}`)}
    {picker(jsonInput, restore)}
  </>
}
