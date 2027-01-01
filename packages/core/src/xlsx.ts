// write-excel-file tidak bisa membuat grafik atau menyimpan hasil hitung rumus.
// Di sini file .xlsx jadinya dibuka lagi lalu ditambahi grafik asli Excel, rumus, dan pengaturan cetak.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

// Kolom dan baris mulai dari 0.
export type Ref = { sheet: string; col: number; row: number; count: number }
export type Chart = {
  title: string
  type: 'column' | 'bar' | 'line' | 'doughnut'
  stacked?: boolean
  labels?: boolean
  cats: { ref: Ref; values: string[] }
  series: { name: string; ref: Ref; values: number[]; color: string }[]
  colors?: string[] // warna per potongan donat
  // Sudut kiri atas dan kanan bawah, menempel ke kisi sel.
  from: { col: number; row: number }
  to: { col: number; row: number }
}
export type Extras = { charts: Chart[]; formulas: Record<string, string>; onePage?: boolean } // onePage: cetak pas satu halaman

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function column(i: number): string {
  return (i >= 26 ? column(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26)
}
export const sheetRef = (sheet: string) => `'${sheet.replaceAll("'", "''")}'`
const range = ({ sheet, col, row, count }: Ref) => `${sheetRef(sheet)}!$${column(col)}$${row + 1}:$${column(col)}$${row + count}`

const NS = {
  c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  xdr: 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
  rels: 'http://schemas.openxmlformats.org/package/2006/relationships',
}
const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

const fill = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`
const line = (color: string, width = 9525) => `<a:ln w="${width}">${fill(color)}</a:ln>`
const font = (size: number, color: string, bold = false) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}">${fill(color)}<a:latin typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`
const title = (text: string) =>
  `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1200" b="1">${fill('1F2126')}<a:latin typeface="Arial"/></a:rPr><a:t>${esc(text)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`

const strings = (ref: Ref, values: string[]) =>
  `<c:strRef><c:f>${esc(range(ref))}</c:f><c:strCache><c:ptCount val="${values.length}"/>${values.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`
const numbers = (ref: Ref, values: number[]) =>
  `<c:numRef><c:f>${esc(range(ref))}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache></c:numRef>`

const valueLabels = (percent: boolean) =>
  `<c:dLbls>${percent ? '' : '<c:numFmt formatCode="#,##0;-#,##0;;" sourceLinked="0"/>'}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${font(900, percent ? 'FFFFFF' : '45474D', percent)}<c:showLegendKey val="0"/><c:showVal val="${percent ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${percent ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>`

function series(chart: Chart, i: number) {
  const s = chart.series[i]!, isLine = chart.type === 'line', ring = chart.type === 'doughnut'
  const shape = isLine ? `<c:spPr>${line(s.color, 28575)}</c:spPr>`
    : ring ? '' : `<c:spPr>${fill(s.color)}</c:spPr>`
  const marker = !isLine ? '' : s.values.length > 12 ? '<c:marker><c:symbol val="none"/></c:marker>'
    : `<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${fill(s.color)}${line(s.color)}</c:spPr></c:marker>`
  const points = ring ? (chart.colors ?? []).slice(0, s.values.length).map((color, idx) =>
    `<c:dPt><c:idx val="${idx}"/><c:bubble3D val="0"/><c:spPr>${fill(color)}${line('FFFFFF', 19050)}</c:spPr></c:dPt>`).join('') : ''
  return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.name)}</c:v></c:tx>${shape}${isLine || ring ? '' : '<c:invertIfNegative val="0"/>'}${marker}${points}`
    + `<c:cat>${strings(chart.cats.ref, chart.cats.values)}</c:cat><c:val>${numbers(s.ref, s.values)}</c:val>${isLine ? '<c:smooth val="0"/>' : ''}</c:ser>`
}

// Angka sumbu disingkat (500K, 1.5M) supaya grafik kecil tetap terbaca.
const SHORT = '[>=1000000]#,##0.0,,"M";[>=1000]#,##0,"K";#,##0'

export function chartXml(chart: Chart) {
  const all = chart.series.map((_, i) => series(chart, i)).join('')
  const flat = chart.type === 'bar' // batang mendatar: urutan pertama di atas
  const axes = '<c:axId val="1"/><c:axId val="2"/>'
  const plot = chart.type === 'doughnut'
    ? `<c:doughnutChart><c:varyColors val="1"/>${all}${valueLabels(true)}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`
    : chart.type === 'line'
      ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${all}<c:marker val="1"/>${axes}</c:lineChart>`
      : `<c:barChart><c:barDir val="${flat ? 'bar' : 'col'}"/><c:grouping val="${chart.stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${all}${chart.labels ? valueLabels(false) : ''}<c:gapWidth val="60"/>${chart.stacked ? '<c:overlap val="100"/>' : ''}${axes}</c:barChart>`
  const axis = (tag: 'catAx' | 'valAx', id: number, pos: string, cross: number, extra: string, reverse = false, crosses = 'autoZero') =>
    `<c:${tag}><c:axId val="${id}"/><c:scaling><c:orientation val="${reverse ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${pos}"/>`
    + (tag === 'valAx' ? `<c:majorGridlines><c:spPr>${line('E6E7EA')}</c:spPr></c:majorGridlines><c:numFmt formatCode="${esc(SHORT)}" sourceLinked="0"/>` : '')
    + `<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="${tag === 'catAx' ? 'low' : 'nextTo'}"/>`
    + `<c:spPr>${tag === 'catAx' ? line('BFC2C8') : '<a:ln><a:noFill/></a:ln>'}</c:spPr>${font(900, '6B6F7A')}<c:crossAx val="${cross}"/><c:crosses val="${crosses}"/>${extra}</c:${tag}>`
  const axisXml = chart.type === 'doughnut' ? ''
    : axis('catAx', 1, flat ? 'l' : 'b', 2, '<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/>', flat)
      + axis('valAx', 2, flat ? 'b' : 'l', 1, '<c:crossBetween val="between"/>', false, flat ? 'max' : 'autoZero')
  const legend = chart.series.length > 1 || chart.type === 'doughnut'
    ? `<c:legend><c:legendPos val="${chart.type === 'doughnut' ? 'r' : 'b'}"/><c:overlay val="0"/>${font(900, '45474D')}</c:legend>` : ''
  return `${HEADER}<c:chartSpace xmlns:c="${NS.c}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><c:roundedCorners val="0"/><c:chart>${title(chart.title)}<c:autoTitleDeleted val="0"/>`
    + `<c:plotArea><c:layout/>${plot}${axisXml}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>`
    + `<c:spPr>${fill('FFFFFF')}${line('E1E3E7')}</c:spPr></c:chartSpace>`
}

const EMU = 9525 // per piksel
const GAP = 6 // jarak antar grafik yang bersebelahan
const corner = (tag: 'from' | 'to', { col, row }: { col: number; row: number }, offset = 0) =>
  `<xdr:${tag}><xdr:col>${col}</xdr:col><xdr:colOff>${offset * EMU}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${tag}>`
export const drawingXml = (charts: Chart[]) => `${HEADER}<xdr:wsDr xmlns:xdr="${NS.xdr}" xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:c="${NS.c}">${charts.map((c, i) =>
  `<xdr:twoCellAnchor editAs="oneCell">${corner('from', c.from, c.from.col ? GAP : 0)}${corner('to', c.to)}`
  + `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}" descr="${esc(c.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>`
  + `<a:graphic><a:graphicData uri="${NS.c}"><c:chart r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`

const relations = (items: [id: string, type: string, target: string][]) =>
  `${HEADER}<Relationships xmlns="${NS.rels}">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${NS.r}/${type}" Target="${target}"/>`).join('')}</Relationships>`

// extras[i] milik sheet ke-(i+1).
export function finishBook(book: Uint8Array, extras: Extras[]): Uint8Array {
  const files = unzipSync(book)
  const read = (path: string) => {
    const file = files[path]
    if (!file) throw new Error(`xlsx: ${path}`)
    return strFromU8(file)
  }
  const write = (path: string, xml: string) => { files[path] = strToU8(xml) }
  // Kalau bentuk keluaran pustaka berubah, lebih baik gagal daripada file diam-diam tanpa grafik.
  const swap = (xml: string, find: RegExp | string, put: (match: string) => string) => {
    const out = xml.replace(find, put)
    if (out === xml) throw new Error(`xlsx: ${find}`)
    return out
  }
  const types: string[] = []
  const type = (part: string, kind: string) => types.push(`<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.${kind}+xml"/>`)
  let charts = 0, drawings = 0
  extras.forEach((extra, index) => {
    const path = `xl/worksheets/sheet${index + 1}.xml`
    let xml = read(path)
    for (const [cell, formula] of Object.entries(extra.formulas))
      xml = swap(xml, new RegExp(`<c r="${cell}"[^>]*>(?=<v>)`), m => `${m}<f>${esc(formula)}</f>`)
    // Cetak atau PDF: mendatar, selebar satu halaman. Dashboard juga setinggi satu halaman.
    xml = swap(xml, /<dimension /, m => `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${m}`)
    xml = swap(xml, /<pageSetup [^>]*?(?=\/>)/, m => `${m} fitToWidth="1" fitToHeight="${extra.onePage ? 1 : 0}"`)
    if (extra.onePage) xml = swap(xml, /<pageMargins [^>]*\/>/, () =>
      '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.3" bottom="0.3" header="0" footer="0"/>')
    if (extra.charts.length) {
      const n = ++drawings
      const own = extra.charts.map(chart => {
        const id = ++charts
        write(`xl/charts/chart${id}.xml`, chartXml(chart))
        type(`xl/charts/chart${id}.xml`, 'drawingml.chart')
        return id
      })
      write(`xl/drawings/drawing${n}.xml`, drawingXml(extra.charts))
      type(`xl/drawings/drawing${n}.xml`, 'drawing')
      write(`xl/drawings/_rels/drawing${n}.xml.rels`, relations(own.map((id, i) => [`rId${i + 1}`, 'chart', `../charts/chart${id}.xml`])))
      write(`xl/worksheets/_rels/sheet${index + 1}.xml.rels`, relations([['rId1', 'drawing', `../drawings/drawing${n}.xml`]]))
      xml = swap(xml, '</worksheet>', m => `<drawing xmlns:r="${NS.r}" r:id="rId1"/>${m}`)
    }
    write(path, xml)
  })
  if (types.length) write('[Content_Types].xml', swap(read('[Content_Types].xml'), '</Types>', m => types.join('') + m))
  return zipSync(files)
}
