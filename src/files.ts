import { Capacitor, registerPlugin } from '@capacitor/core'

// Plugin native sendiri (FilesPlugin.java): dialog "Simpan ke" bawaan Android, tanpa izin penyimpanan.
const Files = registerPlugin<{ save(o: { name: string; mime: string; data: string }): Promise<{ saved: boolean }> }>('Files')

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
    reader.onerror = () => reject(new Error('Gagal menyiapkan file'))
    reader.readAsDataURL(blob)
  })
  return (await Files.save({ name, mime: blob.type, data })).saved
}
