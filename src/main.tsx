import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { defineCustomElements as jeepSqlite } from 'jeep-sqlite/loader'
import '@fontsource-variable/geist'
import './styles/index.css'
import { App } from './App'
import { Confirm } from './confirm'
import { applyLang, loadLang } from './i18n'

jeepSqlite(window)
applyLang(loadLang())

createRoot(document.getElementById('root')!).render(<StrictMode><App /><Confirm /></StrictMode>)
