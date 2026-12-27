import { en, type Messages } from './en'
import { id } from './id'
import { ja } from './ja'

export type { Messages }
export type Lang = 'en' | 'id' | 'ja'
export const LANGS: Record<Lang, string> = { en: 'English', id: 'Bahasa Indonesia', ja: '日本語' }
export const MESSAGES: Record<Lang, Messages> = { en, id, ja }

// Bahasa aktif. Default Inggris, tidak ikut bahasa HP.
export let lang: Lang = 'en'
export let L: Messages = en
export function setLang(next: Lang) {
  lang = next
  L = MESSAGES[next]
}
