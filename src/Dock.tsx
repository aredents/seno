import { T } from './i18n'
import { Svg } from './icons'

export type Tab = 'home' | 'history' | 'chart' | 'more'
const TABS: Tab[] = ['home', 'history', 'chart', 'more']
const NAV: Record<Tab, string> = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', history: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3', chart: 'M5 20v-7M12 20V4M19 20v-11', more: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z' }

export function Dock({ tab, go, add, disabled }: { tab: Tab; go: (t: Tab) => void; add: () => void; disabled: boolean }) {
  return (
      <div className="dock">
        <nav>
          <i style={{ transform: `translateX(${TABS.indexOf(tab) * 100}%)` }} />
          {TABS.map(k => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><Svg d={NAV[k]} />{T.app.tabs[k]}</button>)}
        </nav>
        <button className="fab" aria-label={T.app.record} disabled={disabled} onClick={add}><Svg d="M12 5v14M5 12h14" /></button>
      </div>
  )
}
