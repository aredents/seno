// Bahasa aplikasi: pilihan milik HP ini (tidak ikut backup), default Inggris.
import { setLang, type Lang } from '@seno/core'
import { en, type Text } from './en'
import { id } from './id'
import { ja } from './ja'

const TEXT: Record<Lang, Text> = { en, id, ja }
const KEY = 'bahasa'
export let T: Text = en

export function applyLang(lang: Lang) {
  setLang(lang)
  T = TEXT[lang]
  document.documentElement.lang = lang // juga menentukan bentuk huruf kanji
}
export function loadLang(): Lang {
  try { const saved = localStorage.getItem(KEY); return saved && Object.hasOwn(TEXT, saved) ? saved as Lang : 'en' } catch { return 'en' }
}
export function storeLang(lang: Lang) {
  localStorage.setItem(KEY, lang)
  applyLang(lang)
}
