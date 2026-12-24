import { ChevronRight, Wrench } from 'lucide-react'
import { useId, useState } from 'react'
import { localize, useI18n, type AppLocale } from '../../i18n'
import { FEATURE_PAGES, navigation } from '../../navigation'
import type { DashboardPreferencesDto } from '../../platform/types'
import type { PageId } from '../../types'
import { KakeChanFace } from '../simple/KakeChan'
import { KAKE_CHAN_TIPS } from '../simple/kakeChanMood'
import type { UiMode } from '../simple/uiMode'
import { SETTINGS_ART, type SettingsArt } from './settingsArt'
import './settings.css'

export function ArtTile({ art }: { readonly art: SettingsArt }) {
  return <span className="cat-icon cat-icon--art" style={{ background: SETTINGS_ART[art].tile }} aria-hidden="true"><svg viewBox="0 0 40 40">{SETTINGS_ART[art].art}</svg></span>
}

/** The cat opens the page; tapping her gives a money tip, as on the home page. */
export function SettingsHello({ name }: { readonly name: string | null }) {
  const [tip, setTip] = useState<number | null>(null)
  return <section className={`settings-hello${tip === null ? '' : ' kake-chan-tip'}`} aria-label={localize('カケちゃん')}>
    <button type="button" className="kake-chan-button" aria-label={localize('カケちゃんのひとことヒント')} onClick={() => setTip((current) => ((current ?? -1) + 1) % KAKE_CHAN_TIPS.length)}><KakeChanFace mood="happy" key={tip ?? 'hello'} /></button>
    <div aria-live="polite">
      <strong>{tip === null ? <>{localize('こんにちは')}{name && `, ${name}`}!</> : localize('ヒント')}</strong>
      <p>{tip === null ? localize('使いやすいように、ここで整えましょう。') : localize(KAKE_CHAN_TIPS[tip])}</p>
    </div>
  </section>
}

const HIGHLIGHTS: Partial<Record<PageId, { readonly art: SettingsArt; readonly about: () => string }>> = {
  recurring: { art: 'fixed', about: () => localize('毎月かならず出ていくお金') },
  budgets: { art: 'budgets', about: () => localize('月の上限と貯金の目標') },
  investments: { art: 'assets', about: () => localize('株・投信と純資産') },
  reports: { art: 'reports', about: () => localize('支払い予定と月のまとめ') },
}

/** Four pages worth a visit; the rest is bookkeeping the app does by itself and stays folded. */
export function FeatureTiles({ pendingReceipts, onOpen }: { readonly pendingReceipts: number; readonly onOpen: (page: PageId) => void }) {
  const pages = navigation.filter((item) => FEATURE_PAGES.includes(item.id))
  const rare = pages.filter((item) => !HIGHLIGHTS[item.id])
  return <section className="settings-features" aria-label={localize('ほかの機能')}>
    <ul className="settings-tiles">{pages.map((item) => {
      const look = HIGHLIGHTS[item.id]
      return look && <li key={item.id}><button type="button" aria-label={localize(item.label)} onClick={() => onOpen(item.id)}><ArtTile art={look.art} /><strong>{localize(item.label)}</strong><small>{look.about()}</small></button></li>
    })}</ul>
    <details className="settings-rare"><summary><Wrench size={14} aria-hidden="true" />{localize('めったに使わない道具')} ({rare.length})</summary>
      <ul>{rare.map((item) => <li key={item.id}><button type="button" aria-label={localize(item.label)} onClick={() => onOpen(item.id)}>{localize(item.label)}{item.id === 'capture' && pendingReceipts > 0 && <b>{pendingReceipts}</b>}<ChevronRight size={14} aria-hidden="true" /></button></li>)}</ul>
    </details>
  </section>
}

function Choices<T extends string>({ label, value, options, onChange }: { readonly label: string; readonly value: T; readonly options: readonly { readonly value: T; readonly label: string; readonly art?: SettingsArt; readonly about?: string }[]; readonly onChange: (value: T) => void }) {
  const id = useId()
  return <div className="settings-choice" role="group" aria-labelledby={id}>
    <span id={id}>{label}</span>
    <div className={options.some((option) => option.art) ? 'settings-pictures' : 'settings-pills'}>{options.map((option) => <button key={option.value} type="button" aria-label={option.label} aria-pressed={value === option.value} onClick={() => { if (value !== option.value) onChange(option.value) }}>
      {option.art && <ArtTile art={option.art} />}<strong>{option.label}</strong>{option.about && <small>{option.about}</small>}
    </button>)}</div>
  </div>
}

export interface AppearanceCardProps {
  readonly preferences: Pick<DashboardPreferencesDto, 'theme' | 'density'>
  readonly onPreferencesChanged: (change: Partial<Pick<DashboardPreferencesDto, 'theme' | 'density'>>) => void
  readonly mode?: UiMode
  readonly onModeChange?: (mode: UiMode) => void
  readonly withDensity: boolean
}

export function AppearanceCard({ preferences, onPreferencesChanged, mode, onModeChange, withDensity }: AppearanceCardProps) {
  const { locale, setLocale } = useI18n()
  return <section className="simple-card settings-look" aria-label={localize('見た目')}>
    <h2>{localize('見た目')}</h2>
    <Choices<AppLocale> label={localize('言語')} value={locale} onChange={setLocale} options={[{ value: 'ja', label: localize('日本語') }, { value: 'en', label: localize('English') }, { value: 'vi', label: localize('Tiếng Việt') }]} />
    <Choices label={localize('テーマ')} value={preferences.theme} onChange={(theme) => onPreferencesChanged({ theme })} options={[{ value: 'LIGHT', label: localize('ライト'), art: 'LIGHT' }, { value: 'DARK', label: localize('ダーク'), art: 'DARK' }, { value: 'SYSTEM', label: localize('システム'), art: 'SYSTEM' }]} />
    {mode && onModeChange && <Choices label={localize('表示モード')} value={mode} onChange={onModeChange} options={[{ value: 'simple', label: localize('かんたん'), art: 'simple', about: localize('大事な数字だけ') }, { value: 'full', label: localize('詳細'), art: 'full', about: localize('すべての機能') }]} />}
    {withDensity && <Choices label={localize('密度')} value={preferences.density} onChange={(density) => onPreferencesChanged({ density })} options={[{ value: 'COMFORTABLE', label: localize('標準') }, { value: 'COMPACT', label: localize('コンパクト') }]} />}
  </section>
}
