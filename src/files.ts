import { T } from './i18n'
import { Capacitor, registerPlugin } from '@capacitor/core'

// Plugin native sendiri (FilesPlugin.java): dialog "Simpan ke" bawaan Android, tanpa izin penyimpanan.
export const Files = registerPlugin<{
  save(o: { name: string; mime: string; data: string }): Promise<{ saved: boolean }>
  // Untuk backup otomatis. uri kosong berarti pemilih folder ditutup.
  pickFolder(): Promise<{ uri?: string; name?: string }>
  listFolder(o: { folder: string }): Promise<{ names: string[] }>
  writeToFolder(o: { folder: string; name: string; text: string }): Promise<{ name: string }>
  deleteFromFolder(o: { folder: string; names: string[] }): Promise<void>
  releaseFolder(o: { folder: string }): Promise<void>
}>('Files')

export async function saveFile(name: string, blob: Blob) {
  if (!Capacitor.isNativePlatform()) { // pratinjau browser
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
    a.click()
    URL.revokeObjectURL(a.href)
    return true
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error(T.file.prepare))
    reader.readAsDataURL(blob)
  })
  // Pesan dari sisi Android berbahasa Inggris; yang tampil ke pengguna diterjemahkan lewat kodenya.
  return (await Files.save({ name, mime: blob.type, data }).catch(e => { throw new Error(e?.code === 'CLOSED' ? T.file.closed : T.file.save) })).saved
}
