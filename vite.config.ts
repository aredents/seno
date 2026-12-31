import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Pustaka yang ikut masuk APK. Versi dan teks lisensi diambil dari node_modules saat build.
const LIBS = ['react', 'react-dom', 'scheduler', '@capacitor/core', '@capacitor/android', '@capacitor/app',
  '@capacitor-community/sqlite', 'jeep-sqlite', 'sql.js', 'read-excel-file', 'write-excel-file', 'fflate', 'worker-f', '@fontsource-variable/geist']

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
    // Pustaka native dari plugin SQLite, bukan paket npm. Zetetic mewajibkan lisensinya ditampilkan.
    const gradle = read('./node_modules/@capacitor-community/sqlite/android/build.gradle')
    const cipher = /sqlcipher-android:([\d.]+)/.exec(gradle)?.[1]
    if (!cipher) throw new Error('SQLCipher version not found')
    libs.push({ name: 'SQLCipher for Android', version: cipher, license: 'BSD-style', text: read('./licenses/sqlcipher-android.txt').trim() })
    return `export const version = ${JSON.stringify(JSON.parse(read('./package.json')).version)}
export const libs = ${JSON.stringify(libs)}
export const repo = ${JSON.stringify(process.env.GITHUB_REPOSITORY ?? '')}`
  },
})

// SQLite web (jeep-sqlite + wasm) hanya untuk browser, tidak ikut ke APK Android.
const webSqlite = (web: boolean): Plugin => {
  const wasm = new URL('./node_modules/sql.js/dist/sql-wasm.wasm', import.meta.url)
  const jeep = new URL('./node_modules/jeep-sqlite/dist/jeep-sqlite/', import.meta.url)
  const jeepFiles = () => readdirSync(jeep).filter(file => file.endsWith('.js'))
  return {
    name: 'web-sqlite',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        if (path === '/assets/sql-wasm.wasm') {
          res.setHeader('Content-Type', 'application/wasm')
          res.end(readFileSync(wasm))
        } else if (path.startsWith('/assets/jeep-sqlite/')) {
          const file = path.slice('/assets/jeep-sqlite/'.length)
          if (!/^[\w.-]+\.js$/.test(file) || !jeepFiles().includes(file)) return next()
          res.setHeader('Content-Type', 'text/javascript')
          res.end(readFileSync(new URL(file, jeep)))
        } else next()
      })
    },
    generateBundle() {
      if (!web) return
      this.emitFile({ type: 'asset', fileName: 'assets/sql-wasm.wasm', source: readFileSync(wasm) })
      for (const file of jeepFiles()) this.emitFile({ type: 'asset', fileName: `assets/jeep-sqlite/${file}`, source: readFileSync(new URL(file, jeep)) })
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), about(), webSqlite(mode !== 'android')],
}))
