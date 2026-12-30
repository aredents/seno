// Semua yang berat untuk Excel. Dimuat saat dipakai (import()), bukan saat aplikasi dibuka.
import writeXlsxFile from 'write-excel-file/browser'
import { finishBook, type Report } from '@seno/core'

export { default as readXlsx } from 'read-excel-file/browser'
export { buildReport, bundle, findTxSheet, parseImport, templateSheets } from '@seno/core'

export const workbook = (sheets: unknown) =>
  writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0] & any[], { fontFamily: 'Arial', fontSize: 10 }).toBlob()
export const render = async ({ sheets, extras }: Report) =>
  finishBook(new Uint8Array(await (await workbook(sheets)).arrayBuffer()), extras)
