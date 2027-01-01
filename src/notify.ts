// Jembatan ke NotifyPlugin.java. Pilihan pengingat milik HP ini, jadi tidak ikut backup.
import { Capacitor, registerPlugin } from '@capacitor/core'
import { L, reminderPlan, type Data, type ReminderPrefs } from '@seno/core'
import { today } from './ui'

type Status = { allowed: boolean; xiaomi: boolean }
export const Notify = registerPlugin<{
  sync(o: { plan: ReturnType<typeof reminderPlan> & { text: { channel: string; testTitle: string; testBody: string } } }): Promise<void>
  status(): Promise<Status>
  request(): Promise<Status>
  test(): Promise<void>
  open(o: { target: 'notifications' | 'autostart' | 'app' }): Promise<void>
}>('Notify')

const KEY = 'pengingat'
const START: ReminderPrefs = { evening: { on: false, at: 20 * 60 }, morning: { on: false, at: 7 * 60 }, due: { on: false, at: 9 * 60 } }
export function loadPrefs(): ReminderPrefs {
  try { return { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return START }
}
export const storePrefs = (prefs: ReminderPrefs) => localStorage.setItem(KEY, JSON.stringify(prefs))

export async function syncReminders(data: Data, prefs = loadPrefs()) {
  if (!Capacitor.isNativePlatform()) return
  // Nama channel dan teks tes ikut disimpan supaya sisi Android memakai bahasa yang sama.
  const { channel, testTitle, testBody } = L.reminder
  await Notify.sync({ plan: { ...reminderPlan(data, prefs, today()), text: { channel, testTitle, testBody } } })
}
