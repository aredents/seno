// Gambar rekap di canvas: yang tampil di layar sama persis dengan yang disimpan.
import { L, type Recap } from '@seno/core'
import { T } from './i18n'
import { monthName } from './date'
import { rupiah } from './ui'

const W = 1080, P = 72, TEXT = '#F2F2F3', MUTED = '#8E8E92', IN = '#8FBF9A', RED = '#DF8A8A'
const TONES = ['#F2F2F3', '#A4A4A9', '#68686D', '#333337']
export const FONT = '"Geist Variable",system-ui,sans-serif'

function paint(c: CanvasRenderingContext2D, r: Recap) {
  let y = 0
  const write = (s: string, x: number, at: number, size: number, color = TEXT, max = W - P * 2, align: CanvasTextAlign = 'left') => {
    c.font = `${size >= 48 ? 600 : 450} ${size}px ${FONT}`
    c.fillStyle = color
    c.textAlign = align
    // Nama panjang dipotong, bukan dipipihkan.
    let t = s
    while (t.length > 1 && c.measureText(t).width > max) t = t.replace(/.…?$/, '…')
    c.fillText(t, x, at)
  }
  const box = (x: number, at: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, at, w, h, Math.min(h / 2, 8))
    c.fill()
  }
  const head = (s: string) => { y += 40; box(P, y, W - P * 2, 2, '#222225'); y += 72; write(s, P, y, 34, MUTED); y += 24 }
  const versus = (now: number, before: number) => !before ? T.chart.isNew : now === before ? T.chart.same : `${now > before ? '↑' : '↓'} ${rupiah(Math.abs(now - before))}`

  write('Seno', P, y = 104, 36)
  write(T.recap.title, W - P, y, 32, MUTED, 600, 'right')
  write(monthName(r.month), P, y += 112, 72)
  write(r.running ? T.chart.vsUntil(monthName(r.prev), r.days) : T.chart.vs(monthName(r.prev)), P, y += 52, 30, MUTED)

  const net = r.income - r.expense
  write(T.chart.net, P, y += 96, 34, MUTED)
  write(`${net < 0 ? '−' : net > 0 ? '+' : ''}${rupiah(Math.abs(net))}`, P, y += 104, 96, net < 0 ? RED : TEXT)

  y += 88
  const half = (W - P * 2) / 2 - 24
  const sides = [[L.kind.income, r.income, r.prevIncome, IN], [L.kind.expense, r.expense, r.prevExpense, TEXT]] as const
  sides.forEach(([name, now, before, color], i) => {
    const x = P + i * (half + 48)
    write(name, x, y, 32, MUTED, half)
    write(rupiah(now), x, y + 68, 52, color, half)
    write(versus(now, before), x, y + 116, 28, MUTED, half)
  })
  y += 116

  const line = (name: string, value: string, color = TEXT) => {
    write(name, P, y += 60, 32, MUTED, 500)
    write(value, W - P, y, 32, color, 420, 'right')
  }
  head(T.recap.summary)
  line(T.recap.count, String(r.count))
  line(T.recap.daily, rupiah(r.daily))
  if (r.biggest) line(`${T.recap.biggest} · ${r.biggest.name}`, rupiah(r.biggest.amount))
  if (r.budgets) line(T.more.pages.budget, T.recap.budget(r.over, r.budgets), r.over ? RED : IN)
  if (r.saved) line(T.recap.saved, `${r.saved < 0 ? '−' : ''}${rupiah(Math.abs(r.saved))}`)

  if (r.expense) {
    head(T.chart.byCategory)
    const top = r.categories.slice(0, 5).map(x => ({ name: x.category?.name ?? T.chart.noCategory, amount: x.amount }))
    const others = r.categories.slice(5).reduce((n, x) => n + x.amount, 0)
    if (others) top.push({ name: T.recap.others, amount: others })
    const max = Math.max(...top.map(x => x.amount))
    for (const x of top) {
      write(x.name, P, y += 60, 32, TEXT, 500)
      write(rupiah(x.amount), W - P, y, 32, TEXT, 420, 'right')
      box(P, y += 20, W - P * 2, 10, '#1B1B1D')
      box(P, y, Math.max(10, (W - P * 2) * x.amount / max), 10, '#A4A4A9')
      y += 10
    }

    head(T.common.priority)
    let x = P
    r.priority.forEach((p, i) => {
      if (!p.amount) return
      const w = (W - P * 2) * p.amount / r.expense
      box(x, y + 8, Math.max(4, w - 4), 16, TONES[i]!)
      x += w
    })
    y += 24
    r.priority.forEach((p, i) => {
      if (!p.amount) return
      box(P, y + 40, 20, 20, TONES[i]!)
      write(`${p.name} · ${Math.round(p.amount / r.expense * 100)}%`, P + 40, y += 60, 32, MUTED, 500)
      write(rupiah(p.amount), W - P, y, 32, TEXT, 420, 'right')
    })
  }
  return y + P
}

export function drawRecap(canvas: HTMLCanvasElement, r: Recap) {
  const c = canvas.getContext('2d')!
  canvas.width = W
  canvas.height = 3000
  canvas.height = Math.ceil(paint(c, r)) // lukis sekali untuk mengukur, lalu ulang di ukuran pas
  c.fillStyle = '#0A0A0B'
  c.fillRect(0, 0, W, canvas.height)
  paint(c, r)
}
