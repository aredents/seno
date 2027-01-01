// Rekap bulanan: pratinjau gambar dan tombol simpan.
import { useEffect, useRef, useState } from 'react'
import { lang, monthRecap, type Data } from '@seno/core'
import { Blank } from './art'
import { monthName } from './date'
import { saveFile } from './files'
import { T } from './i18n'
import { drawRecap, FONT } from './recapImage'
import { today } from './ui'

export function RecapView({ data, month, notify }: { data: Data; month: string; notify: (text: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [busy, setBusy] = useState(false)
  const recap = monthRecap(data, month, today())
  const empty = !recap.count && !recap.saved

  useEffect(() => {
    let live = true
    const draw = () => { if (live && canvas.current) drawRecap(canvas.current, recap) }
    // Canvas tidak menunggu font sendiri.
    document.fonts.load(`600 40px ${FONT}`).then(draw, draw)
    return () => { live = false }
  }, [data, month, lang])

  const store = async () => {
    setBusy(true)
    try {
      const blob = await new Promise<Blob | null>(done => canvas.current!.toBlob(done, 'image/png'))
      if (!blob) throw new Error(T.file.prepare)
      if (await saveFile(`seno-recap-${month}.png`, blob)) notify(T.recap.done)
    } catch (e: any) { notify(String(e?.message ?? e)) }
    setBusy(false)
  }

  if (empty) return <Blank art="chart" text={T.recap.empty} />
  return <div className="recap">
    <canvas ref={canvas} role="img" aria-label={T.recap.title + ', ' + monthName(month)} />
    <button type="button" className="primary" disabled={busy} onClick={store}>{T.recap.save}</button>
  </div>
}
