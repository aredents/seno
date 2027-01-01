// Pembaruan aplikasi: kartu di Beranda (bisa ditunda) dan bagian di Tentang.
import { repo } from 'virtual:about'
import { lang, pending, updateCard, type Lang, type Release } from '@seno/core'
import { T } from './i18n'
import { Seg, today } from './ui'
import { check, install, later, native, setAuto, useUpdate, type Failed } from './updater'

type Key = 'check' | 'busy' | 'latest' | 'found' | 'update' | 'install' | 'loading' | 'download' | 'later' | 'auto' | 'on'
  | 'permission' | 'ready' | 'page' | 'dev' | 'fail' | 'hint' | 'webHint' | Failed

const TEXT: Record<Lang, Record<Key, string>> = {
  en: {
    check: 'Check for updates', busy: 'Checking…', latest: 'You have the latest version', found: 'Version {v} is available',
    update: 'Update', install: 'Install', loading: 'Downloading {p}%', download: 'Download', later: 'Later', auto: 'Check automatically', on: 'On',
    permission: 'Allow Seno to install apps, come back, then tap Install.', ready: 'If the installer did not open, tap Install.',
    page: 'Open the releases page', dev: 'Test mode: this installs the released Seno, not Seno Dev.', fail: 'Could not check. Try again when online.',
    hint: 'The automatic check contacts GitHub at most once a day. Your records are never sent. Updating keeps your data, but a backup is still wise.',
    webHint: 'Contacts GitHub only when tapped.',
    DOWNLOAD: 'Download failed. Check your connection and free space.', CHECKSUM: 'The downloaded file does not match the release. Try again.',
    PACKAGE: 'The downloaded file is not the expected Seno version.', FAILED: 'Could not install the update.',
  },
  id: {
    check: 'Cek versi baru', busy: 'Memeriksa…', latest: 'Sudah versi terbaru', found: 'Versi {v} tersedia',
    update: 'Perbarui', install: 'Pasang', loading: 'Mengunduh {p}%', download: 'Unduh', later: 'Nanti', auto: 'Cek otomatis', on: 'Aktif',
    permission: 'Izinkan Seno memasang aplikasi, kembali ke sini, lalu ketuk Pasang.', ready: 'Kalau pemasang tidak terbuka, ketuk Pasang.',
    page: 'Buka halaman rilis', dev: 'Mode uji: yang dipasang Seno rilis, bukan Seno Dev.', fail: 'Gagal memeriksa. Coba lagi saat online.',
    hint: 'Cek otomatis menghubungi GitHub paling banyak sekali sehari. Catatanmu tidak pernah dikirim. Data tetap ada saat diperbarui, tetapi backup tetap disarankan.',
    webHint: 'Menghubungi GitHub hanya saat diketuk.',
    DOWNLOAD: 'Gagal mengunduh. Periksa koneksi dan ruang kosong.', CHECKSUM: 'File unduhan tidak cocok dengan rilis. Coba lagi.',
    PACKAGE: 'File unduhan bukan versi Seno yang diminta.', FAILED: 'Pembaruan gagal dipasang.',
  },
  ja: {
    check: 'アップデートを確認', busy: '確認中…', latest: '最新バージョンです', found: 'バージョン{v}があります',
    update: '更新', install: 'インストール', loading: 'ダウンロード中 {p}%', download: 'ダウンロード', later: '後で', auto: '自動で確認', on: 'オン',
    permission: 'Senoによるアプリのインストールを許可し、戻って「インストール」をタップしてください。', ready: 'インストーラーが開かない場合は「インストール」をタップしてください。',
    page: 'リリースページを開く', dev: 'テストモード：Seno Devではなく、リリース版のSenoをインストールします。', fail: '確認できませんでした。オンラインで再度お試しください。',
    hint: '自動確認は1日1回までGitHubに接続します。記録は送信されません。更新してもデータは残りますが、バックアップをおすすめします。',
    webHint: 'タップした時だけGitHubに接続します。',
    DOWNLOAD: 'ダウンロードできませんでした。接続と空き容量を確認してください。', CHECKSUM: 'ダウンロードしたファイルがリリースと一致しません。もう一度お試しください。',
    PACKAGE: 'ダウンロードしたファイルは目的のSenoではありません。', FAILED: 'アップデートをインストールできませんでした。',
  },
}

const page = (v: string) => `https://github.com/${repo}/releases/tag/v${v}`

// Judul, catatan singkat, tombol. `onLater` hanya ada di kartu Beranda.
function Offer({ release, lines, onLater }: { release: Release; lines: number; onLater?: () => void }) {
  const t = TEXT[lang]
  const { install: run, dev } = useUpdate()
  const notes = (release.notes[lang] ?? release.notes.en ?? []).slice(0, lines)
  const loading = run.step === 'loading'
  const message = run.step === 'permission' ? t.permission : run.step === 'ready' ? t.ready : run.step === 'failed' ? t[run.code] : ''

  return <div className="offer">
    <h3>{t.found.replace('{v}', release.version)}</h3>
    {notes.length > 0 && <ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    {dev && <p>{t.dev}</p>}
    {message && <p className={run.step === 'failed' ? 'error' : undefined} role="status">{message}</p>}
    {run.step === 'failed' && <a className="link" href={page(release.version)} target="_blank" rel="noreferrer">{t.page}</a>}
    <div>
      {native
        ? <button type="button" className="primary" disabled={loading} onClick={() => install(release.version)}>
          {loading ? t.loading.replace('{p}', String(run.percent)) : run.step === 'idle' || run.step === 'failed' ? t.update : t.install}
        </button>
        : <a className="primary" href={page(release.version)} target="_blank" rel="noreferrer">{t.download}</a>}
      {onLater && <button type="button" disabled={loading} onClick={onLater}>{t.later}</button>}
    </div>
  </div>
}

export function UpdateCard() {
  const { memo, current } = useUpdate()
  const release = native ? updateCard(memo, current, today()) : undefined
  return release ? <section className="notice"><Offer release={release} lines={3} onLater={later} /></section> : null
}

export function Update() {
  const { memo, current, check: status } = useUpdate()
  if (!repo) return null
  const t = TEXT[lang]
  const release = pending(memo, current)

  return <div className="update">
    {release && <Offer release={release} lines={6} />}
    <button type="button" disabled={status === 'busy'} onClick={() => check(true)}>{status === 'busy' ? t.busy : t.check}</button>
    {(status === 'latest' || status === 'fail') && <p role="status">{status === 'latest' ? t.latest : t.fail}</p>}
    {native && <>
      <span>{t.auto}</span>
      <Seg options={{ on: t.on, off: T.settings.off }} value={memo.auto ? 'on' : 'off'} onChange={v => setAuto(v === 'on')} />
    </>}
    <small>{native ? t.hint : t.webHint}</small>
  </div>
}
