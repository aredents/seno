import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Pustaka yang ikut masuk APK. Versi dan teks lisensi diambil dari node_modules saat build.
const LIBS = ['react', 'react-dom', 'scheduler', '@capacitor/core', '@capacitor/android', '@capacitor/app',
  '@capacitor-community/sqlite', 'read-excel-file', 'write-excel-file', 'fflate', 'worker-f', '@fontsource-variable/geist']

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const about = (): Plugin => ({
  name: 'about',
  resolveId: id => id === 'virtual:about' ? '\0about' : undefined,
  load(id) {
    if (id !== '\0about') return
    const libs = LIBS.map(name => {
      const dir = `./node_modules/${name}/`
      const { version, license } = JSON.parse(read(dir + 'package.json'))
      return { name, version, license, text: read(dir + 'LICENSE').trim() }
    })
    return `export const version = ${JSON.stringify(JSON.parse(read('./package.json')).version)}
export const libs = ${JSON.stringify(libs)}`
  },
})

export default defineConfig({ base: './', plugins: [react(), about()] })
