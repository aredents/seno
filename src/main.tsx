import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './styles/index.css'
import { App } from './App'
import { Gate } from './device'
import { Confirm } from './confirm'
import { applyLang, loadLang } from './i18n'

applyLang(loadLang())

createRoot(document.getElementById('root')!).render(<StrictMode><Gate><App /><Confirm /></Gate></StrictMode>)
