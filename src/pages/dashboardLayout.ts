import type { DashboardPreferencesDto, DashboardWidgetIdDto } from '../platform'

export const dashboardTemplateLabels: Record<DashboardPreferencesDto['template'], string> = {
  FINANCIAL_OVERVIEW: '財務概要',
  HOUSEHOLD_LEDGER: '家計簿',
  ASSETS_LIABILITIES: '資産・負債',
  CARD_RECONCILIATION: 'カード照合',
  CASH_FLOW: 'キャッシュフロー',
}

export const dashboardWidgetLabels: Record<DashboardWidgetIdDto, string> = {
  TREND: '収支の推移',
  SPENDING: 'カテゴリ別支出',
  RECENT: '最近の取引',
  CARDS: 'カード支払い',
}

export const dashboardTemplateWidgetOrder: Record<DashboardPreferencesDto['template'], readonly DashboardWidgetIdDto[]> = {
  FINANCIAL_OVERVIEW: ['TREND', 'SPENDING', 'RECENT', 'CARDS'],
  HOUSEHOLD_LEDGER: ['SPENDING', 'RECENT', 'TREND', 'CARDS'],
  ASSETS_LIABILITIES: ['TREND', 'SPENDING', 'CARDS', 'RECENT'],
  CARD_RECONCILIATION: ['CARDS', 'RECENT', 'TREND', 'SPENDING'],
  CASH_FLOW: ['TREND', 'RECENT', 'CARDS'],
}

export type DashboardPreferenceChange = Partial<Pick<DashboardPreferencesDto, 'template' | 'theme' | 'density'>> & {
  readonly widgetOrder?: readonly DashboardWidgetIdDto[]
  readonly hiddenWidgets?: readonly DashboardWidgetIdDto[]
}

export function exhaustiveWidgetOrder(template: DashboardPreferencesDto['template']): DashboardWidgetIdDto[] {
  const preferred = dashboardTemplateWidgetOrder[template]
  return [...preferred, ...(['TREND', 'SPENDING', 'RECENT', 'CARDS'] as const).filter((widget) => !preferred.includes(widget))]
}

export function activeDashboardLayout(preferences: DashboardPreferencesDto) {
  return preferences.templateLayouts[preferences.template]
}

export function effectiveHiddenWidgets(preferences: DashboardPreferencesDto): DashboardWidgetIdDto[] {
  const layout = activeDashboardLayout(preferences)
  const available = layout.widgetOrder.filter((widget) => dashboardTemplateWidgetOrder[preferences.template].includes(widget))
  return available.some((widget) => !layout.hiddenWidgets.includes(widget))
    ? [...layout.hiddenWidgets]
    : layout.hiddenWidgets.filter((widget) => widget !== available[0])
}
