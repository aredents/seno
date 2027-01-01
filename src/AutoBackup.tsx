// Baris backup otomatis di Pengaturan > Data: ketuk untuk memilih folder, saklar untuk mematikan.
import { useState } from 'react'
import { chooseFolder, stopAutoBackup, useAutoBackup } from './autoBackup'
import { stampOf } from './date'
import { T } from './i18n'

export function AutoBackup() {
  const { folder, at, failed } = useAutoBackup()
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState(false)
  const pick = async () => {
    setBusy(true)
    setRefused(false)
    try { await chooseFolder() } catch { setRefused(true) }
    setBusy(false)
  }
  const error = refused ? T.data.autoRefused : failed ? T.data.autoFailed : ''

  return <div className="remind">
    <button type="button" className="row" disabled={busy} onClick={pick}>
      <span>
        <b>{T.data.auto}</b>
        {error ? <small className="error" role="alert">{error}</small>
          : <small>{folder ? [folder.name, at ? T.data.lastBackup(stampOf(new Date(at))) : T.data.autoWaiting].join(T.common.separator) : T.settings.off}</small>}
      </span>
    </button>
    <button type="button" role="switch" className="switch" aria-checked={!!folder} aria-label={T.data.auto} disabled={busy} onClick={folder ? stopAutoBackup : pick}><i /></button>
  </div>
}
