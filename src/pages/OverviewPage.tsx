import { useState } from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Camera, ChevronDown, ChevronUp, CircleDollarSign, CreditCard, FileCheck2, GripVertical, Home, Import, LayoutDashboard, Settings, TrendingUp, WalletCards } from 'lucide-react'
import { cardSettlements, categoryData, spendingTrend, transactions } from '../data'
import { HomeActionCenter } from '../features/actions/HomeActionCenter'
import { pageForAction } from '../features/actions/actionCenterModel'
import { toTransactionViewModel } from '../features/transactions/transactionViewModel'
import { budgetUsage, currentMonthMetrics, savings, savingsRate } from '../metrics'
import type { AttributionScopeDto, CardSettlementDto, DashboardMonthlyTotalsDto, DashboardPreferencesDto, DashboardWidgetIdDto, ImportRunCountsDto, TransactionRowDto } from '../platform'
import type { PageId, Transaction } from '../types'
import { CategoryIcon, IconTile } from '../features/simple/categoryLook'
import { localize, useI18n } from '../i18n'
import { formatDateLabel, formatMonthLabel } from '../monthLabel'
import { showToast } from '../toast'
import { SecondaryCurrencySummary } from '../features/gemini/GeminiFeatureSuite'
import { yen } from './yen'
import type { DashboardPreferenceChange } from './dashboardLayout'
import { activeDashboardLayout, dashboardTemplateLabels, dashboardTemplateWidgetOrder, dashboardWidgetLabels, effectiveHiddenWidgets, exhaustiveWidgetOrder } from './dashboardLayout'
import { KpiCard } from './KpiCard'
import { PageHeader } from './PageHeader'
import { periodFromMonth } from './period'

/** Nothing is drawn for zero; a small amount stays visible. */
const barHeight = (value: number, max: number) => value > 0 ? Math.max(3, value / max * 100) : 0

function TrendChart({ data = spendingTrend.slice(-6).map((point) => ({ month: point.month, income: point.income * 1000, expense: point.expense * 1000 })), incomeLabel = localize("収入"), expenseLabel = localize("支出") }: { data?: readonly { month: string; income: number; expense: number }[]; incomeLabel?: string; expenseLabel?: string }) {
  const { locale, localeCode, text } = useI18n()
  if (data.length === 0) return <p className="empty-state">{localize("トレンドを表示する取引はまだありません。")}</p>
  const max = Math.max(1, ...data.flatMap((point) => [point.income, point.expense]))
  const periodLabel = locale === 'ja' ? localize(`直近${data.length}か月`) : locale === 'vi' ? `${data.length} tháng` : `${data.length} months`
  const chartLabel = locale === 'ja' ? `${periodLabel}の${text(incomeLabel)}と${text(expenseLabel)}` : locale === 'vi' ? `${periodLabel}: ${text(incomeLabel)} và ${text(expenseLabel)}` : `${periodLabel}: ${text(incomeLabel)} and ${text(expenseLabel)}`
  const displayMonth = (value: string) => value.includes('-') ? new Intl.DateTimeFormat(localeCode, { month: 'short' }).format(new Date(`${value}-01T12:00:00`)) : value
  return (
    <div className="chart-wrap chart-bars" role="img" aria-label={chartLabel}>
      <div className="bar-grid" aria-hidden="true">{[1, .75, .5, .25].map((line) => <i key={line} style={{ bottom: `${line * 100}%` }} />)}</div>
      <div className="bar-columns">{data.map((point) => <div className="bar-month" key={point.month} aria-label={`${point.month}: ${text(incomeLabel)} ${yen(point.income)}, ${text(expenseLabel)} ${yen(point.expense)}`}><div className="bar-pair"><span className="bar-income" style={{ height: `${barHeight(point.income, max)}%` }} /><span className="bar-expense" style={{ height: `${barHeight(point.expense, max)}%` }} /></div><small>{displayMonth(point.month)}</small></div>)}</div>
      <table className="visually-hidden"><caption>{chartLabel}</caption><thead><tr><th>{locale === 'ja' ? localize("月") : text('対象月')}</th><th>{text(incomeLabel)}</th><th>{text(expenseLabel)}</th></tr></thead><tbody>{data.map((point) => <tr key={`table-${point.month}`}><th>{point.month}</th><td>{point.income}{locale === 'ja' ? localize("円") : ' JPY'}</td><td>{point.expense}{locale === 'ja' ? localize("円") : ' JPY'}</td></tr>)}</tbody></table>
    </div>
  )
}

function SpendingCard({ expense = currentMonthMetrics.expense, categories, onDetails }: { expense?: number; categories?: readonly { name: string; amount: number }[]; onDetails: () => void }) {
  const { text } = useI18n()
  const source = categories ? categories.filter((item) => item.amount > 0).slice(0, 6) : categoryData
  const categoryTotal = source.reduce((total, item) => total + item.amount, 0)
  const legend = source.map((item) => ({ ...item, pct: categoryTotal > 0 ? Math.round(item.amount / categoryTotal * 100) : 0 }))
  const max = Math.max(1, ...legend.map((item) => item.amount))
  return (
    <article className="panel spending-card">
      <div className="panel-head"><div><h2>{text('カテゴリ別支出')}</h2><p>{text('発生ベース')} · {yen(expense)}</p></div><button className="text-btn" onClick={onDetails}>{text('詳細を見る')} <ArrowRight size={14} /></button></div>
      <div className="category-bars">{legend.length > 0 ? legend.map((item) => <button type="button" onClick={onDetails} key={item.name}><CategoryIcon name={item.name} /><span>{text(item.name)}<strong>{yen(item.amount)}</strong></span><i><b style={{ width: `${Math.max(4, item.amount / max * 100)}%` }} /></i></button>) : <p className="empty-state">—</p>}</div>
    </article>
  )
}

/** The home page shows the latest transactions as plain rows; the ledger page has every detail. */
function RecentRows({ rows }: { rows: readonly Transaction[] }) {
  const { text } = useI18n()
  return <ul className="home-rows">{rows.slice(0, 7).map((tx) => <li key={tx.id}>
    <CategoryIcon name={tx.transactionType === 'TRANSFER' ? 'transfer' : tx.category} />
    <span><strong>{tx.merchant}</strong><small>{text(tx.date)} ・ {text(tx.category)}</small></span>
    <b className={tx.amount > 0 ? 'amount-positive' : ''}>{yen(tx.amount)}</b>
  </li>)}</ul>
}

const HOME_CARD_LIMIT = 4

function ReconciliationMini({ liveCards, desktop, onOpen }: { liveCards: readonly CardSettlementDto[]; desktop: boolean; onOpen: () => void }) {
  const { localeCode, text } = useI18n()
  const cards = desktop ? liveCards.map((card) => ({
    id: card.id, name: card.cardName, dueDate: card.paymentDueOn ?? card.periodEnd, statement: card.statementAmountJpy,
    status: card.reconciliationStatus === 'FULLY_RECONCILED' ? 'reconciled' as const : card.reconciliationStatus === 'PARTIALLY_RECONCILED' || card.eligiblePayments.length > 0 ? 'possible' as const : 'pending' as const,
  })).sort((left, right) => right.dueDate.localeCompare(left.dueDate)) : cardSettlements.map((card) => ({ ...card, id: card.name }))
  return (
    <article className="panel reconciliation">
      <div className="panel-head"><div><h2>{text('カード支払い')}</h2></div><button className="text-btn" onClick={onOpen}>{text('すべて見る')} <ArrowRight size={14} /></button></div>
      {cards.length > 0 ? <ul className="home-rows">{cards.slice(0, HOME_CARD_LIMIT).map((card) => <li key={card.id}>
        <IconTile icon={CreditCard} tone="sky" />
        <span><strong>{card.name}</strong><small>{/^\d{4}-\d{2}-\d{2}$/.test(card.dueDate) ? formatDateLabel(card.dueDate, localeCode) : text(card.dueDate)} ・ {text(card.status === 'reconciled' ? localize("全額照合") : card.status === 'possible' ? localize("一部・候補あり") : localize("引落待ち"))}</small></span>
        <b>{yen(card.statement)}</b>
      </li>)}</ul> : <p className="empty-state">{localize("カード明細はまだありません。")}</p>}
    </article>
  )
}

function DashboardDataQuality({ counts, desktop, onOpenImport }: { counts: ImportRunCountsDto | null; desktop: boolean; onOpenImport: () => void }) {
  const { localeCode, text } = useI18n()
  const data = desktop ? counts : { sourceDocuments: 15, sourceRecords: 1_286, pendingCandidates: 4, readyCandidates: 2, failed: 0, latestSuccessfulImportAt: '2026-07-12T14:55:16Z', latestSourceFilename: 'mufg_smbc_202607.csv', latestSourceType: 'MANUAL_UPLOAD', distinctSourceTypes: 5 } as ImportRunCountsDto
  const reviewCount = (data?.pendingCandidates ?? 0) + (data?.readyCandidates ?? 0)
  const state = !data || data.sourceDocuments === 0 ? localize("原本データなし") : data.failed > 0 ? localize("取込エラーあり") : reviewCount > 0 ? localize("確認待ちあり") : localize("確認済みデータを反映")
  const latest = data?.latestSuccessfulImportAt ? new Intl.DateTimeFormat(localeCode, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.latestSuccessfulImportAt)) : text('まだありません')
  return <section className="panel dashboard-data-quality" aria-labelledby="dashboard-data-quality-title">
    <div className="panel-head"><div><h2 id="dashboard-data-quality-title">{text('データ品質')}</h2><p>{text(desktop ? localize("この端末の原本・取込・確認状態") : localize("ブラウザプレビュー用のサンプル状態"))}</p></div><b className={data?.failed ? 'error' : reviewCount ? 'review' : 'ready'}>{text(state)}</b></div>
    <div className="data-quality-grid"><div><span>{text('最終確定取込')}</span><strong>{latest}</strong><small>{data?.latestSourceFilename ?? text('原本未登録')}{data?.latestSourceType ? ` ・ ${data.latestSourceType}` : ''}</small></div><div><span>{text('原本とソース行')}</span><strong>{data?.sourceDocuments ?? 0}{text('原本')}</strong><small>{(data?.sourceRecords ?? 0).toLocaleString(localeCode)}{text('行')} ・ {data?.distinctSourceTypes ?? 0}{text('種類')}</small></div><div><span>{text('確認待ち候補')}</span><strong>{reviewCount}{text('件')}</strong><small>{text('確定するまでダッシュボード集計外')}</small></div><div><span>{text('失敗した取込')}</span><strong>{data?.failed ?? 0}{text('件')}</strong><small>{text('再実行または原本確認が必要')}</small></div></div>
    <button className="secondary-btn" onClick={onOpenImport}>{text('インポート Inboxを確認')} <ArrowRight size={14} /></button>
  </section>
}

function DashboardControls({ preferences, disabled, onChange }: { preferences: DashboardPreferencesDto; disabled: boolean; onChange: (change: DashboardPreferenceChange) => void }) {
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorBaseline, setEditorBaseline] = useState<{ widgetOrder: readonly DashboardWidgetIdDto[]; hiddenWidgets: readonly DashboardWidgetIdDto[] } | null>(null)
  const [dragging, setDragging] = useState<DashboardWidgetIdDto | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const layout = activeDashboardLayout(preferences)
  const available = layout.widgetOrder.filter((widget) => dashboardTemplateWidgetOrder[preferences.template].includes(widget))
  const effectiveHidden = effectiveHiddenWidgets(preferences)
  const visibleCount = available.filter((widget) => !effectiveHidden.includes(widget)).length
  const visibleWidgets = available.filter((widget) => !effectiveHidden.includes(widget))
  const hiddenWidgets = available.filter((widget) => effectiveHidden.includes(widget))
  const move = (widget: DashboardWidgetIdDto, target: DashboardWidgetIdDto) => {
    if (widget === target) return
    const next = [...layout.widgetOrder]
    const from = next.indexOf(widget)
    const to = next.indexOf(target)
    next.splice(from, 1)
    next.splice(to, 0, widget)
    onChange({ widgetOrder: next })
    const position = next.filter((item) => available.includes(item)).indexOf(widget) + 1
    setAnnouncement(localize(`${localize(dashboardWidgetLabels[widget])}を${position}/${available.length}へ移動しました`))
  }
  const moveBy = (widget: DashboardWidgetIdDto, offset: -1 | 1) => {
    const index = visibleWidgets.indexOf(widget)
    const target = visibleWidgets[index + offset]
    if (target) move(widget, target)
  }
  const toggleVisible = (widget: DashboardWidgetIdDto) => {
    const hidden = effectiveHidden.includes(widget)
    if (!hidden && visibleCount <= 1) return
    onChange({ hiddenWidgets: hidden ? effectiveHidden.filter((item) => item !== widget) : [...effectiveHidden, widget] })
    setAnnouncement(localize(`${localize(dashboardWidgetLabels[widget])}を${hidden ? localize("表示") : localize("非表示に")}しました`))
  }
  return <div className="dashboard-controls-shell">
    <div className="dashboard-controls" aria-label={localize("ダッシュボード表示設定")}>
      <span className="dashboard-control-label">{localize("テンプレート:")}</span>
      <div className="dashboard-template-chips" role="group" aria-label={localize("ダッシュボードテンプレート")}>{Object.entries(dashboardTemplateLabels).map(([value, label]) => <button key={value} type="button" aria-label={localize(`${localize("テンプレート:")} ${localize(label)}`)} className={preferences.template === value ? 'active' : ''} aria-pressed={preferences.template === value} disabled={disabled} onClick={() => { setDragging(null); setAnnouncement(''); onChange({ template: value as DashboardPreferencesDto['template'] }) }}>{localize(label)}</button>)}</div>
      <div className="visually-hidden"><label>{localize("ホームの表示テンプレート")}<select aria-label={localize("ホームの表示テンプレート")} disabled={disabled} value={preferences.template} onChange={(event) => { setDragging(null); setAnnouncement(''); onChange({ template: event.target.value as DashboardPreferencesDto['template'] }) }}>{Object.entries(dashboardTemplateLabels).map(([value, label]) => <option key={value} value={value}>{localize(label)}</option>)}</select></label><label>{localize("アプリのテーマ")}<select aria-label={localize("アプリのテーマ")} disabled={disabled} value={preferences.theme} onChange={(event) => onChange({ theme: event.target.value as DashboardPreferencesDto['theme'] })}><option value="SYSTEM">{localize("システム")}</option><option value="LIGHT">{localize("ライト")}</option><option value="DARK">{localize("ダーク")}</option></select></label><label>{localize("画面の表示密度")}<select aria-label={localize("画面の表示密度")} disabled={disabled} value={preferences.density} onChange={(event) => onChange({ density: event.target.value as DashboardPreferencesDto['density'] })}><option value="COMFORTABLE">{localize("標準")}</option><option value="COMPACT">{localize("コンパクト")}</option></select></label></div>
      <button className="secondary-btn dashboard-layout-toggle" type="button" disabled={disabled} aria-expanded={editorOpen} onClick={() => { if (editorOpen) { setEditorOpen(false); setEditorBaseline(null) } else { setEditorBaseline({ widgetOrder: [...layout.widgetOrder], hiddenWidgets: [...layout.hiddenWidgets] }); setEditorOpen(true) } }}><LayoutDashboard size={15} /> {localize("レイアウト編集")}</button>
    </div>
    {editorOpen && <section className="dashboard-layout-editor" aria-labelledby="dashboard-layout-title">
      <div className="dashboard-layout-head"><div><strong id="dashboard-layout-title">{localize("ウィジェットの並びと表示")}</strong><span>{localize(dashboardTemplateLabels[preferences.template])}{localize("に適用")}</span></div><div><button type="button" disabled={disabled} onClick={() => onChange({ widgetOrder: exhaustiveWidgetOrder(preferences.template), hiddenWidgets: [] })}>{localize("テンプレートに戻す")}</button><button type="button" disabled={disabled || !editorBaseline} onClick={() => { if (editorBaseline) onChange(editorBaseline); setEditorOpen(false); setEditorBaseline(null) }}>{localize("キャンセル")}</button><button type="button" className="primary-btn" disabled={disabled} onClick={() => { setEditorOpen(false); setEditorBaseline(null); showToast(localize("ホームのレイアウトを保存しました。")) }}>{localize("完了")}</button></div></div>
      <div className="dashboard-layout-list">{visibleWidgets.map((widget, index) => {
        const lastVisible = visibleCount <= 1
        return <div className={`dashboard-layout-row${dragging === widget ? ' is-dragging' : ''}`} key={widget} draggable={!disabled} onDragStart={(event) => { setDragging(widget); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', widget) }} onDragEnd={() => setDragging(null)} onDragOver={(event) => { if (dragging) event.preventDefault() }} onDrop={(event) => { event.preventDefault(); if (dragging) move(dragging, widget); setDragging(null) }}>
          <GripVertical size={15} aria-hidden="true" /><strong>{localize(dashboardWidgetLabels[widget])}</strong>
          <button type="button" className="layout-visibility" aria-label={localize(`${localize(dashboardWidgetLabels[widget])}を非表示`)} aria-pressed="true" aria-describedby={lastVisible ? 'last-widget-note' : undefined} disabled={disabled || lastVisible} onClick={() => toggleVisible(widget)}>{localize("非表示")}</button>
          <button type="button" aria-label={localize(`${localize(dashboardWidgetLabels[widget])}を上へ移動`)} disabled={disabled || index === 0} onClick={() => moveBy(widget, -1)}><ChevronUp size={15} /></button>
          <button type="button" aria-label={localize(`${localize(dashboardWidgetLabels[widget])}を下へ移動`)} disabled={disabled || index === visibleWidgets.length - 1} onClick={() => moveBy(widget, 1)}><ChevronDown size={15} /></button>
        </div>
      })}</div>
      <div className="dashboard-hidden-tray" aria-label={localize("非表示のウィジェット")}><strong>{localize("非表示のウィジェット")}</strong>{hiddenWidgets.length > 0 ? <div>{hiddenWidgets.map((widget) => <button type="button" key={widget} disabled={disabled} onClick={() => toggleVisible(widget)}>{localize(dashboardWidgetLabels[widget])} <span>{localize("復元")}</span></button>)}</div> : <span>{localize("非表示のウィジェットはありません。")}</span>}</div>
      <small id="last-widget-note">{localize("少なくとも1つのウィジェットを表示します。")}</small>
      <span className="sr-only" aria-live="polite">{announcement}</span>
    </section>}
  </div>
}

export function Overview({ setPage, openAllActions, householdId, accountGroupId, attributionScope, revision, liveDashboard, liveTransactions, liveCards, importCounts, dashboardLoading, desktop, householdName, month, preferences, preferencesBusy, updatePreferences }: { setPage: (page: PageId) => void; openAllActions: () => void; householdId: string | null; accountGroupId: string | null; attributionScope: AttributionScopeDto; revision: number; liveDashboard: DashboardMonthlyTotalsDto | null; liveTransactions: readonly TransactionRowDto[]; liveCards: readonly CardSettlementDto[]; importCounts: ImportRunCountsDto | null; dashboardLoading: boolean; desktop: boolean; householdName: string; month: string; preferences: DashboardPreferencesDto; preferencesBusy: boolean; updatePreferences: (change: DashboardPreferenceChange) => void }) {
  const { locale, localeCode, text } = useI18n()
  const cashFlow = preferences.template === 'CASH_FLOW'
  const income = desktop ? liveDashboard?.incomeJpy ?? 0 : currentMonthMetrics.income
  const expense = desktop ? liveDashboard?.expenseJpy ?? 0 : currentMonthMetrics.expense
  const projectedSavings = desktop ? liveDashboard?.savingsJpy ?? 0 : savings
  const displayTransactions = desktop ? liveTransactions.map(toTransactionViewModel) : transactions.slice(0, 4)
  const trend = desktop ? cashFlow
    ? (liveDashboard?.cashFlowTrend ?? []).slice(-6).map((point) => ({ month: point.month, income: point.inflowJpy, expense: point.outflowJpy }))
    : (liveDashboard?.accrualTrend ?? []).slice(-6).map((point) => ({ month: point.month, income: point.incomeJpy, expense: point.expenseJpy })) : undefined
  const categories = desktop ? (liveDashboard?.expenseCategories ?? []).map((item) => ({ name: item.name, amount: item.amountJpy })) : undefined
  const assets = desktop ? liveDashboard?.assetsJpy ?? 0 : currentMonthMetrics.netWorth
  const liabilities = desktop ? liveDashboard?.liabilitiesJpy ?? 0 : 0
  const netWorth = desktop ? liveDashboard?.netWorthJpy ?? 0 : currentMonthMetrics.netWorth
  const kpis = cashFlow
    ? [<KpiCard key="cash-in" label={localize("今月の入金")} value={yen(income)} meta={localize("資金移動ベース")} icon={ArrowDownLeft} accent="#dce9e6" />, <KpiCard key="cash-out" label={localize("今月の出金")} value={yen(expense)} meta={localize("カード購入ではなく銀行引落時に計上")} icon={ArrowUpRight} accent="#f7e3d9" />, <KpiCard key="net-cash" label={localize("差引キャッシュフロー")} value={yen(projectedSavings)} meta={localize("入金 − 出金")} icon={CircleDollarSign} accent="#eee5cf" />, <KpiCard key="assets" label={localize("月末資産")} value={yen(assets)} meta={localize(`${liveDashboard?.netWorthAsOf ?? localize("月末")} 現在`)} icon={WalletCards} accent="#e4edda" />]
    : preferences.template === 'HOUSEHOLD_LEDGER'
    ? [<KpiCard key="income" label={localize("今月の収入")} value={yen(income)} meta={localize("発生ベース")} icon={ArrowDownLeft} accent="#dce9e6" />, <KpiCard key="expense" label={localize("今月の支出")} value={yen(expense)} meta={localize("カード引落は二重計上しません")} icon={ArrowUpRight} accent="#f7e3d9" />, <KpiCard key="savings" label={localize("貯蓄見込み")} value={yen(projectedSavings)} meta={localize("収入 − 支出")} icon={CircleDollarSign} accent="#eee5cf" />, <KpiCard key="net-worth" label={localize("純資産")} value={yen(netWorth)} meta={localize(`${liveDashboard?.netWorthAsOf ?? localize("月末")} 現在`)} icon={TrendingUp} accent="#e4edda" />]
    : preferences.template === 'ASSETS_LIABILITIES'
      ? [<KpiCard key="assets" label={localize("資産")} value={yen(assets)} meta={localize(`${liveDashboard?.netWorthAsOf ?? localize("月末")} 現在`)} icon={WalletCards} accent="#dce9e6" />, <KpiCard key="liabilities" label={localize("負債")} value={yen(liabilities)} meta={localize("カードを含む台帳残高")} icon={CreditCard} accent="#f7e3d9" />, <KpiCard key="net-worth" label={localize("純資産")} value={yen(netWorth)} meta={localize("資産 − 負債")} icon={TrendingUp} accent="#e4edda" />, <KpiCard key="savings" label={localize("今月の貯蓄")} value={yen(projectedSavings)} meta={localize("収入 − 支出")} icon={CircleDollarSign} accent="#eee5cf" />]
      : preferences.template === 'CARD_RECONCILIATION'
        ? [<KpiCard key="liabilities" label={localize("カードを含む負債")} value={yen(liabilities)} meta={localize(`${liveDashboard?.netWorthAsOf ?? localize("月末")} 現在`)} icon={CreditCard} accent="#f7e3d9" />, <KpiCard key="expense" label={localize("今月の支出")} value={yen(expense)} meta={localize("カード購入は利用日に計上")} icon={ArrowUpRight} accent="#f7e3d9" />, <KpiCard key="assets" label={localize("支払原資を含む資産")} value={yen(assets)} meta={localize("台帳上の資産残高")} icon={WalletCards} accent="#dce9e6" />, <KpiCard key="net-worth" label={localize("純資産")} value={yen(netWorth)} meta={localize("支払い後も二重計上しません")} icon={TrendingUp} accent="#e4edda" />]
        : [<KpiCard key="net-worth" label={localize("純資産")} value={yen(netWorth)} meta={localize(`${liveDashboard?.netWorthAsOf ?? localize("月末")} 現在`)} icon={TrendingUp} accent="#e4edda" />, <KpiCard key="income" label={localize("今月の収入")} value={yen(income)} meta={localize("発生ベース")} icon={ArrowDownLeft} accent="#dce9e6" />, <KpiCard key="expense" label={localize("今月の支出")} value={yen(expense)} meta={desktop ? localize("カード引落は二重計上しません") : localize(`予算 ${yen(currentMonthMetrics.budget)}`)} fill={income > 0 ? expense / income : undefined} icon={ArrowUpRight} accent="#f7e3d9" />, <KpiCard key="savings" label={localize("貯蓄見込み")} value={yen(projectedSavings)} meta={desktop ? localize("収入 − 支出") : localize(`貯蓄率 ${(savingsRate * 100).toFixed(1)}%`)} fill={income > 0 ? projectedSavings / income : undefined} icon={CircleDollarSign} accent="#eee5cf" />]
  const panels: Record<DashboardWidgetIdDto, React.ReactNode> = {
    TREND: <article key="trend" className="panel trend-panel dashboard-widget dashboard-widget--trend"><div className="panel-head"><div><h2>{text(cashFlow ? localize("入出金の推移") : localize("収支の推移"))}</h2><p>{text(cashFlow ? localize("資金移動") : localize("発生ベース"))} · {locale === 'ja' ? localize(`${desktop ? trend?.length ?? 0 : 6}か月`) : locale === 'vi' ? `${desktop ? trend?.length ?? 0 : 6} tháng` : `${desktop ? trend?.length ?? 0 : 6} months`}</p></div><div className="chart-legend"><span className="income">{text(cashFlow ? localize("入金") : localize("収入"))}</span><span className="expense">{text(cashFlow ? localize("出金") : localize("支出"))}</span></div></div><TrendChart data={trend} incomeLabel={cashFlow ? localize("入金") : localize("収入")} expenseLabel={cashFlow ? localize("出金") : localize("支出")} /></article>,
    SPENDING: <div key="spending" className="dashboard-widget dashboard-widget--spending"><SpendingCard expense={expense} categories={categories} onDetails={() => setPage('transactions')} /></div>,
    RECENT: <article key="recent" className="panel recent-panel dashboard-widget dashboard-widget--recent"><div className="panel-head"><div><h2>{text(cashFlow ? localize("最近の資金移動") : localize("最近の取引"))}</h2></div><button className="text-btn" onClick={() => setPage('transactions')}>{text('すべて見る')} <ArrowRight size={14} /></button></div>{displayTransactions.length > 0 ? <RecentRows rows={displayTransactions} /> : <p className="empty-state">—</p>}</article>,
    CARDS: <div key="cards" className="dashboard-widget dashboard-widget--cards"><ReconciliationMini liveCards={liveCards} desktop={desktop} onOpen={() => setPage('cards')} /></div>,
  }
  const activeLayout = activeDashboardLayout(preferences)
  const availablePanels = activeLayout.widgetOrder.filter((widget) => dashboardTemplateWidgetOrder[preferences.template].includes(widget))
  const visiblePanels = availablePanels.filter((widget) => !effectiveHiddenWidgets(preferences).includes(widget))
  const panelOrder = visiblePanels.map((widget) => panels[widget])
  const monthLabel = formatMonthLabel(month, localeCode)
  const overviewDescription = locale === 'ja'
    ? (desktop ? localize(`選択月の計算対象の確定取引 ${liveDashboard?.postedTransactionCount ?? 0}件を${cashFlow ? localize("資金移動") : localize("発生")}ベースで集計しています（集計対象外を除く）。`) : localize(`家計は順調です。予算の ${(budgetUsage * 100).toFixed(1)}% を使いました。`))
    : locale === 'vi' ? `Tổng hợp ${desktop ? liveDashboard?.postedTransactionCount ?? 0 : transactions.length} giao dịch đã xác nhận trong tháng đã chọn.`
      : `Summarizing ${desktop ? liveDashboard?.postedTransactionCount ?? 0 : transactions.length} confirmed transactions for the selected month.`
  if (desktop && dashboardLoading) return <div className="overview dashboard-loading" aria-busy="true" aria-label={localize("ホームを読み込み中")}><PageHeader eyebrow={monthLabel} title={householdName === localize("家計") ? localize("家計の概要") : localize(`${householdName}の家計`)} description={localize("確定済み台帳を読み込んでいます。")}><DashboardControls preferences={preferences} disabled={preferencesBusy} onChange={updatePreferences} /></PageHeader><div className="skeleton-kpi-grid">{[0, 1, 2, 3].map((item) => <div className="skeleton skeleton-kpi" key={item} />)}</div><div className="skeleton-dashboard-grid"><div className="skeleton skeleton-panel" /><div className="skeleton skeleton-panel" /></div></div>
  const firstRunEmpty = desktop && liveDashboard?.postedTransactionCount === 0 && (importCounts?.sourceDocuments ?? 0) === 0
  if (firstRunEmpty) return <div className="overview"><PageHeader eyebrow={monthLabel} title={localize(`${householdName}の家計`)} description={localize("最初のデータを追加すると、収支・予算・カード照合がここにまとまります。")} /><section className="panel dashboard-first-run"><div className="first-run-icon"><Home size={24} /></div><h2>{localize("新しい世帯へようこそ")}</h2><p>{localize("ダッシュボードに表示されるのは、レビューして確定した取引だけです。まず原本、レシート、または口座を設定してください。")}</p><div><button className="primary-btn" onClick={() => setPage('import')}><Import size={16} /> {localize("ファイルを取り込む")}</button><button className="secondary-btn" onClick={() => setPage('capture')}><Camera size={16} /> {localize("レシートを追加")}</button><button className="secondary-btn" onClick={() => setPage('settings')}><Settings size={16} /> {localize("口座を設定")}</button></div></section></div>
  return <div className={`overview overview--${preferences.template.toLowerCase().replaceAll('_', '-')}`}>
    <PageHeader eyebrow={monthLabel} title={householdName === localize("家計") ? localize("家計の概要") : locale === 'ja' ? localize(`${householdName}の家計`) : localize(`${householdName} · ${text('家計の概要')}`)} description={overviewDescription}>
      <DashboardControls preferences={preferences} disabled={preferencesBusy} onChange={updatePreferences} />
      {!desktop && <span className="dashboard-preview-note">{text('ブラウザでは表示設定を一時的に試せます。保存はデスクトップ版で利用できます。')}</span>}
      {preferences.template === 'ASSETS_LIABILITIES' ? <button className="primary-btn" onClick={() => setPage('investments')}><TrendingUp size={17} /> {text('資産・投資を見る')}</button> : preferences.template === 'CARD_RECONCILIATION' ? <button className="primary-btn" onClick={() => setPage('cards')}><CreditCard size={17} /> {text('カード照合を開く')}</button> : cashFlow ? <button className="primary-btn" onClick={() => setPage('transactions')}><WalletCards size={17} /> {text('資金移動を見る')}</button> : <button className="primary-btn" onClick={() => setPage('import')}><Import size={17} /> {text('ファイルを取り込む')}</button>}
    </PageHeader>
    <section className="kpi-grid">{kpis}</section>
    <HomeActionCenter householdId={householdId} accountGroupId={accountGroupId} attributionScope={attributionScope} asOf={periodFromMonth(month).toDate} revision={revision} desktop={desktop} onAction={(action) => setPage(pageForAction(action))} onViewAll={openAllActions} />
    <section className="dashboard-grid">{panelOrder}</section>
    <details className="home-currency"><summary>{localize("ほかの通貨で見る")}</summary><SecondaryCurrencySummary netWorth={netWorth} income={income} expense={expense} /></details>
    <DashboardDataQuality counts={importCounts} desktop={desktop} onOpenImport={() => setPage('import')} />
    <div className="data-footnote"><FileCheck2 size={15} /> {localize("確定済み台帳から")}{cashFlow ? localize("実際の資産入出金を") : ''}{localize("集計 ・ 未確認の候補は含みません")}</div>
  </div>
}
