// Cek versi baru di GitHub Releases. Hanya saat diketuk, tidak ada data yang dikirim.
import { repo, version } from 'virtual:about'
import { useState } from 'react'
import { lang, type Lang } from '@seno/core'

const TEXT: Record<Lang, Record<'check' | 'busy' | 'latest' | 'found' | 'get' | 'fail' | 'hint', string>> = {
  en: { check: 'Check for updates', busy: 'Checking…', latest: 'You have the latest version', found: 'Version {v} is available', get: 'Download', fail: 'Could not check. Try again when online.', hint: 'Contacts GitHub only when tapped. Save a backup, then install over this app.' },
  id: { check: 'Cek versi baru', busy: 'Memeriksa…', latest: 'Sudah versi terbaru', found: 'Versi {v} tersedia', get: 'Unduh', fail: 'Gagal memeriksa. Coba lagi saat online.', hint: 'Menghubungi GitHub hanya saat diketuk. Simpan backup, lalu pasang menimpa aplikasi ini.' },
  ja: { check: 'アップデートを確認', busy: '確認中…', latest: '最新バージョンです', found: 'バージョン{v}があります', get: 'ダウンロード', fail: '確認できませんでした。オンラインで再度お試しください。', hint: 'タップした時だけGitHubに接続します。バックアップを保存して、上書きインストールしてください。' },
}

const newer = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true }) > 0

export function Update() {
  const [state, setState] = useState<{ kind: 'idle' | 'busy' | 'latest' | 'fail' } | { kind: 'found'; v: string; url: string }>({ kind: 'idle' })
  if (!repo) return null
  const t = TEXT[lang]
  const check = async () => {
    setState({ kind: 'busy' })
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { signal: AbortSignal.timeout(10_000) })
      if (!r.ok) throw new Error(String(r.status))
      const v = /^v(\d+\.\d+\.\d+)$/.exec((await r.json()).tag_name)?.[1]
      if (!v) throw new Error('tag')
      // Alamat unduhan disusun sendiri, tidak diambil dari jawaban server.
      setState(newer(v, version) ? { kind: 'found', v, url: `https://github.com/${repo}/releases/tag/v${v}` } : { kind: 'latest' })
    } catch { setState({ kind: 'fail' }) }
  }
  return <div className="update" aria-live="polite">
    {state.kind === 'found'
      ? <><p>{t.found.replace('{v}', state.v)}</p><a href={state.url} target="_blank" rel="noreferrer">{t.get}</a></>
      : <button type="button" disabled={state.kind === 'busy'} onClick={check}>{state.kind === 'busy' ? t.busy : t.check}</button>}
    {(state.kind === 'latest' || state.kind === 'fail') && <p>{t[state.kind]}</p>}
    <small>{t.hint}</small>
  </div>
}
