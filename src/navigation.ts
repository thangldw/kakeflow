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

/**
 * Sidebar groups by what the user is doing: bring data in, keep the ledger, plan, check.
 * Home has no caption. A group with a caption can be folded; the group holding the open page always stays open.
 */
export const navigationSections: readonly { label: string | null; pages: readonly PageId[] }[] = [
  { label: null, pages: ['overview'] },
  { label: '取り込み', pages: ['import', 'capture', 'cards'] },
  { label: '台帳', pages: ['transactions', 'rules', 'recurring'] },
  { label: '計画', pages: ['budgets', 'investments', 'reports'] },
  { label: '確認・世帯', pages: ['audit', 'family'] },
]

const FOLDED_STORAGE_KEY = 'kakeflow.navFolded'

export function readFoldedSections(): readonly string[] {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(FOLDED_STORAGE_KEY) ?? '[]') as unknown
    const labels = new Set(navigationSections.flatMap((section) => section.label ? [section.label] : []))
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string' && labels.has(value)) : []
  } catch { return [] }
}

export function writeFoldedSections(labels: readonly string[]): void {
  try {
    if (labels.length === 0) globalThis.localStorage?.removeItem(FOLDED_STORAGE_KEY)
    else globalThis.localStorage?.setItem(FOLDED_STORAGE_KEY, JSON.stringify(labels))
  } catch { /* storage unavailable: folding simply is not remembered */ }
}
