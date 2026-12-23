import { CalendarDays, Camera, Clock3, CreditCard, Goal, Home, Import, ShieldCheck, Sparkles, TrendingUp, Users, WalletCards } from 'lucide-react'
import type { NavigationItem, PageId } from './types'

// Full-mode pages in sidebar order. Labels are Japanese source strings passed through the i18n helpers.
export const navigation: readonly NavigationItem[] = [
  { id: 'overview', label: 'ホーム', icon: Home },
  { id: 'import', label: 'インポート', icon: Import },
  { id: 'capture', label: '撮影 Inbox', icon: Camera },
  { id: 'cards', label: 'カード照合', icon: CreditCard },
  { id: 'transactions', label: '取引', icon: WalletCards },
  { id: 'rules', label: '分類ルール', icon: Sparkles },
  { id: 'recurring', label: '定期取引・固定費', icon: Clock3 },
  { id: 'budgets', label: '予算・目標', icon: Goal },
  { id: 'investments', label: '資産・投資', icon: TrendingUp },
  { id: 'reports', label: 'カレンダー・レポート', icon: CalendarDays },
  { id: 'audit', label: '監査・証跡', icon: ShieldCheck },
  { id: 'family', label: '家族スペース', icon: Users },
]

/** What the sidebar offers in Full mode, next to Settings at its foot. */
export const MAIN_PAGES: readonly PageId[] = ['overview', 'import', 'transactions']

/** Everything else runs in the background; Settings lists it for the rare visit. */
export const FEATURE_PAGES: readonly PageId[] = navigation.map((item) => item.id).filter((id) => !MAIN_PAGES.includes(id))

/** The sidebar entry that stays lit while a page is open. */
export function menuPageFor(page: PageId): PageId {
  return MAIN_PAGES.includes(page) ? page : page === 'capture' ? 'import' : 'settings'
}
