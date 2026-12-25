import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleDotDashed, FileDown, Import, Menu, Minus, PencilLine, Plus, Repeat2, Settings, Store, Target, Users, X } from 'lucide-react'
import { previewImportFiles } from './features/import/importService'
import type { ImportPreview } from './features/import/importService'
import { paddleOcrDocument, paddleOcrRenderedPdfPages } from './features/import/paddleOcr'
import { createWatchedFolderDiscoveryPlatform } from './features/import/watchedFolderDiscoveryPlatform'
import { queryFixedCostReview } from './features/fixed-costs/platform'
import type { AccountGroupDto } from './features/export/accountGroupExportPlatform'
import { useBackgroundLedgerAudit } from './features/ledger-audit/useBackgroundLedgerAudit'
import { useBackgroundBackupCheck } from './features/backup-integrity/useBackgroundBackupCheck'
import { useRestoreTestReminder } from './features/backup-verify/restoreTestReminder'
import { DEFAULT_FOLDER_SCAN_INTERVAL_MS } from './features/import/folderAutomation'
import { attachFolderInboxIdentity, folderInboxFailureCode, folderInboxPreviewOutcome, recordClaimedFolderItems, retainActiveFolderPreviews, selectFolderInboxHydrationBatch } from './features/import/durableFolderInbox'
import { FamilyPage } from './features/family/FamilyPage'
import { DelimitedParserProfilesPanel } from './features/parser-profiles/DelimitedParserProfilesPanel'
import { AppUpdateMonitor, AppUpdatePanel } from './features/updates/AppUpdatePanel'
import { GoogleDriveSettingsPanel } from './features/import/GoogleDriveSettingsPanel'
import { GmailSettingsPanel } from './features/import/GmailSettingsPanel'
import { CaptureInboxWorkspace } from './features/capture/CaptureInboxWorkspace'
import { PlatformIpcError, platformClient } from './platform'
import type { AccountDto, AppBootstrapDto, AttributionScopeDto, CardSettlementDto, DashboardMonthlyTotalsDto, DashboardPreferencesDto, HouseholdDto, HouseholdMemberDto, ImportRunCountsDto, TransactionRowDto, WatchedFileInboxCountsDto, WatchedFileInboxItemDto } from './platform'
import type { PageId } from './types'
import { Logo } from './Logo'
import { MAIN_PAGES, menuPageFor, navigation } from './navigation'
import { HomeNotes } from './features/overview/HomeNotes'
import { MonthOverview } from './features/overview/MonthOverview'
import { notify, openSite } from './features/overview/nativeReminders'
import { withSecurities } from './features/overview/securitiesValue'
import { securitiesPlatform } from './features/add-data/securities'
import { useStatementNotice } from './features/overview/useStatementNotice'
import { CommandPalette } from './features/command-palette/CommandPalette'
import { SIMPLE_TABS, SIMPLE_TAB_ICONS, tabForPage } from './features/simple/simpleNavigation'
import type { SimpleTab } from './features/simple/simpleNavigation'
import { parseLedgerSearch } from './features/transactions/ledgerSearch'
import { QuickAddSheet } from './features/simple/QuickAddSheet'
import { SimpleHome } from './features/simple/SimpleHome'
import type { HomeAction } from './features/simple/SimpleHome'
import { spendingBetween } from './features/simple/homeLoader'
import { MoreBackBar, SimpleMorePage } from './features/simple/SimpleMorePage'
import { SimpleTabBar } from './features/simple/SimpleTabBar'
import { readUiMode, writeUiMode } from './features/simple/uiMode'
import type { UiMode } from './features/simple/uiMode'
import { localize, useI18n } from './i18n'
import { formatMonthLabel } from './monthLabel'
import { showToast } from './toast'
import { GlobalToast } from './ui/GlobalToast'
import { APP_VERSION } from './version'
import { AuditReadinessPage, GlobalLedgerSearch } from './features/gemini/GeminiFeatureSuite'
import type { ConfigurationDestinationDto } from './platform/types'
import { changeTransactions } from './features/transactions/ledgerEdits'
import { FamilyCard } from './features/simple/pages/FamilyCard'
import { FeatureTiles } from './features/settings/SettingsHome'
import { SimpleBudget } from './features/simple/pages/SimpleBudget'
import { SimpleFamily } from './features/simple/pages/SimpleFamily'
import { SimpleFixed } from './features/simple/pages/SimpleFixed'
import type { DocumentReader } from './features/add-data/addData'
import { AddDataPage } from './features/add-data/AddDataPage'
import { RECEIPT_FOLDER_LABEL, useAddData } from './features/add-data/useAddData'
import { SimpleLedger } from './features/simple/pages/SimpleLedger'
import { SimpleSavings } from './features/simple/pages/SimpleSavings'
import { loadAllRows, monthRange } from './features/tidy/tidyMerchants'
import { accountGroupExportPlatform, protectedPdfPlatform } from './pages/platforms'
import { currentTokyoPeriod, periodFromMonth, shiftMonth } from './pages/period'
import { ALL_ATTRIBUTION_SCOPE } from './pages/attributionScope'
import { activeDashboardLayout, exhaustiveWidgetOrder } from './pages/dashboardLayout'
import type { ReportView } from './pages/ReportsPage'
import type { DashboardPreferenceChange } from './pages/dashboardLayout'
import { yen } from './pages/yen'
import { revealConnectorDestination } from './pages/connectorDestination'
import { Overview } from './pages/OverviewPage'
import { TransactionsPage } from './pages/TransactionsPage'
import { ImportPage } from './pages/ImportPage'
import { CardsPage } from './pages/CardsPage'
import { InvestmentsPage } from './pages/InvestmentsPage'
import { AccountGroupsExportPanel, ReportsPage } from './pages/ReportsPage'
import { BudgetsPage } from './pages/BudgetsPage'
import { RecurringPage } from './pages/RecurringPage'
import { RulesPage } from './pages/RulesPage'
import { IcloudDriveInboxSettingsPanel, SettingsConnectorControl, SettingsDisclosure, SettingsPage, SyncSettingsPanels } from './pages/SettingsPage'
import { Onboarding } from './pages/Onboarding'

const watchedFolderDiscoveryPlatform = createWatchedFolderDiscoveryPlatform()
const addDataReader: DocumentReader = {
  image: paddleOcrDocument,
  extract: protectedPdfPlatform.extract,
  ocr: async (bytes, password) => {
    const attempt = await protectedPdfPlatform.renderForOcr(bytes, password)
    return attempt.status === 'SUCCESS' ? paddleOcrRenderedPdfPages(attempt.pages) : null
  },
}

const ACCOUNT_SCOPE_STORAGE_KEY = 'kakeflow.accountScope'
const ATTRIBUTION_SCOPE_STORAGE_KEY = 'kakeflow.attributionScopes'

function readSavedAccountScope(): { householdId: string; groupId: string } | null {
  try {
    const value = globalThis.localStorage?.getItem(ACCOUNT_SCOPE_STORAGE_KEY)
    if (!value) return null
    const parsed = JSON.parse(value) as unknown
    if (typeof parsed !== 'object' || parsed === null) return null
    const item = parsed as Record<string, unknown>
    return typeof item.householdId === 'string' && typeof item.groupId === 'string' ? { householdId: item.householdId, groupId: item.groupId } : null
  } catch { return null }
}

function readSavedAttributionScopes(): Record<string, AttributionScopeDto> {
  try {
    const value = globalThis.localStorage?.getItem(ATTRIBUTION_SCOPE_STORAGE_KEY)
    if (!value) return {}
    const parsed = JSON.parse(value) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).flatMap(([householdId, scope]) => {
      if (typeof scope !== 'object' || scope === null || Array.isArray(scope)) return []
      const item = scope as Record<string, unknown>
      if (item.kind === 'ALL' || item.kind === 'HOUSEHOLD_COMMON') return [[householdId, { kind: item.kind } as AttributionScopeDto]]
      if (item.kind === 'MEMBER' && typeof item.memberId === 'string' && item.memberId) return [[householdId, { kind: 'MEMBER', memberId: item.memberId } as AttributionScopeDto]]
      return []
    }))
  } catch { return {} }
}

function writeSavedAttributionScope(householdId: string, scope: AttributionScopeDto): void {
  const scopes = readSavedAttributionScopes()
  if (scope.kind === 'ALL') delete scopes[householdId]
  else scopes[householdId] = scope
  if (Object.keys(scopes).length === 0) globalThis.localStorage?.removeItem(ATTRIBUTION_SCOPE_STORAGE_KEY)
  else globalThis.localStorage?.setItem(ATTRIBUTION_SCOPE_STORAGE_KEY, JSON.stringify(scopes))
}

const pageMeta: Readonly<Record<PageId, { title: string; description: string }>> = {
  overview: { title: 'ホーム', description: '世帯の状況・重要アクション・データ品質' },
  transactions: { title: '取引', description: '確定済み元帳 — 検索・証跡・ドリルダウン' },
  import: { title: 'インポート', description: 'ファイル検出 → レビュー → 転記' },
  capture: { title: '撮影 Inbox', description: 'レシート原本・端末内OCR・取込候補' },
  cards: { title: 'カード照合', description: '明細・引落口座・支払照合' },
  investments: { title: '資産・投資', description: 'スナップショット・保有・実現損益' },
  reports: { title: 'カレンダー・レポート', description: '月次・年次・固定費' },
  budgets: { title: '予算・目標', description: '計画値と確定台帳の比較' },
  recurring: { title: '定期取引・固定費', description: 'サブスクリプションと固定費の変化' },
  rules: { title: '分類ルール', description: '決定的で説明可能な分類ルール' },
  family: { title: '家族スペース', description: '世帯メンバー・帰属・共有レビュー' },
  audit: { title: '監査・証跡', description: '原本、レビュー、確定台帳の来歴' },
  settings: { title: '設定', description: '口座・ローカルデータ・バックアップ' },
  more: { title: 'そのほか', description: 'すべての機能と表示モード' },
}

function scrollWorkspaceToTop(): void {
  const workspaceScroller = document.querySelector<HTMLElement>('.main-shell > main')
  if (!workspaceScroller) return
  if (typeof workspaceScroller.scrollTo === 'function') workspaceScroller.scrollTo({ top: 0, left: 0 })
  else workspaceScroller.scrollTop = 0
}


function householdInitials(name: string): string { return name.trim().slice(0, 2) || localize("家計") }

function Sidebar({ page, setPage, open, close, collapsed, toggleCollapsed, bootstrap, households, activeHouseholdId, selectHousehold, createHousehold, importActionableCount, capturePendingCount, simple = false, savingsActive = false, onSelectTab }: { page: PageId; setPage: (page: PageId) => void; open: boolean; close: () => void; collapsed: boolean; toggleCollapsed: () => void; bootstrap: AppBootstrapDto | null; households: readonly HouseholdDto[]; activeHouseholdId: string | null; selectHousehold: (id: string) => void; createHousehold: () => void; importActionableCount: number; capturePendingCount: number; simple?: boolean; savingsActive?: boolean; onSelectTab?: (tab: SimpleTab) => void }) {
  const { locale, text } = useI18n()
  const [householdOpen, setHouseholdOpen] = useState(false)
  const householdRef = useRef<HTMLDivElement>(null)
  const activeHouseholdName = households.find((household) => household.id === activeHouseholdId)?.name ?? (platformClient.runtime === 'web' ? localize("田中家") : localize("家計"))
  useEffect(() => {
    const closeOutside = (event: MouseEvent) => { if (!householdRef.current?.contains(event.target as Node)) setHouseholdOpen(false) }
    const closeEscape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setHouseholdOpen(false) }
    document.addEventListener('mousedown', closeOutside)
    document.addEventListener('keydown', closeEscape)
    return () => { document.removeEventListener('mousedown', closeOutside); document.removeEventListener('keydown', closeEscape) }
  }, [])
  const renderNavItem = (item: (typeof navigation)[number], extra: { role?: string } = {}) => (
            <button
              key={item.id}
              {...extra}
              className={`nav-item ${menuPageFor(page) === item.id ? 'active' : ''}`}
              aria-label={item.id === 'import' && importActionableCount > 0 ? locale === 'ja' ? localize(`${item.label}（${importActionableCount}件の確認対象）`) : `${text(item.label)} (${importActionableCount})` : item.id === 'capture' && capturePendingCount > 0 ? locale === 'ja' ? localize(`${item.label}（${capturePendingCount}件の確認対象）`) : `${text(item.label)} (${capturePendingCount})` : text(item.label)}
              onClick={() => { setPage(item.id); close() }}
            >
              <item.icon size={19} />
              <span>{text(item.label)}</span>
              {item.id === 'import' && (importActionableCount > 0 || platformClient.runtime === 'web') ? <b aria-hidden="true">{platformClient.runtime === 'web' && importActionableCount === 0 ? 2 : importActionableCount > 99 ? '99+' : importActionableCount}</b> : item.id === 'capture' && (capturePendingCount > 0 || platformClient.runtime === 'web') ? <b aria-hidden="true">{platformClient.runtime === 'web' && capturePendingCount === 0 ? 2 : capturePendingCount > 99 ? '99+' : capturePendingCount}</b> : item.badge && <b>{item.badge}</b>}
            </button>
  )
  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label={text('メニューを閉じる')} onClick={close} />}
      <aside className={`sidebar ${open ? 'sidebar--open' : ''}${collapsed ? ' sidebar--collapsed' : ''}`} aria-label={text('メインナビゲーション')}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><Logo /></span>
          <span>KakeFlow</span>
          <small className="brand-version">{APP_VERSION}</small>
          <button className="icon-btn sidebar-collapse" aria-label={collapsed ? text('サイドバーを展開') : text('サイドバーを折りたたむ')} onClick={toggleCollapsed}>{collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}</button>
          <button className="icon-btn mobile-close" aria-label={text('メニューを閉じる')} onClick={close}><X size={19} /></button>
        </div>

        <div className="household-picker" ref={householdRef}>
          <div className="avatar" aria-hidden="true">{householdInitials(activeHouseholdName)}</div>
          <button type="button" className="household-trigger" aria-haspopup="menu" aria-expanded={householdOpen} onClick={() => setHouseholdOpen((value) => !value)}><strong>{activeHouseholdName}</strong><small>{households.length > 1 ? localize(`${households.length}世帯`) : text('ローカル世帯')}</small></button><ChevronDown size={14} aria-hidden="true" />
          <label className="visually-hidden">{text('世帯を切り替える')}<select aria-label={text('世帯を切り替える')} value={activeHouseholdId ?? ''} onChange={(event) => selectHousehold(event.target.value)}><option value="" disabled>{activeHouseholdName}</option>{households.map((household) => <option key={household.id} value={household.id}>{household.name}</option>)}</select></label>
          {householdOpen && <div className="household-menu" role="menu" aria-label={text('世帯を切り替える')}>{households.length === 0 ? <button role="menuitem" className="selected"><span><Check size={13} />{activeHouseholdName}</span></button> : households.map((household) => <button role="menuitem" className={household.id === activeHouseholdId ? 'selected' : ''} key={household.id} onClick={() => { selectHousehold(household.id); setHouseholdOpen(false) }}><span>{household.id === activeHouseholdId && <Check size={13} />}{household.name}</span></button>)}<button role="menuitem" className="household-create" onClick={() => { setHouseholdOpen(false); createHousehold() }}>{localize("＋ 新しい世帯を作成…")}</button></div>}
        </div>

        <nav>
          {simple ? <div className="nav-section simple-nav-section">{SIMPLE_TABS.map((tab) => {
            const TabIcon = SIMPLE_TAB_ICONS[tab.id]
            const current = page !== 'settings' && tabForPage(page, savingsActive) === tab.id
            return <button key={tab.id} type="button" className={`nav-item ${current ? 'active' : ''}`} aria-label={text(tab.label)} title={text(tab.label)} aria-current={current ? 'page' : undefined} onClick={() => { if (onSelectTab) onSelectTab(tab.id); else setPage(tab.page); close() }}><TabIcon size={19} /><span className="simple-tab-label">{text(tab.label)}</span></button>
          })}</div> : <div className="nav-section simple-nav-section">{navigation.filter((item) => MAIN_PAGES.includes(item.id)).map((item) => renderNavItem(item))}</div>}
        </nav>

        <div className="sidebar-foot">
          <div className={`sync-status ${bootstrap?.database.healthy ? '' : 'sync-status--offline'}`}><span /><div><strong>{text('ローカル · デスクトップ版')}</strong><small>{bootstrap?.database.healthy ? `Schema v${bootstrap.database.schemaVersion}` : text(platformClient.runtime === 'web' ? localize("ブラウザプレビュー") : localize("データベース確認中"))}</small></div></div>
          <button className={`nav-item ${simple ? page === 'settings' ? 'active' : '' : menuPageFor(page) === 'settings' ? 'active' : ''}`} onClick={() => { setPage('settings'); close() }}><Settings size={19} /><span>{text('設定')}</span></button>
        </div>
      </aside>
    </>
  )
}

type WorkspaceBasis = 'ACCRUAL' | 'CASH' | 'BALANCE'

function DesktopTitleBar({ householdName }: { householdName: string }) {
  const os = navigator.userAgent.includes('Windows') ? 'windows' : 'macos'
  return <div className={`desktop-titlebar desktop-titlebar--${os}`} data-tauri-drag-region>
    <div className="mac-traffic-lights" aria-hidden="true"><i /><i /><i /></div>
    <div className="windows-app-title" aria-hidden="true"><span>{localize("家")}</span><b>KakeFlow — {householdName}</b></div>
    <strong>KakeFlow — {householdName}</strong>
    <div className="windows-caption-buttons" aria-hidden="true"><button tabIndex={-1}>─</button><button tabIndex={-1}>□</button><button tabIndex={-1}>×</button></div>
  </div>
}

function Topbar({ page, openMenu, onGlobalSearch, onManualEntry, onImport, month, setMonth, accountGroups, accountGroupId, setAccountGroupId, attributionScope, setAttributionScope, members, showAccountScope, showBasis, basis, setBasis, simple = false, simpleTitle }: { simpleTitle?: string; page: PageId; openMenu: () => void; onGlobalSearch: (query: string) => void; onManualEntry: () => void; onImport: () => void; month: string; setMonth: (month: string) => void; accountGroups: readonly AccountGroupDto[]; accountGroupId: string | null; setAccountGroupId: (groupId: string | null) => void; attributionScope: AttributionScopeDto; setAttributionScope: (scope: AttributionScopeDto) => void; members: readonly HouseholdMemberDto[]; showAccountScope: boolean; showBasis: boolean; basis: WorkspaceBasis; setBasis: (basis: WorkspaceBasis) => void; simple?: boolean }) {
  const { locale, localeCode, text } = useI18n()
  const meta = simpleTitle ? { ...pageMeta[page], title: simpleTitle } : pageMeta[page]
  const [openPopover, setOpenPopover] = useState<'scope' | 'period' | null>(null)
  const [pickerYear, setPickerYear] = useState(() => Number(month.slice(0, 4)))
  const controlsRef = useRef<HTMLDivElement>(null)
  const selectedScopeLabel = accountGroups.find((group) => group.id === accountGroupId)?.name ?? text('すべての口座')
  const currentMonth = currentTokyoPeriod().month
  const monthLabel = formatMonthLabel(month, localeCode)
  const pickerYearLabel = new Intl.DateTimeFormat(localeCode, { year: 'numeric' }).format(new Date(`${pickerYear}-01-01T12:00:00`))
  const pickerMonthLabel = (index: number) => new Intl.DateTimeFormat(localeCode, { month: 'short' }).format(new Date(`${pickerYear}-${String(index + 1).padStart(2, '0')}-01T12:00:00`))
  const accountCount = accountGroups.reduce((sum, group) => sum + group.accountIds.length, 0)
  const accountCountLabel = locale === 'ja'
    ? `${accountCount || localize("全")}${localize("口座")}`
    : accountCount > 0 ? `${accountCount} ${text("口座")}` : text("すべての口座")
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!controlsRef.current?.contains(event.target as Node)) setOpenPopover(null) }
    const closeOnEscape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setOpenPopover(null) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', closeOnEscape) }
  }, [])
  const selectPeriod = (next: string) => { setMonth(next); setPickerYear(Number(next.slice(0, 4))); setOpenPopover(null) }
  return (
    <header className={`topbar topbar--${page}`}>
      <button className="icon-btn menu-btn" aria-label={text('メニューを開く')} onClick={openMenu}><Menu size={21} /></button>
      <div className="topbar-context"><strong>{text(meta.title)}</strong><span>{text(meta.description)}</span></div>
      {/* The transactions page has its own search field, which understands the same sentences. */}
      {page !== 'transactions' && page !== 'settings' && <GlobalLedgerSearch onSearch={onGlobalSearch} />}
      {page !== 'settings' && <div className="gemini-quick-actions">{simple ? <button className="primary-btn" onClick={onManualEntry}>{localize('＋ 支出を記録')}</button> : <button className="primary-btn" onClick={onManualEntry}><Plus size={14} /> {localize('手入力取引')}</button>}<button className="secondary-btn" onClick={onImport}><Import size={14} /> {localize('ファイル取り込み')}</button></div>}
      <div className="top-actions" ref={controlsRef}>
        {showAccountScope && <div className="workspace-popover-control"><button className="scope-trigger" aria-haspopup="dialog" aria-expanded={openPopover === 'scope'} onClick={() => setOpenPopover((value) => value === 'scope' ? null : 'scope')}>{localize("範囲:")} <strong>{selectedScopeLabel}</strong><ChevronDown size={13} /></button>{openPopover === 'scope' && <div className="scope-popover" role="dialog" aria-label={localize("集計範囲")}><section><p>{localize("口座グループ")}</p><button className={accountGroupId === null ? 'selected' : ''} onClick={() => { setAccountGroupId(null); setOpenPopover(null) }}><span>{accountGroupId === null && <Check size={13} />}{localize("すべての口座")}</span><small>{accountCountLabel}</small></button>{accountGroups.map((group) => <button key={group.id} className={accountGroupId === group.id ? 'selected' : ''} onClick={() => { setAccountGroupId(group.id); setOpenPopover(null) }}><span>{accountGroupId === group.id && <Check size={13} />}{group.name}</span><small>{locale === 'ja' ? `${group.accountIds.length}${localize("口座")}` : `${group.accountIds.length} ${text("口座")}`}</small></button>)}</section><section><p>{localize("帰属")}</p><button className={attributionScope.kind === 'ALL' ? 'selected' : ''} onClick={() => { setAttributionScope(ALL_ATTRIBUTION_SCOPE); setOpenPopover(null) }}><span>{attributionScope.kind === 'ALL' && <Check size={13} />}{localize("世帯全体")}</span></button>{members.filter((member) => member.status === 'ACTIVE').map((member) => <button key={member.id} className={attributionScope.kind === 'MEMBER' && attributionScope.memberId === member.id ? 'selected' : ''} onClick={() => { setAttributionScope({ kind: 'MEMBER', memberId: member.id }); setOpenPopover(null) }}><span>{attributionScope.kind === 'MEMBER' && attributionScope.memberId === member.id && <Check size={13} />}{member.displayName}{localize("のみ")}</span></button>)}</section></div>}</div>}
        {page !== 'settings' && <div className="period-stepper"><button aria-label={localize("前月")} onClick={() => selectPeriod(shiftMonth(month, -1))}><ChevronLeft size={14} /></button><button aria-haspopup="dialog" aria-expanded={openPopover === 'period'} onClick={() => { setPickerYear(Number(month.slice(0, 4))); setOpenPopover((value) => value === 'period' ? null : 'period') }}>{monthLabel}</button><button aria-label={localize("翌月")} disabled={month >= currentMonth} onClick={() => selectPeriod(shiftMonth(month, 1))}><ChevronRight size={14} /></button>{openPopover === 'period' && <div className="period-popover" role="dialog" aria-label={localize("対象月を選択")}><header><button aria-label={localize("前年")} onClick={() => setPickerYear((year) => year - 1)}><ChevronLeft size={14} /></button><strong>{pickerYearLabel}</strong><button aria-label={localize("翌年")} disabled={pickerYear >= Number(currentMonth.slice(0, 4))} onClick={() => setPickerYear((year) => year + 1)}><ChevronRight size={14} /></button></header><div className="month-grid">{Array.from({ length: 12 }, (_, index) => { const value = `${pickerYear}-${String(index + 1).padStart(2, '0')}`; const future = value > currentMonth; const partial = value === month || value === currentMonth; return <button key={value} disabled={future} className={value === month ? 'selected' : ''} onClick={() => selectPeriod(value)}><span>{pickerMonthLabel(index)}</span>{future ? <Minus size={11} /> : partial ? <CircleDotDashed size={11} /> : <Check size={11} />}</button> })}</div><footer><span><Check size={11} /> {localize("完全")}</span><span><CircleDotDashed size={11} /> {localize("一部")}</span><span><Minus size={11} /> {localize("なし")}</span><button onClick={() => selectPeriod(currentMonth)}>{localize("今月")}</button></footer></div>}</div>}
        {showBasis && <div className="workspace-basis" role="group" aria-label={localize("計上基準")}>{([['ACCRUAL', localize("発生")], ['CASH', localize("資金移動")], ['BALANCE', localize("残高")]] as const).map(([value, label]) => <button key={value} className={basis === value ? 'active' : ''} aria-pressed={basis === value} disabled={value === 'BALANCE'} title={value === 'BALANCE' ? localize("残高ベースは読み取りモデル対応後に有効になります") : undefined} onClick={() => setBasis(value)}>{localize(label)}</button>)}</div>}
      </div>
      <div className="topbar-native-fallback" hidden aria-hidden="true"><label>{localize("対象月")}<input tabIndex={-1} type="month" value={month} onChange={(event) => selectPeriod(event.target.value)} /></label>{showAccountScope && <><label>{localize("口座スコープ")}<select tabIndex={-1} value={accountGroupId ?? ''} onChange={(event) => setAccountGroupId(event.target.value || null)}><option value="">{localize("すべての口座")}</option>{accountGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label><label>{localize("家族集計範囲")}<select tabIndex={-1} value={attributionScope.kind === 'MEMBER' ? `MEMBER:${attributionScope.memberId}` : attributionScope.kind} onChange={(event) => { const value = event.target.value; setAttributionScope(value === 'HOUSEHOLD_COMMON' ? { kind: 'HOUSEHOLD_COMMON' } : value.startsWith('MEMBER:') ? { kind: 'MEMBER', memberId: value.slice(7) } : ALL_ATTRIBUTION_SCOPE) }}><option value="ALL">{localize("世帯全体")}</option><option value="HOUSEHOLD_COMMON">{localize("世帯共通")}</option>{members.map((member) => <option key={member.id} value={`MEMBER:${member.id}`}>{member.displayName}</option>)}</select></label></>}</div>
    </header>
  )
}

function ToastCenter() {
  return <><AppUpdateMonitor enabled={platformClient.runtime === 'tauri'} /><GlobalToast /></>
}

function defaultDashboardPreferences(householdId = ''): DashboardPreferencesDto {
  return {
    householdId,
    template: 'FINANCIAL_OVERVIEW',
    theme: 'SYSTEM',
    density: 'COMFORTABLE',
    templateLayouts: {
      FINANCIAL_OVERVIEW: { widgetOrder: exhaustiveWidgetOrder('FINANCIAL_OVERVIEW'), hiddenWidgets: [] },
      HOUSEHOLD_LEDGER: { widgetOrder: exhaustiveWidgetOrder('HOUSEHOLD_LEDGER'), hiddenWidgets: [] },
      ASSETS_LIABILITIES: { widgetOrder: exhaustiveWidgetOrder('ASSETS_LIABILITIES'), hiddenWidgets: [] },
      CARD_RECONCILIATION: { widgetOrder: exhaustiveWidgetOrder('CARD_RECONCILIATION'), hiddenWidgets: [] },
      CASH_FLOW: { widgetOrder: exhaustiveWidgetOrder('CASH_FLOW'), hiddenWidgets: [] },
    },
    updatedAt: new Date(0).toISOString(),
  }
}

function App() {
  useI18n()
  const [requestedPage, setPage] = useState<PageId>('overview')
  const [reportsInitialView, setReportsInitialView] = useState<ReportView>('CALENDAR')
  // The detailed import screen opens only for what the automatic one cannot do.
  const [detailedHome, setDetailedHome] = useState(() => globalThis.localStorage?.getItem('kakeflow.detailedHome') === 'true')
  const chooseDetailedHome = (detailed: boolean) => { globalThis.localStorage?.setItem('kakeflow.detailedHome', String(detailed)); setDetailedHome(detailed) }
  const [detailedImport, setDetailedImport] = useState(false)
  const [importInitialView, setImportInitialView] = useState<'LOCAL' | 'CONNECTORS'>('LOCAL')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => globalThis.localStorage?.getItem('kakeflow.sidebar-collapsed') === 'true')
  const [showCreateHousehold, setShowCreateHousehold] = useState(false)
  const [importPreviews, setImportPreviews] = useState<ImportPreview[]>([])
  const [bootstrap, setBootstrap] = useState<AppBootstrapDto | null>(null)
  const [households, setHouseholds] = useState<readonly HouseholdDto[]>([])
  const [activeHouseholdId, setActiveHouseholdId] = useState<string | null>(() => globalThis.localStorage?.getItem('kakeflow.activeHouseholdId') ?? null)
  const [accounts, setAccounts] = useState<readonly AccountDto[]>([])
  const [householdMembers, setHouseholdMembers] = useState<readonly HouseholdMemberDto[]>([])
  const [accountGroups, setAccountGroups] = useState<readonly AccountGroupDto[]>([])
  const [activeAccountGroupId, setActiveAccountGroupId] = useState<string | null>(null)
  const [activeAttributionScope, setActiveAttributionScope] = useState<AttributionScopeDto>(ALL_ATTRIBUTION_SCOPE)
  const [liveDashboard, setLiveDashboard] = useState<DashboardMonthlyTotalsDto | null>(null)
  const [liveTransactions, setLiveTransactions] = useState<readonly TransactionRowDto[]>([])
  const [importCounts, setImportCounts] = useState<ImportRunCountsDto | null>(null)
  const [liveCards, setLiveCards] = useState<readonly CardSettlementDto[]>([])
  const [dashboardLoading, setDashboardLoading] = useState(platformClient.runtime === 'tauri')
  const [ledgerRevision, setLedgerRevision] = useState(0)
  const [desktopLoaded, setDesktopLoaded] = useState(platformClient.runtime === 'web')
  const [selectedMonth, setSelectedMonth] = useState(() => globalThis.localStorage?.getItem('kakeflow.selectedMonth') ?? currentTokyoPeriod().month)
  const [folderInboxItems, setFolderInboxItems] = useState<readonly WatchedFileInboxItemDto[]>([])
  const [folderInboxCounts, setFolderInboxCounts] = useState<WatchedFileInboxCountsDto | null>(null)
  const [capturePendingCount, setCapturePendingCount] = useState(0)
  const [folderInboxBusy, setFolderInboxBusy] = useState(false)
  const [folderAutoScan, setFolderAutoScanState] = useState(() => globalThis.localStorage?.getItem('kakeflow.folder-auto-scan') !== 'off')
  const [dashboardPreferences, setDashboardPreferences] = useState<DashboardPreferencesDto>(() => defaultDashboardPreferences())
  const [dashboardPreferencesBusy, setDashboardPreferencesBusy] = useState(false)
  const [workspaceBasis, setWorkspaceBasis] = useState<WorkspaceBasis>('ACCRUAL')
  // The stored mode is read in render so a household change never renders one frame in the previous household's mode.
  const storedUiMode = useMemo(() => readUiMode(activeHouseholdId), [activeHouseholdId])
  const [uiModeChoice, setUiModeChoice] = useState<{ readonly householdId: string | null; readonly mode: UiMode } | null>(null)
  const uiMode = uiModeChoice && uiModeChoice.householdId === activeHouseholdId ? uiModeChoice.mode : storedUiMode
  const [savingsActive, setSavingsActive] = useState(false)
  const [goalsFocusRequest, setGoalsFocusRequest] = useState(0)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') { event.preventDefault(); setPaletteOpen((open) => !open) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  const simple = uiMode === 'simple'
  // Quiet weekly ledger check: nothing is shown unless it finds a problem, and then only a way to the details.
  const runBackgroundAudit = useCallback((id: string) => platformClient.runLedgerAudit(id), [])
  const reportBackgroundAudit = useCallback(() => {
    showToast(localize("台帳の自動チェックで確認が必要な点が見つかりました。"), 'info', { label: localize("詳細を見る"), onAction: () => setPage('settings') })
  }, [])
  const runBackgroundBackupCheck = useCallback(() => platformClient.checkBackupFiles(), [])
  const reportBackupProblems = useCallback(() => {
    showToast(localize("バックアップファイルに確認が必要なものがあります。"), 'info', { label: localize("詳細を見る"), onAction: () => setPage('settings') })
  }, [])
  const hasBackups = useCallback(async () => (await platformClient.checkBackupFiles()).length > 0, [])
  const remindRestoreTest = useCallback(() => {
    showToast(localize("しばらくバックアップの復元テストをしていません。設定で「バックアップを選んで検証」を試してみてください。"), 'info', { label: localize("設定を開く"), onAction: () => setPage('settings') })
  }, [])
  useRestoreTestReminder(platformClient.runtime === 'tauri', { hasBackups, onDue: remindRestoreTest })
  useBackgroundBackupCheck(platformClient.runtime === 'tauri', { run: runBackgroundBackupCheck, onProblems: reportBackupProblems })
  useBackgroundLedgerAudit(activeHouseholdId ?? null, platformClient.runtime === 'tauri', { run: runBackgroundAudit, onFindings: reportBackgroundAudit })
  // More belongs to Simple mode; in Full mode it renders as the Home, so the More list never shows there, even for one frame.
  const page: PageId = requestedPage === 'more' && !simple ? 'overview' : requestedPage
  // Simple mode always reads the whole household; the saved scope stays untouched and applies again in Full.
  const effectiveAccountGroupId = simple ? null : activeAccountGroupId
  const effectiveAttributionScope = simple ? ALL_ATTRIBUTION_SCOPE : activeAttributionScope
  const dashboardPreferencesHouseholdRef = useRef(activeHouseholdId)
  dashboardPreferencesHouseholdRef.current = activeHouseholdId
  const dashboardRequestGenerationRef = useRef(0)
  const homeBasis = dashboardPreferences.template === 'CASH_FLOW' ? 'CASH' : 'ACCRUAL'
  const folderAutoScanRef = useRef(folderAutoScan)
  const hydratedFolderItemsRef = useRef(new Set<string>())
  const folderRefreshBusyRef = useRef(false)

  useEffect(() => { if (page !== 'budgets') setSavingsActive(false) }, [page])
  // Let the stored page follow what is shown, whichever path left More requested in Full mode (household switch, mode change).
  useEffect(() => { if (!simple && requestedPage === 'more') setPage('overview') }, [requestedPage, simple])

  useEffect(() => { scrollWorkspaceToTop() }, [page])

  const refreshFolderInbox = useCallback(async (hydrate = folderAutoScanRef.current) => {
    const householdId = activeHouseholdId
    if (!householdId || platformClient.runtime !== 'tauri' || folderRefreshBusyRef.current) return
    folderRefreshBusyRef.current = true
    setFolderInboxBusy(true)
    try {
      let items = await platformClient.listWatchedFileInbox(householdId, undefined, 200)
      setFolderInboxItems(items)
      setImportPreviews((current) => retainActiveFolderPreviews(current, items))
      setFolderInboxCounts(await platformClient.countWatchedFileInbox(householdId))
      const captureFolderIds = new Set((await platformClient.listWatchedFolders(householdId)).filter((folder) => folder.label === RECEIPT_FOLDER_LABEL).map((folder) => folder.id))
      const batch = hydrate ? selectFolderInboxHydrationBatch(items, hydratedFolderItemsRef.current).filter((item) => !captureFolderIds.has(item.watchedFolderId)) : []
      if (batch.length > 0) {
        const claim = await platformClient.claimWatchedFileInboxItems(householdId, batch.map((item) => item.id))
        recordClaimedFolderItems(hydratedFolderItemsRef.current, claim.items)
        for (const item of claim.items) {
          try {
            const loaded = await platformClient.readWatchedFile(householdId, item.watchedFolderId, item.relativePath)
            if (loaded.relativePath !== item.relativePath || loaded.byteSize !== item.byteSize || loaded.modifiedUnixMs !== item.modifiedUnixMs || loaded.mediaType !== item.mediaType) {
              await platformClient.markWatchedFileInboxFailed(householdId, item.id, claim.leaseToken, 'FILE_CHANGED_DURING_READ')
              hydratedFolderItemsRef.current.delete(item.id)
              continue
            }
            const file = new File([new Uint8Array(loaded.fileBytes)], loaded.fileName, { type: loaded.mediaType, lastModified: loaded.modifiedUnixMs ?? Date.now() })
            const parsed = (await previewImportFiles([file]))[0]
            if (!parsed) throw new Error('Preview was not produced')
            const preview = attachFolderInboxIdentity(parsed, item)
            setImportPreviews((current) => [...current.filter((candidate) => candidate.folderInboxItemId !== item.id), preview])
            const outcome = folderInboxPreviewOutcome(preview)
            if (outcome === 'READY') await platformClient.markWatchedFileInboxReady(householdId, item.id, claim.leaseToken)
            else if (outcome === 'NEEDS_MAPPING') await platformClient.markWatchedFileInboxNeedsMapping(householdId, item.id, claim.leaseToken)
            else { await platformClient.markWatchedFileInboxFailed(householdId, item.id, claim.leaseToken, folderInboxFailureCode(preview)); hydratedFolderItemsRef.current.delete(item.id) }
          } catch (error) {
            const failureCode = error instanceof PlatformIpcError && error.code === 'CLOUD_FILE_UNAVAILABLE'
              ? 'CLOUD_FILE_UNAVAILABLE'
              : 'PREVIEW_FAILED'
            try { await platformClient.markWatchedFileInboxFailed(householdId, item.id, claim.leaseToken, failureCode) } catch { /* stale leases are recovered natively */ }
            hydratedFolderItemsRef.current.delete(item.id)
          }
        }
        items = await platformClient.listWatchedFileInbox(householdId, undefined, 200)
        setFolderInboxItems(items)
        setImportPreviews((current) => retainActiveFolderPreviews(current, items))
        setFolderInboxCounts(await platformClient.countWatchedFileInbox(householdId))
      }
    } catch {
      // Durable native state remains authoritative. A later discovery event,
      // manual refresh, or scan interval retries without duplicating a post.
    } finally {
      folderRefreshBusyRef.current = false
      setFolderInboxBusy(false)
    }
  }, [activeHouseholdId])

  const retryFolderInboxItem = useCallback(async (itemId: string) => {
    if (!activeHouseholdId) return
    await platformClient.retryWatchedFileInboxItem(activeHouseholdId, itemId)
    hydratedFolderItemsRef.current.delete(itemId)
    await refreshFolderInbox(true)
  }, [activeHouseholdId, refreshFolderInbox])

  const ignoreFolderInboxItem = useCallback(async (itemId: string) => {
    if (!activeHouseholdId) return
    await platformClient.ignoreWatchedFileInboxItem(activeHouseholdId, itemId)
    hydratedFolderItemsRef.current.add(itemId)
    setImportPreviews((current) => current.filter((preview) => preview.folderInboxItemId !== itemId))
    await refreshFolderInbox()
  }, [activeHouseholdId, refreshFolderInbox])

  const setFolderAutoScan = (enabled: boolean) => {
    folderAutoScanRef.current = enabled
    setFolderAutoScanState(enabled)
    globalThis.localStorage?.setItem('kakeflow.folder-auto-scan', enabled ? 'on' : 'off')
  }

  useEffect(() => {
    let active = true
    void Promise.all([platformClient.bootstrap(), platformClient.listHouseholds()]).then(([result, householdList]) => {
      if (active) {
        setBootstrap(result)
        setHouseholds(householdList)
        setActiveHouseholdId((current) => {
          const available = householdList.some((household) => household.id === current) ? current : householdList[0]?.id ?? null
          if (available) globalThis.localStorage?.setItem('kakeflow.activeHouseholdId', available)
          return available
        })
        setDesktopLoaded(true)
      }
    }).catch(() => {
      if (active) {
        setBootstrap(null)
        setDesktopLoaded(true)
      }
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const householdId = activeHouseholdId
    if (!householdId || platformClient.runtime !== 'tauri') {
      setAccounts([])
      setHouseholdMembers([])
      setActiveAttributionScope(ALL_ATTRIBUTION_SCOPE)
      return
    }
    let active = true
    void Promise.all([platformClient.listAccounts(householdId), platformClient.listHouseholdMembers(householdId)]).then(([accountList, memberList]) => {
      if (active) {
        setAccounts(accountList)
        setHouseholdMembers(memberList)
        const saved = readSavedAttributionScopes()[householdId] ?? ALL_ATTRIBUTION_SCOPE
        const restored = saved.kind !== 'MEMBER' || memberList.some((member) => member.id === saved.memberId) ? saved : ALL_ATTRIBUTION_SCOPE
        setActiveAttributionScope(restored)
        if (restored.kind === 'ALL' && saved.kind === 'MEMBER') writeSavedAttributionScope(householdId, restored)
      }
    }).catch(() => {
      if (active) { setAccounts([]); setHouseholdMembers([]); setActiveAttributionScope(ALL_ATTRIBUTION_SCOPE) }
    })
    return () => { active = false }
  }, [activeHouseholdId])

  useEffect(() => {
    const householdId = activeHouseholdId
    if (!householdId || platformClient.runtime !== 'tauri') { setCapturePendingCount(0); return }
    let active = true
    const refresh = async () => {
      try {
        const items = await platformClient.listMobileCaptureInbox(householdId)
        if (active) setCapturePendingCount(items.filter((item) => ['RECEIVED', 'OCR_READY', 'OCR_REVIEW_REQUIRED', 'FAILED_RETRYABLE'].includes(item.state)).length)
      } catch { /* keep the last known count until the next local refresh */ }
    }
    void refresh()
    const timer = globalThis.setInterval(() => void refresh(), 30_000)
    return () => { active = false; globalThis.clearInterval(timer) }
  }, [activeHouseholdId, ledgerRevision])

  useEffect(() => {
    const householdId = activeHouseholdId
    let active = true
    setDashboardPreferences(defaultDashboardPreferences(householdId ?? ''))
    if (!householdId) { setDashboardPreferencesBusy(false); return () => { active = false } }
    setDashboardPreferencesBusy(true)
    void platformClient.getDashboardPreferences(householdId).then((preferences) => {
      if (active && preferences.householdId === householdId) setDashboardPreferences(preferences)
    }).catch(() => {
      if (active) setDashboardPreferences(defaultDashboardPreferences(householdId))
    }).finally(() => {
      if (active) setDashboardPreferencesBusy(false)
    })
    return () => { active = false }
  }, [activeHouseholdId])

  useEffect(() => {
    const root = document.documentElement
    const media = globalThis.matchMedia?.('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolvedTheme = dashboardPreferences.theme === 'SYSTEM' ? media?.matches ? 'dark' : 'light' : dashboardPreferences.theme.toLowerCase()
      root.dataset.theme = resolvedTheme
      root.dataset.themePreference = dashboardPreferences.theme.toLowerCase()
      root.dataset.density = dashboardPreferences.density.toLowerCase()
    }
    apply()
    if (dashboardPreferences.theme === 'SYSTEM') media?.addEventListener?.('change', apply)
    return () => media?.removeEventListener?.('change', apply)
  }, [dashboardPreferences.density, dashboardPreferences.theme])

  useEffect(() => {
    const householdId = activeHouseholdId
    setAccountGroups([])
    setActiveAccountGroupId(null)
    if (!householdId || platformClient.runtime !== 'tauri') return
    let active = true
    void accountGroupExportPlatform.listGroups(householdId).then((groups) => {
      if (!active) return
      setAccountGroups(groups)
      const saved = readSavedAccountScope()
      const restored = saved?.householdId === householdId && groups.some((group) => group.id === saved.groupId) ? saved.groupId : null
      setActiveAccountGroupId(restored)
      if (!restored) globalThis.localStorage?.removeItem(ACCOUNT_SCOPE_STORAGE_KEY)
    }).catch(() => {
      if (active) {
        setAccountGroups([])
        setActiveAccountGroupId(null)
        globalThis.localStorage?.removeItem(ACCOUNT_SCOPE_STORAGE_KEY)
      }
    })
    return () => { active = false }
  }, [activeHouseholdId])

  useEffect(() => {
    const householdId = activeHouseholdId
    if (!householdId || platformClient.runtime !== 'tauri') {
      setLiveDashboard(null)
      setLiveTransactions([])
      setImportCounts(null)
      setLiveCards([])
      setDashboardLoading(false)
      return
    }
    let active = true
    setDashboardLoading(true)
    setLiveDashboard(null)
    const requestGeneration = ++dashboardRequestGenerationRef.current
    const period = periodFromMonth(selectedMonth)
    // The dashboard totals and the four recent rows are read only by the Full Home; the Simple Home loads its own
    // figures. The import summary (Import, Audit) and the card settlements (Cards) are still needed in Simple mode.
    void Promise.all([
      simple ? null : platformClient.queryDashboard({ householdId, accountGroupId: effectiveAccountGroupId, attributionScope: effectiveAttributionScope, month: period.month, accountingBasis: homeBasis })
        // A group of accounts may leave the securities out, so only the whole household takes their value.
        .then((dashboard) => effectiveAccountGroupId ? dashboard : withSecurities(dashboard, () => securitiesPlatform.listSnapshots(householdId), (toDate) => loadAllRows(platformClient.queryTransactions, householdId, { toDate }))),
      simple ? null : platformClient.queryTransactions({ householdId, accountGroupId: effectiveAccountGroupId, attributionScope: effectiveAttributionScope, accountingBasis: homeBasis, fromDate: period.fromDate, toDate: period.toDate, page: 1, pageSize: 4 }),
      platformClient.importSummary(householdId),
      platformClient.listCardSettlements(householdId),
    ]).then(([dashboard, page, summary, cards]) => {
      if (active && dashboardRequestGenerationRef.current === requestGeneration && (dashboard === null || dashboard.accountingBasis === homeBasis)) { setLiveDashboard(dashboard); setLiveTransactions(page?.items ?? []); setImportCounts(summary); setLiveCards(cards); setDashboardLoading(false) }
    }).catch(() => {
      if (active && dashboardRequestGenerationRef.current === requestGeneration) { setLiveDashboard(null); setLiveTransactions([]); setImportCounts(null); setLiveCards([]); setDashboardLoading(false) }
    })
    return () => { active = false }
  }, [activeHouseholdId, effectiveAccountGroupId, effectiveAttributionScope, homeBasis, ledgerRevision, selectedMonth, simple])

  useEffect(() => {
    hydratedFolderItemsRef.current.clear()
    setFolderInboxItems([])
    setFolderInboxCounts(null)
    setImportPreviews((current) => current.filter((preview) => !preview.folderInboxItemId))
    if (!activeHouseholdId || platformClient.runtime !== 'tauri') return
    void refreshFolderInbox()
  }, [activeHouseholdId, refreshFolderInbox])

  useEffect(() => {
    const householdId = activeHouseholdId
    if (!householdId || platformClient.runtime !== 'tauri' || !folderAutoScan) return
    let disposed = false
    const scan = async () => {
      try {
        const folders = await platformClient.listWatchedFolders(householdId)
        for (const folder of folders) await platformClient.scanWatchedFolder(householdId, folder.id)
        if (!disposed) await refreshFolderInbox()
      } catch { /* the next bounded interval retries discovery without posting data */ }
    }
    void scan()
    const timer = globalThis.setInterval(() => void scan(), DEFAULT_FOLDER_SCAN_INTERVAL_MS)
    return () => { disposed = true; globalThis.clearInterval(timer) }
  }, [activeHouseholdId, folderAutoScan, refreshFolderInbox])

  useEffect(() => {
    if (!activeHouseholdId || platformClient.runtime !== 'tauri') return
    let disposed = false
    let unlisten: (() => void) | undefined
    void watchedFolderDiscoveryPlatform.subscribe((event) => {
      if (!disposed && event.householdId === activeHouseholdId) void refreshFolderInbox()
    }).then((stop) => { if (disposed) stop(); else unlisten = stop }).catch(() => undefined)
    return () => { disposed = true; unlisten?.() }
  }, [activeHouseholdId, refreshFolderInbox])

  const selectMonth = (month: string) => {
    const selected = periodFromMonth(month).month
    globalThis.localStorage?.setItem('kakeflow.selectedMonth', selected)
    setSelectedMonth(selected)
  }

  const activeHousehold = households.find((household) => household.id === activeHouseholdId) ?? null
  const activeAccountGroup = accountGroups.find((group) => group.id === effectiveAccountGroupId) ?? null
  const activeAttributionLabel = effectiveAttributionScope.kind === 'HOUSEHOLD_COMMON'
    ? localize("世帯共通")
    : effectiveAttributionScope.kind === 'MEMBER'
      ? householdMembers.find((member) => member.id === effectiveAttributionScope.memberId)?.displayName ?? localize("不明なメンバー")
      : localize("世帯全体")
  // The one-page overview reads the whole household; the detailed dashboard keeps its own filters.
  const monthOverview = !simple && !detailedHome && platformClient.runtime === 'tauri' && activeHouseholdId !== null
  const scopeAppliesToPage = (page === 'overview' && !monthOverview) || page === 'transactions' || page === 'cards' || page === 'investments' || page === 'reports' || page === 'recurring'
  const basisAppliesToPage = page === 'transactions' || page === 'reports'
  const scopedCards = activeAccountGroup
    ? liveCards.filter((card) => activeAccountGroup.accountIds.includes(card.cardAccountId))
    : liveCards
  const selectAccountGroup = (groupId: string | null) => {
    const selected = groupId && accountGroups.some((group) => group.id === groupId) ? groupId : null
    setActiveAccountGroupId(selected)
    if (selected && activeHouseholdId) globalThis.localStorage?.setItem(ACCOUNT_SCOPE_STORAGE_KEY, JSON.stringify({ householdId: activeHouseholdId, groupId: selected }))
    else globalThis.localStorage?.removeItem(ACCOUNT_SCOPE_STORAGE_KEY)
  }
  const selectAttributionScope = (scope: AttributionScopeDto) => {
    const selected = scope.kind === 'MEMBER' && !householdMembers.some((member) => member.id === scope.memberId) ? ALL_ATTRIBUTION_SCOPE : scope
    setActiveAttributionScope(selected)
    if (activeHouseholdId) writeSavedAttributionScope(activeHouseholdId, selected)
  }
  const replaceAccountGroups = (groups: readonly AccountGroupDto[]) => {
    setAccountGroups(groups)
    if (activeAccountGroupId && !groups.some((group) => group.id === activeAccountGroupId)) {
      setActiveAccountGroupId(null)
      globalThis.localStorage?.removeItem(ACCOUNT_SCOPE_STORAGE_KEY)
    }
  }
  const selectHousehold = (id: string) => {
    if (!households.some((household) => household.id === id)) return
    globalThis.localStorage?.setItem('kakeflow.activeHouseholdId', id)
    globalThis.localStorage?.removeItem(ACCOUNT_SCOPE_STORAGE_KEY)
    setActiveAccountGroupId(null)
    setActiveAttributionScope(ALL_ATTRIBUTION_SCOPE)
    setActiveHouseholdId(id)
  }
  const updateDashboardPreferences = (change: DashboardPreferenceChange) => {
    const householdId = activeHouseholdId
    if (dashboardPreferencesBusy) return
    const previous = dashboardPreferences
    const { widgetOrder, hiddenWidgets, ...globalChange } = change
    const currentLayout = activeDashboardLayout(dashboardPreferences)
    const templateLayouts = widgetOrder || hiddenWidgets ? {
      ...dashboardPreferences.templateLayouts,
      [dashboardPreferences.template]: { widgetOrder: widgetOrder ?? currentLayout.widgetOrder, hiddenWidgets: hiddenWidgets ?? currentLayout.hiddenWidgets },
    } : dashboardPreferences.templateLayouts
    const next = { ...dashboardPreferences, ...globalChange, templateLayouts, householdId: householdId ?? dashboardPreferences.householdId }
    setDashboardPreferences(next)
    if (!householdId || platformClient.runtime === 'web') return
    setDashboardPreferencesBusy(true)
    void platformClient.upsertDashboardPreferences({ householdId, template: next.template, theme: next.theme, density: next.density, templateLayouts: next.templateLayouts }).then((saved) => {
      setDashboardPreferences((current) => current.householdId === saved.householdId ? saved : current)
    }).catch(() => {
      setDashboardPreferences((current) => current.householdId === previous.householdId ? previous : current)
    }).finally(() => {
      if (dashboardPreferencesHouseholdRef.current === householdId) setDashboardPreferencesBusy(false)
    })
  }

  const openImportPage = () => {
    setSavingsActive(false)
    setDetailedImport(false)
    setImportInitialView('LOCAL')
    setPage('import')
  }
  const openDetailedImport = (initialView: 'LOCAL' | 'CONNECTORS' = 'LOCAL') => {
    setSavingsActive(false)
    setDetailedImport(true)
    setImportInitialView(initialView)
    setPage('import')
  }
  // Counts the requests to open the filing panel; leaving the page by any other way resets it.
  const [tidyRequest, setTidyRequest] = useState(0)
  // Simple mode shows its own short list; the detailed ledger opens only for what the short one cannot do.
  const [detailedLedger, setDetailedLedger] = useState(false)
  const [accountsRequested, setAccountsRequested] = useState(false)
  const openTidy = () => { setSavingsActive(false); setDetailedLedger(true); setTidyRequest((value) => value + 1); setPage('transactions') }
  const navigateToPage = (next: PageId) => {
    setTidyRequest(0)
    setDetailedLedger(false)
    setAccountsRequested(false)
    setSavingsActive(false)
    if (next === 'reports') setReportsInitialView('CALENDAR')
    if (next === 'import') { openImportPage(); return }
    setPage(next)
  }
  const openSavings = () => {
    setPage('budgets')
    setSavingsActive(true)
    // BudgetsPage scrolls to its goals panel once its data has loaded.
    setGoalsFocusRequest((value) => value + 1)
  }
  const selectSimpleTab = (tab: SimpleTab) => {
    if (tab === 'savings') { openSavings(); return }
    const target = SIMPLE_TABS.find((item) => item.id === tab)
    if (!target) return
    // A tab for the page already open (Budget after Savings) does not change `page`, so the reset effect would not run.
    if (target.page === page) scrollWorkspaceToTop()
    navigateToPage(target.page)
  }
  const changeUiMode = (mode: UiMode) => {
    if (activeHouseholdId) writeUiMode(activeHouseholdId, mode)
    setUiModeChoice({ householdId: activeHouseholdId, mode })
    setQuickAddOpen(false)
    // The More page belongs to Simple mode; Full mode starts again from its Home.
    if (mode === 'full' && page === 'more') navigateToPage('overview')
  }
  const openTransaction = (transactionId: string) => {
    navigateToPage('transactions')
    setDetailedLedger(true)
    globalThis.setTimeout(() => globalThis.dispatchEvent(new CustomEvent('kakeflow:open-transaction', { detail: { transactionId } })), 0)
  }
  const quickAddSaved = ({ transactionId, amountJpy, categoryName }: { transactionId: string; amountJpy: number; categoryName: string }) => {
    setQuickAddOpen(false)
    setLedgerRevision((value) => value + 1)
    showToast(`${localize("保存しました")} ${yen(amountJpy)} · ${categoryName}`, 'success', { label: localize("修正"), onAction: () => openTransaction(transactionId) })
  }
  const runGlobalSearch = (query: string) => {
    const search = parseLedgerSearch(query, currentTokyoPeriod().month)
    if (search.month) selectMonth(search.month)
    setDetailedLedger(true)
    setSavingsActive(false)
    setPage('transactions')
    globalThis.setTimeout(() => globalThis.dispatchEvent(new CustomEvent('kakeflow:global-search', { detail: search })), 0)
  }
  const openManualEntry = () => {
    if (simple) { setQuickAddOpen(true); return }
    setSavingsActive(false)
    setPage('transactions')
    globalThis.setTimeout(() => globalThis.dispatchEvent(new CustomEvent('kakeflow:manual-entry')), 0)
  }
  const openConnectorConfiguration = (destination: ConfigurationDestinationDto) => {
    if (destination === 'WATCHED_FOLDER_SETTINGS') openDetailedImport('CONNECTORS')
    else if (destination === 'IMPORT_INBOX') openDetailedImport()
    globalThis.setTimeout(() => revealConnectorDestination(destination), 0)
  }
  const toggleSidebar = () => setSidebarCollapsed((current) => {
    const next = !current
    globalThis.localStorage?.setItem('kakeflow.sidebar-collapsed', String(next))
    return next
  })
  const openAllActions = () => {
    setSavingsActive(false)
    setReportsInitialView('ACTIONS')
    setPage('reports')
  }

  // Last week's spending for the Simple home digest: every page of confirmed, calculation-target rows in the range.
  const weekExpenseTotal = useCallback(async (from: string, to: string) => {
    if (!activeHouseholdId) return 0
    const rows: TransactionRowDto[] = []
    for (let page = 1; page <= 40; page += 1) {
      const result = await platformClient.queryTransactions({ householdId: activeHouseholdId, attributionScope: ALL_ATTRIBUTION_SCOPE, accountingBasis: 'ACCRUAL', calculationTargetFilter: 'INCLUDED', fromDate: from, toDate: to, page, pageSize: 100 })
      rows.push(...result.items)
      if (page >= result.totalPages) break
    }
    return spendingBetween(rows, from, to)
  }, [activeHouseholdId])

  const homeActions: readonly HomeAction[] = [
    { id: 'add', icon: PencilLine, tone: 'blue', title: localize("支出を記録する"), detail: localize("金額とカテゴリーだけで完了"), onSelect: () => setQuickAddOpen(true) },
    { id: 'import', icon: FileDown, tone: 'teal', title: localize("明細を取り込む"), detail: localize("カード・PayPay・銀行のファイル"), onSelect: () => openImportPage() },
    { id: 'tidy', icon: Store, tone: 'mustard', title: localize("お店を分類する"), detail: localize("一度選べば過去の分もまとめて"), onSelect: () => openTidy() },
    { id: 'budget', icon: Target, tone: 'sky', title: localize("予算を見る"), detail: localize("カテゴリーごとの残り"), onSelect: () => navigateToPage('budgets') },
    { id: 'fixed', icon: Repeat2, tone: 'rose', title: localize("固定費を見直す"), detail: localize("値上がりした支払いを確認"), onSelect: () => navigateToPage('recurring') },
    { id: 'family', icon: Users, tone: 'violet', title: localize("家族で使う"), detail: localize("だれが使ったかを分ける"), onSelect: () => navigateToPage('family') },
  ]
  const ledgerChanged = useCallback(() => setLedgerRevision((value) => value + 1), [])
  const addData = useAddData({ householdId: platformClient.runtime === 'tauri' ? activeHouseholdId : null, client: platformClient, pdf: addDataReader, onChanged: ledgerChanged })
  const loadMonthRows = useCallback((month: string) => activeHouseholdId ? loadAllRows(platformClient.queryTransactions, activeHouseholdId, monthRange(month)) : Promise.resolve([]), [activeHouseholdId])
  const loadRowsBetween = useCallback((fromDate: string, toDate: string) => activeHouseholdId ? loadAllRows(platformClient.queryTransactions, activeHouseholdId, { fromDate, toDate }) : Promise.resolve([]), [activeHouseholdId])
  useStatementNotice({ householdId: platformClient.runtime === 'tauri' ? activeHouseholdId : null, accounts, loadRows: loadRowsBetween, notify })
  const editTransactions = async (ids: readonly string[], change: Parameters<typeof changeTransactions>[3]) => activeHouseholdId ? changeTransactions(platformClient, activeHouseholdId, ids, change) : { updated: 0, skipped: ids.length }
  // The browser preview has no ledger, so it keeps showing the demo pages.
  const simplePages = simple && platformClient.runtime === 'tauri' && activeHouseholdId !== null
  const loadFixedCosts = useCallback(() => queryFixedCostReview(tauriInvoke, { householdId: activeHouseholdId ?? '', accountGroupId: null, attributionScope: ALL_ATTRIBUTION_SCOPE, asOf: periodFromMonth(selectedMonth).toDate }), [activeHouseholdId, selectedMonth])
  const reloadMembers = async () => { if (activeHouseholdId) setHouseholdMembers(await platformClient.listHouseholdMembers(activeHouseholdId)) }
  const displayedHouseholdName = activeHousehold?.name ?? (platformClient.runtime === 'web' ? localize("田中家") : localize("家計"))
  const pageContent = {
    overview: simple
      ? <SimpleHome householdId={activeHouseholdId} householdName={displayedHouseholdName} month={selectedMonth} revision={ledgerRevision} onSetLimit={() => navigateToPage('budgets')} monthArrows={false} onOpenImport={() => openImportPage()} onTidy={openTidy} actions={simplePages ? homeActions : undefined} onOpenBudgets={() => navigateToPage('budgets')} onOpenSavings={openSavings} onGoToCurrentMonth={() => selectMonth(currentTokyoPeriod().month)} onShiftMonth={(delta) => selectMonth(shiftMonth(selectedMonth, delta))} weekExpenseTotal={weekExpenseTotal} client={platformClient}
        familyCard={activeHouseholdId && <FamilyCard householdId={activeHouseholdId} month={selectedMonth} revision={ledgerRevision} members={householdMembers} client={platformClient} />} />
      : monthOverview ? <>{activeHouseholdId && platformClient.runtime === 'tauri' && <HomeNotes key={activeHouseholdId} householdId={activeHouseholdId} month={selectedMonth} revision={ledgerRevision} accounts={accounts} client={platformClient} loadRows={loadRowsBetween} onAddData={() => openImportPage()} onSearch={runGlobalSearch} onOpenMonth={selectMonth} openSite={openSite} />}<MonthOverview month={selectedMonth} revision={ledgerRevision} accounts={accounts} loadRows={loadRowsBetween} onAddData={() => openImportPage()} onTidy={openTidy} onSearch={runGlobalSearch}
        onOpenFixed={() => navigateToPage('recurring')} onPreviousMonth={() => selectMonth(shiftMonth(selectedMonth, -1))} onOpenDetailed={() => chooseDetailedHome(true)} /></>
      : <>{platformClient.runtime === 'tauri' && <button type="button" className="text-btn" onClick={() => chooseDetailedHome(false)}>{localize("かんたんな概要に戻る")}</button>}<Overview setPage={navigateToPage} openAllActions={openAllActions} householdId={activeHouseholdId} accountGroupId={effectiveAccountGroupId} attributionScope={effectiveAttributionScope} revision={ledgerRevision} liveDashboard={liveDashboard} liveTransactions={liveTransactions} liveCards={scopedCards} importCounts={importCounts} dashboardLoading={dashboardLoading} desktop={platformClient.runtime === 'tauri'} householdName={activeHousehold?.name ?? (platformClient.runtime === 'web' ? localize("田中家") : localize("家計"))} month={selectedMonth} preferences={dashboardPreferences} preferencesBusy={dashboardPreferencesBusy} updatePreferences={updateDashboardPreferences} /></>,
    transactions: simplePages && !detailedLedger
      ? <SimpleLedger month={selectedMonth} revision={ledgerRevision} accounts={accounts} members={householdMembers} loadRows={loadMonthRows}
        setCategory={(ids, categoryAccountId) => editTransactions(ids, { categoryAccount: accounts.find((account) => account.id === categoryAccountId) })}
        setMember={(id, attributedMemberId) => editTransactions([id], { attributedMemberId })}
        onChanged={ledgerChanged} onAdd={() => setQuickAddOpen(true)} onImport={() => openImportPage()} onTidy={openTidy} onOpenFamily={() => navigateToPage('family')} onOpenDetailed={() => setDetailedLedger(true)} />
      : <TransactionsPage key={`tidy-${tidyRequest}`} onSearch={runGlobalSearch} tidyRequest={tidyRequest} householdId={activeHouseholdId} accountGroupId={effectiveAccountGroupId} accountGroups={simple ? [] : accountGroups} onAccountGroupChange={selectAccountGroup} attributionScope={effectiveAttributionScope} revision={ledgerRevision} month={selectedMonth} basis={workspaceBasis === 'CASH' ? 'CASH' : 'ACCRUAL'} onBasisChange={setWorkspaceBasis} accounts={accounts} members={householdMembers} onChanged={() => setLedgerRevision((value) => value + 1)} />,
    import: !detailedImport && platformClient.runtime === 'tauri' && activeHouseholdId ? <AddDataPage householdId={activeHouseholdId} client={platformClient} data={addData} accounts={accounts} revision={ledgerRevision} openSite={openSite}
      waitingFiles={importCounts?.reviewRequired ?? 0} onChanged={ledgerChanged}
      onOpenDetailed={(files) => { if (files.length > 0) setImportPreviews((current) => [...files, ...current.filter((item) => !files.some((file) => file.id === item.id))]); openDetailedImport() }}
      onOpenConnectors={() => openDetailedImport('CONNECTORS')} onOpenTransactions={() => navigateToPage('transactions')} onOpenTidy={openTidy} />
      : <ImportPage previews={importPreviews} setPreviews={setImportPreviews} householdId={activeHouseholdId} accounts={accounts} members={householdMembers} summary={importCounts} onChanged={() => setLedgerRevision((value) => value + 1)} folderInbox={{ items: folderInboxItems, counts: folderInboxCounts, autoScan: folderAutoScan, busy: folderInboxBusy, setAutoScan: setFolderAutoScan, refresh: refreshFolderInbox, retry: retryFolderInboxItem, ignore: ignoreFolderInboxItem }} initialView={importInitialView} simple={simplePages} />,
    capture: <CaptureInboxWorkspace householdId={activeHouseholdId} accounts={accounts} onOpenImport={() => openDetailedImport()} onChanged={() => setLedgerRevision((value) => value + 1)} onInboxCountChanged={setCapturePendingCount} />,
    cards: <CardsPage cards={liveCards} householdId={activeHouseholdId} accounts={accounts} revision={ledgerRevision} onChanged={() => setLedgerRevision((value) => value + 1)} month={selectedMonth} />,
    investments: <InvestmentsPage householdId={activeHouseholdId} revision={ledgerRevision} onLedgerChanged={ledgerChanged} openImport={() => openDetailedImport()} />,
    reports: <ReportsPage householdId={activeHouseholdId} accountGroupId={effectiveAccountGroupId} attributionScope={effectiveAttributionScope} accountGroups={accountGroups} onGroupsChanged={replaceAccountGroups} accounts={accounts} month={selectedMonth} revision={ledgerRevision} initialView={reportsInitialView} openPage={navigateToPage} />,
    budgets: simplePages
      ? savingsActive
        ? <SimpleSavings householdId={activeHouseholdId} revision={ledgerRevision} client={platformClient} onChanged={ledgerChanged} />
        : <SimpleBudget householdId={activeHouseholdId} month={selectedMonth} revision={ledgerRevision} accounts={accounts} client={platformClient} onChanged={ledgerChanged} />
      : <BudgetsPage householdId={activeHouseholdId} accounts={accounts} month={selectedMonth} revision={ledgerRevision} onChanged={() => setLedgerRevision((value) => value + 1)} focusGoalsRequest={savingsActive ? goalsFocusRequest : 0} />,
    recurring: simplePages && !detailedLedger
      ? <SimpleFixed load={loadFixedCosts} revision={ledgerRevision} onOpenDetailed={() => setDetailedLedger(true)} />
      : <RecurringPage householdId={activeHouseholdId} accountGroupId={effectiveAccountGroupId} attributionScope={effectiveAttributionScope} month={selectedMonth} revision={ledgerRevision} openTransactions={() => setPage('transactions')} />,
    rules: <RulesPage householdId={activeHouseholdId} accounts={accounts} />,
    family: simplePages && !detailedLedger
      ? <SimpleFamily householdId={activeHouseholdId} members={householdMembers} client={platformClient} onChanged={reloadMembers} onOpenDetailed={() => setDetailedLedger(true)} />
      : <FamilyPage householdId={activeHouseholdId} members={householdMembers} accounts={accounts} onMembersChanged={async () => { if (activeHouseholdId) { const next = await platformClient.listHouseholdMembers(activeHouseholdId); setHouseholdMembers(next); if (activeAttributionScope.kind === 'MEMBER' && !next.some((member) => member.id === activeAttributionScope.memberId)) selectAttributionScope(ALL_ATTRIBUTION_SCOPE) } }} />,
    audit: <AuditReadinessPage counts={importCounts} onOpenImport={() => openDetailedImport()} onOpenTransactions={() => setPage('transactions')} />,
    settings: <SettingsPage householdName={activeHousehold?.name ?? null} features={<FeatureTiles pendingReceipts={capturePendingCount} onOpen={navigateToPage} />} householdId={activeHouseholdId} accounts={accounts} members={householdMembers} preferences={dashboardPreferences} onPreferencesChanged={updateDashboardPreferences} onAccountsChanged={async () => { if (activeHouseholdId) setAccounts(await platformClient.listAccounts(activeHouseholdId)) }} uiMode={uiMode} onUiModeChange={changeUiMode} simple={simplePages} openAccounts={accountsRequested}
      integrationControl={<SettingsConnectorControl householdId={activeHouseholdId} onConfigure={openConnectorConfiguration} />}
      updates={<AppUpdatePanel enabled={platformClient.runtime === 'tauri'} />}
      connectors={<SettingsDisclosure title={localize("コネクタ")} description={localize("Drive、Gmail、iCloud、モバイル・デスクトップリレー")}><IcloudDriveInboxSettingsPanel householdId={activeHouseholdId} /><GoogleDriveSettingsPanel householdId={activeHouseholdId} /><GmailSettingsPanel householdId={activeHouseholdId} /><SyncSettingsPanels householdId={activeHouseholdId} members={householdMembers} /></SettingsDisclosure>}
      groupsExport={<SettingsDisclosure title={localize("口座グループ・出力")} description={localize("保存済みスコープと台帳エクスポートを管理")}><AccountGroupsExportPanel householdId={activeHouseholdId} accounts={accounts} month={selectedMonth} groups={accountGroups} selectedAccountGroupId={activeAccountGroupId} attributionScope={activeAttributionScope} onGroupsChanged={replaceAccountGroups} /></SettingsDisclosure>}
      parsers={platformClient.runtime === 'tauri' && <SettingsDisclosure title={localize("パーサープロファイル")} description={localize("未対応CSVの区切り・文字コード・列対応を管理")}><DelimitedParserProfilesPanel householdId={activeHouseholdId} /></SettingsDisclosure>} />,
    // Simple mode's More page; Full mode never links here, so it simply renders the same list.
    more: <SimpleMorePage mode={uiMode} onModeChange={changeUiMode} onNavigate={navigateToPage} />,
  }[page]
  const completeHouseholdCreation = (household: HouseholdDto) => {
    setHouseholds((current) => [...current.filter((item) => item.id !== household.id), household])
    globalThis.localStorage?.setItem('kakeflow.activeHouseholdId', household.id)
    // Stored explicitly so the household stays in Simple even if the default home changes again.
    writeUiMode(household.id, 'simple')
    setUiModeChoice({ householdId: household.id, mode: 'simple' })
    setActiveHouseholdId(household.id)
    setShowCreateHousehold(false)
  }
  const showFirstRun = platformClient.runtime === 'tauri' && desktopLoaded && households.length === 0
  const paletteSearch = useMemo(() => activeHouseholdId && platformClient.runtime === 'tauri'
    ? async (search: string) => (await platformClient.queryTransactions({ householdId: activeHouseholdId, attributionScope: { kind: 'ALL' }, accountingBasis: 'ACCRUAL', search, page: 1, pageSize: 8 })).items
        .map((row) => ({ id: row.id, occurredOn: row.occurredOn, payee: row.payee, description: row.description, amountJpy: row.amountJpy }))
    : undefined, [activeHouseholdId])
  const palettePages = useMemo(() => navigation.map((item) => ({ id: item.id, label: localize(item.label) })), [])
  const nativeWindow = platformClient.runtime === 'tauri'
  return <div className={`app-shell${nativeWindow ? ' app-shell--native' : ''}${simple ? ' app-shell--simple' : ''}${simple && sidebarOpen ? ' app-shell--drawer-open' : ''}`}><CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} pages={palettePages} onNavigate={navigateToPage} searchTransactions={paletteSearch} />{!nativeWindow && <DesktopTitleBar householdName={displayedHouseholdName} />}<Sidebar page={page} setPage={navigateToPage} open={sidebarOpen} close={() => setSidebarOpen(false)} collapsed={sidebarCollapsed} toggleCollapsed={toggleSidebar} bootstrap={bootstrap} households={households} activeHouseholdId={activeHouseholdId} selectHousehold={selectHousehold} createHousehold={() => setShowCreateHousehold(true)} importActionableCount={folderInboxCounts?.actionable ?? 0} capturePendingCount={capturePendingCount} simple={simple} savingsActive={savingsActive} onSelectTab={selectSimpleTab} /><div className="main-shell"><Topbar page={page} openMenu={() => setSidebarOpen(true)} onGlobalSearch={runGlobalSearch} onManualEntry={openManualEntry} onImport={() => openImportPage()} month={selectedMonth} setMonth={selectMonth} accountGroups={accountGroups} accountGroupId={activeAccountGroupId} setAccountGroupId={selectAccountGroup} attributionScope={activeAttributionScope} setAttributionScope={selectAttributionScope} members={householdMembers} showAccountScope={!simple && scopeAppliesToPage} showBasis={!simple && basisAppliesToPage} basis={workspaceBasis} setBasis={setWorkspaceBasis} simple={simple} simpleTitle={simplePages && tabForPage(page, savingsActive) !== 'more' && page !== 'overview' ? SIMPLE_TABS.find((tab) => tab.id === tabForPage(page, savingsActive))?.label : undefined} /><main><div className="workspace-content">{effectiveAttributionScope.kind !== 'ALL' && scopeAppliesToPage && <p className="attribution-scope-disclosure">{localize("家族集計範囲:")} <strong>{activeAttributionLabel}</strong>{localize("。収支・取引のみを絞り込みます。純資産・資産残高・貯蓄目標・インポート状況は世帯全体です。")}</p>}{simple && page !== 'more' && page !== 'settings' && tabForPage(page, savingsActive) === 'more' && <MoreBackBar onBack={() => setPage('more')} />}{pageContent}{!simple && scopeAppliesToPage && <p className="scope-footnote">{localize("口座スコープ:")} <strong>{activeAccountGroup?.name ?? localize("すべての口座")}</strong>{activeAccountGroup ? localize(` ・ ${activeAccountGroup.accountIds.length}口座`) : ''}</p>}</div></main></div>{simple && <><button type="button" className="primary-btn simple-add-fab" onClick={() => setQuickAddOpen(true)}>{localize("＋ 支出を記録")}</button><SimpleTabBar active={tabForPage(page, savingsActive)} onSelect={selectSimpleTab} /><QuickAddSheet open={quickAddOpen} householdId={activeHouseholdId} accounts={accounts} onClose={() => setQuickAddOpen(false)} onSaved={quickAddSaved} onSetupAccounts={() => { setQuickAddOpen(false); navigateToPage('settings'); setAccountsRequested(true) }} client={platformClient} /></>}<ToastCenter />{(showFirstRun || showCreateHousehold) && <Onboarding onCancel={showFirstRun ? undefined : () => setShowCreateHousehold(false)} onCreated={completeHouseholdCreation} />}</div>
}

export default App
