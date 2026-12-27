// Pengganti confirm() bawaan: await ask({...}) dari mana saja, <Confirm/> dipasang sekali di akar.
import { T } from './i18n'
import { useEffect, useState } from 'react'
import { Sheet } from './motion'

type Ask = { title: string; body?: string; action: string; danger?: boolean }
type Pending = Ask & { done: (yes: boolean) => void }

let show: ((p: Pending) => void) | undefined

export const ask = (a: Ask) => new Promise<boolean>(done => show ? show({ ...a, done }) : done(false))

export function Confirm() {
  const [pending, setPending] = useState<Pending>()
  useEffect(() => {
    show = next => setPending(old => { old?.done(false); return next })
    return () => { show = undefined }
  }, [])
  if (!pending) return null
  let yes = false
  return <Sheet onClosed={() => { pending.done(yes); setPending(undefined) }}>{close =>
    <div className="sheet confirm" role="alertdialog" aria-modal="true" aria-labelledby="ask-title">
      <h2 id="ask-title">{pending.title}</h2>
      {pending.body && <p>{pending.body}</p>}
      <div className="actions">
        <button type="button" autoFocus onClick={close}>{T.common.cancel}</button>
        <button type="button" className={pending.danger ? 'destroy' : 'primary'} onClick={() => { yes = true; close() }}>{pending.action}</button>
      </div>
    </div>}
  </Sheet>
}
