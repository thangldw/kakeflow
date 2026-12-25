import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Download, FileCheck2, FileText, Layers, TrendingUp } from 'lucide-react'
import type { AccountGroupDto, AccountGroupKindDto, ExportAccountingBasisDto, ExportKindDto } from '../features/export/accountGroupExportPlatform'
import type { FinancialCalendarDto, MonthlyFinancialReportDto, YearlyFinancialReportDto } from '../features/calendar/financialCalendarPlatform'
import { FinancialCalendarView, MonthlyReportView } from '../features/reports/ReportViews'
import { AnnualReviewView } from '../features/reports/AnnualReviewView'
import { TaxSupportPanel } from '../features/reports/TaxSupportPanel'
import { TimeMachinePanel } from '../features/time-machine/TimeMachinePanel'
import { SafeToSpendPanel } from '../features/safe-to-spend/SafeToSpendPanel'
import { MonthlyActionsPanel } from '../features/reports/MonthlyActionsPanel'
import { BillRemindersPanel } from '../features/reminders/BillRemindersPanel'
import { BalanceCheckPanel } from '../features/balance-check/BalanceCheckPanel'
import { DecisionJournalPanel } from '../features/decision-journal/DecisionJournalPanel'
import { WarrantyPanel } from '../features/warranties/WarrantyPanel'
import { DuplicateChargesPanel } from '../features/duplicate-charges/DuplicateChargesPanel'
import { FurusatoPanel } from '../features/furusato/FurusatoPanel'
import { MedicalCapPanel } from '../features/medical-cap/MedicalCapPanel'
import { DataConfidencePanel } from '../features/data-confidence/DataConfidencePanel'
import { AnnualMilestonesPanel } from '../features/reports/AnnualMilestonesPanel'
import { MonthCloseChecklistPanel } from '../features/reports/MonthCloseChecklistPanel'
import type { TaxTransaction } from '../features/reports/taxSupport'
import type { ActionCenterDto, ActionItemDto } from '../features/actions/actionCenterPlatform'
import { ActionCenter } from '../features/actions/ActionCenter'
import { pageForAction } from '../features/actions/actionCenterModel'
import { platformClient } from '../platform'
import type { AccountDto, AttributionScopeDto } from '../platform'
import type { PageId } from '../types'
import { localize } from '../i18n'
import { showToast } from '../toast'
import { MonthlyContextNotes } from '../features/gemini/GeminiFeatureSuite'
import { currentTokyoDate, periodFromMonth } from './period'
import { accountGroupExportPlatform, actionCenterPlatform, financialCalendarPlatform } from './platforms'
import { FinancialIntelligencePanel, FixedCostReviewPanel } from './RecurringPage'
import { PageHeader } from './PageHeader'

export function AccountGroupsExportPanel({ householdId, accounts, month, groups, selectedAccountGroupId, attributionScope, onGroupsChanged }: { householdId: string | null; accounts: readonly AccountDto[]; month: string; groups: readonly AccountGroupDto[]; selectedAccountGroupId: string | null; attributionScope: AttributionScopeDto; onGroupsChanged: (groups: readonly AccountGroupDto[]) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountGroupKindDto>('FAMILY')
  const [selectedAccounts, setSelectedAccounts] = useState<ReadonlySet<string>>(() => new Set())
  const [exportKind, setExportKind] = useState<ExportKindDto>('TRANSACTIONS')
  const [basis, setBasis] = useState<ExportAccountingBasisDto>('ACCRUAL')
  const [groupId, setGroupId] = useState(selectedAccountGroupId ?? '')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const period = periodFromMonth(month)
  const reload = async () => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    onGroupsChanged(await accountGroupExportPlatform.listGroups(householdId))
  }
  useEffect(() => { setGroupId(selectedAccountGroupId ?? '') }, [selectedAccountGroupId])
  const createGroup = async () => {
    if (!householdId || !name.trim() || selectedAccounts.size === 0) { setNotice(localize("グループ名と1つ以上の口座を選択してください。")); return }
    setBusy(true); setNotice('')
    try { await accountGroupExportPlatform.createGroup({ id: crypto.randomUUID(), householdId, name: name.trim(), groupKind: kind, accountIds: [...selectedAccounts] }); setName(''); setSelectedAccounts(new Set()); await reload(); setNotice(localize("口座グループを保存しました。")) }
    catch { setNotice(localize("口座グループを保存できませんでした。")) }
    finally { setBusy(false) }
  }
  const deleteGroup = async (group: AccountGroupDto) => {
    if (!householdId) return
    setBusy(true)
    try { await accountGroupExportPlatform.deleteGroup(householdId, group.id); if (groupId === group.id) setGroupId(''); await reload(); setNotice(localize("口座グループを削除しました。")) }
    catch { setNotice(localize("口座グループを削除できませんでした。")) }
    finally { setBusy(false) }
  }
  const exportCsv = async () => {
    if (!householdId) return
    setBusy(true); setNotice('')
    try {
      const saved = await accountGroupExportPlatform.saveCsv({ householdId, exportKind, accountingBasis: basis, groupId: groupId || null, attributionScope, fromDate: period.fromDate, toDate: period.toDate })
      setNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行）を保存しました。`) : localize("エクスポートをキャンセルしました。"))
      if (saved) showToast(localize("CSVを保存しました。"))
    } catch { setNotice(localize("CSVを書き出せませんでした。対象期間とグループを確認してください。")) }
    finally { setBusy(false) }
  }
  const exportXlsx = async () => {
    if (!householdId || exportKind !== 'TRANSACTIONS') return
    setBusy(true); setNotice('')
    try {
      const saved = await accountGroupExportPlatform.saveTransactionLedgerXlsx({ householdId, exportKind, accountingBasis: basis, groupId: groupId || null, attributionScope, fromDate: period.fromDate, toDate: period.toDate })
      setNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行）を保存しました。`) : localize("Excelエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("取引台帳Excelを保存しました。"))
    } catch { setNotice(localize("取引台帳Excelを書き出せませんでした。対象期間とグループを確認してください。")) }
    finally { setBusy(false) }
  }
  const exportPdf = async () => {
    if (!householdId || exportKind !== 'TRANSACTIONS') return
    setBusy(true); setNotice('')
    try {
      const saved = await accountGroupExportPlatform.saveTransactionLedgerPdf({ householdId, exportKind, accountingBasis: basis, groupId: groupId || null, attributionScope, fromDate: period.fromDate, toDate: period.toDate })
      setNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行・${saved.pageCount}ページ）を保存しました。`) : localize("PDFエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("取引台帳PDFを保存しました。"))
    } catch { setNotice(localize("取引台帳PDFを書き出せませんでした。対象期間とグループを確認してください。")) }
    finally { setBusy(false) }
  }
  const kindLabels: Record<AccountGroupKindDto, string> = { FAMILY: localize("家族"), PERSONAL: localize("個人"), DAILY_SPENDING: localize("日常支出"), INVESTMENT: localize("投資"), BUSINESS: localize("事業"), TAX: localize("税務"), EDUCATION: localize("教育"), CUSTOM: localize("カスタム") }
  return <section className="groups-export-grid"><article className="panel account-group-panel"><div className="panel-head"><div><h2>{localize("口座グループ")}</h2><p>{localize("ダッシュボードと出力で再利用する保存済みスコープ")}</p></div><Layers size={19} /></div><div className="group-form"><input aria-label={localize("グループ名")} value={name} onChange={(event) => setName(event.target.value)} placeholder={localize("家族の生活費")} /><select aria-label={localize("グループ種別")} value={kind} onChange={(event) => setKind(event.target.value as AccountGroupKindDto)}>{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{localize(label)}</option>)}</select><div className="group-account-choices">{accounts.map((account) => <label key={account.id}><input type="checkbox" checked={selectedAccounts.has(account.id)} onChange={(event) => setSelectedAccounts((current) => { const next = new Set(current); if (event.target.checked) next.add(account.id); else next.delete(account.id); return next })} /><span>{account.name}</span></label>)}</div><button className="primary-btn" disabled={busy} onClick={() => void createGroup()}>{localize("グループを保存")}</button></div><div className="saved-groups">{groups.map((group) => <div key={group.id}><span><strong>{group.name}</strong><small>{kindLabels[group.groupKind]} ・ {group.accountIds.length}{localize("口座")}</small></span><button className="text-btn" disabled={busy} onClick={() => void deleteGroup(group)}>{localize("削除")}</button></div>)}{groups.length === 0 && <p className="empty-state">{localize("保存済みグループはありません。")}</p>}</div></article><article className="panel export-panel"><div className="panel-head"><div><h2>{localize("台帳エクスポート")}</h2><p>{localize("同じ確定データをCSV・Excel・PDFで保存")}</p></div><Download size={19} /></div><label>{localize("データ")}<select aria-label={localize("エクスポートデータ")} value={exportKind} onChange={(event) => setExportKind(event.target.value as ExportKindDto)}><option value="TRANSACTIONS">{localize("取引台帳")}</option><option value="PORTFOLIO_SNAPSHOTS">{localize("資産スナップショット")}</option></select></label><label>{localize("計上基準")}<select aria-label={localize("エクスポート計上基準")} value={basis} onChange={(event) => setBasis(event.target.value as ExportAccountingBasisDto)}><option value="ACCRUAL">{localize("発生ベース")}</option><option value="CASH">{localize("資金移動")}</option></select></label><label>{localize("口座スコープ")}<select aria-label={localize("エクスポートグループ")} value={groupId} onChange={(event) => setGroupId(event.target.value)}><option value="">{localize("すべての口座")}</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label><div className="export-period"><span>{localize("対象期間")}</span><strong>{period.fromDate} → {period.toDate}</strong></div><div className="monthly-review-export-actions"><button className="primary-btn" disabled={busy} onClick={() => void exportCsv()}>{busy ? localize("処理中…") : localize("CSVを保存")}</button>{exportKind === 'TRANSACTIONS' && <><button className="secondary-btn" disabled={busy} onClick={() => void exportXlsx()}>{busy ? localize("処理中…") : localize("取引台帳Excelを保存")}</button><button className="secondary-btn" disabled={busy} onClick={() => void exportPdf()}>{busy ? localize("処理中…") : localize("取引台帳PDFを保存")}</button></>}</div>{exportKind === 'PORTFOLIO_SNAPSHOTS' && <small>{localize("資産スナップショットのExcel/PDFは投資画面から保存できます。")}</small>}{notice && <p role="status">{notice}</p>}</article></section>
}

export type ReportView = 'CALENDAR' | 'MONTHLY' | 'ANNUAL' | 'ACTIONS' | 'INTELLIGENCE' | 'FIXED_COST' | 'EXPORT'
function ReportTabs({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const reviewActive = view === 'MONTHLY' || view === 'ANNUAL'
  const analysisActive = view === 'ACTIONS' || view === 'INTELLIGENCE' || view === 'FIXED_COST'
  const items = [
    { id: 'report-tab-calendar', label: localize("カレンダー"), target: 'CALENDAR' as const, active: view === 'CALENDAR', icon: CalendarDays },
    { id: 'report-tab-review', label: localize("月次・年次レビュー"), target: 'MONTHLY' as const, active: reviewActive, icon: FileText },
    { id: 'report-tab-analysis', label: localize("分析"), target: 'ACTIONS' as const, active: analysisActive, icon: TrendingUp },
  ]
  const activeIndex = Math.max(0, items.findIndex((item) => item.active))
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : event.key === 'ArrowRight' ? (index + 1) % items.length : event.key === 'ArrowLeft' ? (index - 1 + items.length) % items.length : -1
    if (nextIndex < 0) return
    event.preventDefault()
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    buttons?.[nextIndex]?.focus()
    onChange(items[nextIndex].target)
  }
  return <div className="report-tabs report-tabs-primary" role="tablist" aria-label={localize("レポート表示")}>{items.map((item, index) => <button key={item.id} id={item.id} role="tab" aria-controls="report-tabpanel" aria-selected={item.active} tabIndex={index === activeIndex ? 0 : -1} className={item.active ? 'active' : ''} onClick={() => onChange(item.target)} onKeyDown={(event) => handleKeyDown(event, index)}><item.icon size={15} /> {item.label}</button>)}</div>
}

function ReportSubTabs({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const items = view === 'MONTHLY' || view === 'ANNUAL'
    ? [['MONTHLY', localize("月次レポート")], ['ANNUAL', localize("年次レビュー")]] as const
    : view === 'ACTIONS' || view === 'INTELLIGENCE' || view === 'FIXED_COST'
      ? [['ACTIONS', localize("対応が必要な項目")], ['INTELLIGENCE', localize("定期・異常レビュー")], ['FIXED_COST', localize("固定費レビュー")]] as const
      : []
  if (items.length === 0) return null
  return <div className="report-subtabs" role="tablist" aria-label={localize("レポート詳細")}>{items.map(([itemView, label]) => <button key={itemView} id={`report-subtab-${itemView.toLowerCase()}`} role="tab" aria-selected={view === itemView} className={view === itemView ? 'active' : ''} onClick={() => onChange(itemView)}>{localize(label)}</button>)}</div>
}

function MonthlyReviewMemo({ householdId, month }: { householdId: string | null; month: string }) {
  const storageKey = `kakeflow:monthly-review-memo:${householdId ?? 'preview'}:${month}`
  const [memo, setMemo] = useState('')
  const [savedMemo, setSavedMemo] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let active = true
    setNotice('')
    if (platformClient.runtime === 'tauri' && householdId) {
      void platformClient.getMonthlyReviewMemo(householdId, month)
        .then((record) => { if (active) { const stored = record?.memo ?? ''; setMemo(stored); setSavedMemo(stored) } })
        .catch(() => { if (active) { setMemo(''); setSavedMemo(''); setNotice(localize("締めメモを読み込めませんでした。")) } })
    } else {
      const stored = globalThis.localStorage.getItem(storageKey) ?? ''
      setMemo(stored); setSavedMemo(stored)
    }
    return () => { active = false }
  }, [householdId, month, storageKey])
  const save = async () => {
    const normalized = memo.trim()
    setSaving(true); setNotice('')
    try {
      if (platformClient.runtime === 'tauri' && householdId) {
        await platformClient.upsertMonthlyReviewMemo({ householdId, month, memo: normalized })
      } else if (normalized) globalThis.localStorage.setItem(storageKey, normalized)
      else globalThis.localStorage.removeItem(storageKey)
      setMemo(normalized); setSavedMemo(normalized); setNotice(normalized ? localize("この月の締めメモを保存しました。") : localize("締めメモを削除しました。"))
      showToast(normalized ? localize("月次メモを保存しました。") : localize("月次メモを削除しました。"))
    } catch {
      setNotice(localize("締めメモを保存できませんでした。もう一度お試しください。"))
    } finally { setSaving(false) }
  }
  return <section className="panel monthly-review-memo"><div className="panel-head"><div><h2>{localize("締めの要約")}</h2><p>{month}{localize("・暗号化台帳に保存")}</p></div><FileCheck2 size={18} /></div><textarea aria-label={localize("月次レビューの締めメモ")} rows={3} maxLength={1200} value={memo} onChange={(event) => setMemo(event.target.value)} placeholder={localize("例: 貯蓄率は目標内。交際費が予算を超えたため、来月は週単位で確認する。")} /><footer><small>{memo.length} / 1200</small>{notice && <span role="status">{notice}</span>}<button className="primary-btn" disabled={saving || memo.trim() === savedMemo} onClick={() => void save()}>{saving ? localize("保存中…") : localize("メモを保存")}</button></footer></section>
}

export function ReportsPage({ householdId, accountGroupId, attributionScope, accountGroups, onGroupsChanged, accounts, month, revision, initialView, openPage }: { householdId: string | null; accountGroupId: string | null; attributionScope: AttributionScopeDto; accountGroups: readonly AccountGroupDto[]; onGroupsChanged: (groups: readonly AccountGroupDto[]) => void; accounts: readonly AccountDto[]; month: string; revision: number; initialView: ReportView; openPage: (page: PageId) => void }) {
  const loadAccountBalances = useCallback(() => householdId ? platformClient.queryAccountLedgerBalances(householdId, currentTokyoDate()) : Promise.resolve([]), [householdId])
  const loadDuplicateCharges = useCallback(() => householdId ? platformClient.queryDuplicateCharges(householdId, month, 1000, 3, 8) : Promise.resolve([]), [householdId, month])
  const [view, setView] = useState<ReportView>(initialView)
  const [recurringPreferenceRevision, setRecurringPreferenceRevision] = useState(0)
  const [calendar, setCalendar] = useState<FinancialCalendarDto | null>(null)
  const [monthlyReport, setMonthlyReport] = useState<MonthlyFinancialReportDto | null>(null)
  const [monthlyCsvSaving, setMonthlyCsvSaving] = useState(false)
  const [monthlyXlsxSaving, setMonthlyXlsxSaving] = useState(false)
  const [monthlyPdfSaving, setMonthlyPdfSaving] = useState(false)
  const [monthlyExportNotice, setMonthlyExportNotice] = useState('')
  const [annualReport, setAnnualReport] = useState<YearlyFinancialReportDto | null>(null)
  const [annualNotice, setAnnualNotice] = useState('')
  const [annualCsvSaving, setAnnualCsvSaving] = useState(false)
  const [annualXlsxSaving, setAnnualXlsxSaving] = useState(false)
  const [annualPdfSaving, setAnnualPdfSaving] = useState(false)
  const [actionCenter, setActionCenter] = useState<ActionCenterDto | null>(null)
  const [basis, setBasis] = useState<'ACCRUAL' | 'CASH'>('ACCRUAL')
  const [comparison, setComparison] = useState<'PRIOR_MONTH' | 'PRIOR_YEAR'>('PRIOR_MONTH')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    let active = true
    const request = { householdId, accountGroupId, attributionScope, month, asOf: periodFromMonth(month).toDate }
    void Promise.all([financialCalendarPlatform.getCalendar(request), financialCalendarPlatform.getMonthlyReport(request), actionCenterPlatform.query({ householdId, accountGroupId, attributionScope, asOf: request.asOf })])
      .then(([nextCalendar, nextReport, nextActionCenter]) => { if (active) { setCalendar(nextCalendar); setMonthlyReport(nextReport); setActionCenter(nextActionCenter); setNotice(''); setMonthlyExportNotice('') } })
      .catch(() => { if (active) { setCalendar(null); setMonthlyReport(null); setActionCenter(null); setNotice(localize("家計レビューを読み込めませんでした。")) } })
    return () => { active = false }
  }, [accountGroupId, attributionScope, householdId, month, recurringPreferenceRevision, revision])
  const saveMonthlyCsv = async () => {
    if (!householdId) return
    setMonthlyCsvSaving(true); setMonthlyExportNotice('')
    try {
      const saved = await financialCalendarPlatform.saveMonthlyReviewCsv({ householdId, accountGroupId, attributionScope, month, asOf: periodFromMonth(month).toDate })
      setMonthlyExportNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行）を保存しました。`) : localize("月次CSVエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("月次CSVを保存しました。"))
    } catch { setMonthlyExportNotice(localize("月次CSVを書き出せませんでした。対象月とスコープを確認してください。")) }
    finally { setMonthlyCsvSaving(false) }
  }
  const saveMonthlyXlsx = async () => {
    if (!householdId) return
    setMonthlyXlsxSaving(true); setMonthlyExportNotice('')
    try {
      const saved = await financialCalendarPlatform.saveMonthlyReviewXlsx({ householdId, accountGroupId, attributionScope, month, asOf: periodFromMonth(month).toDate })
      setMonthlyExportNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行）を保存しました。`) : localize("月次Excelエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("月次Excelを保存しました。"))
    } catch { setMonthlyExportNotice(localize("月次Excelを書き出せませんでした。対象月とスコープを確認してください。")) }
    finally { setMonthlyXlsxSaving(false) }
  }
  const saveMonthlyPdf = async () => {
    if (!householdId) return
    setMonthlyPdfSaving(true); setMonthlyExportNotice('')
    try {
      const saved = await financialCalendarPlatform.saveMonthlyReviewPdf({ householdId, accountGroupId, attributionScope, month, asOf: periodFromMonth(month).toDate })
      setMonthlyExportNotice(saved ? localize(`${saved.fileName}（${saved.pageCount}ページ）を保存しました。`) : localize("月次PDFエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("月次PDFを保存しました。"))
    } catch { setMonthlyExportNotice(localize("月次PDFを書き出せませんでした。対象月とスコープを確認してください。")) }
    finally { setMonthlyPdfSaving(false) }
  }
  useEffect(() => {
    if (view !== 'ANNUAL' || !householdId || platformClient.runtime !== 'tauri') return
    let active = true
    setAnnualReport(null); setAnnualNotice('')
    const request = { householdId, accountGroupId, attributionScope, year: month.slice(0, 4), asOf: currentTokyoDate() }
    void financialCalendarPlatform.getYearlyReport(request)
      .then((result) => { if (active) setAnnualReport(result) })
      .catch(() => { if (active) setAnnualNotice(localize("年次レビューを読み込めませんでした。対象年と確定取引を確認してください。")) })
    return () => { active = false }
  }, [accountGroupId, attributionScope, householdId, month, revision, view])
  const loadTaxYear = async (year: string): Promise<readonly TaxTransaction[]> => {
    if (!householdId) return []
    const collected: TaxTransaction[] = []
    for (let page = 1; page <= 200; page += 1) {
      const result = await platformClient.queryTransactions({ householdId, accountGroupId, attributionScope, accountingBasis: 'CASH', calculationTargetFilter: 'INCLUDED', fromDate: `${year}-01-01`, toDate: `${year}-12-31`, page, pageSize: 100 })
      for (const row of result.items) collected.push({ id: row.id, occurredOn: row.occurredOn, transactionType: row.transactionType, payee: row.payee, description: row.description, amountJpy: row.amountJpy, status: row.status, calculationTarget: row.calculationTarget, categoryName: row.categoryName })
      if (page >= result.totalPages) break
    }
    return collected
  }
  const saveAnnualCsv = async () => {
    if (!householdId) return
    setAnnualCsvSaving(true); setAnnualNotice('')
    try {
      const saved = await financialCalendarPlatform.saveAnnualReviewCsv({ householdId, accountGroupId, attributionScope, year: month.slice(0, 4), asOf: currentTokyoDate() })
      setAnnualNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行）を保存しました。`) : localize("エクスポートをキャンセルしました。"))
      if (saved) showToast(localize("年次CSVを保存しました。"))
    } catch { setAnnualNotice(localize("年次CSVを書き出せませんでした。対象年とスコープを確認してください。")) }
    finally { setAnnualCsvSaving(false) }
  }
  const saveAnnualXlsx = async () => {
    if (!householdId) return
    setAnnualXlsxSaving(true); setAnnualNotice('')
    try {
      const saved = await financialCalendarPlatform.saveAnnualReviewXlsx({ householdId, accountGroupId, attributionScope, year: month.slice(0, 4), asOf: currentTokyoDate() })
      setAnnualNotice(saved ? localize(`${saved.fileName}（${saved.rowCount}行）を保存しました。`) : localize("Excelエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("年次Excelを保存しました。"))
    } catch { setAnnualNotice(localize("年次Excelを書き出せませんでした。対象年とスコープを確認してください。")) }
    finally { setAnnualXlsxSaving(false) }
  }
  const saveAnnualPdf = async () => {
    if (!householdId) return
    setAnnualPdfSaving(true); setAnnualNotice('')
    try {
      const saved = await financialCalendarPlatform.saveAnnualReviewPdf({ householdId, accountGroupId, attributionScope, year: month.slice(0, 4), asOf: currentTokyoDate() })
      setAnnualNotice(saved ? localize(`${saved.fileName}（${saved.pageCount}ページ）を保存しました。`) : localize("PDFエクスポートをキャンセルしました。"))
      if (saved) showToast(localize("年次PDFを保存しました。"))
    } catch { setAnnualNotice(localize("年次PDFを書き出せませんでした。対象年とスコープを確認してください。")) }
    finally { setAnnualPdfSaving(false) }
  }
  const reportBodyContent = view === 'CALENDAR'
    ? calendar ? <><FinancialCalendarView data={calendar} basis={basis} onBasisChange={setBasis} onSelectDate={() => openPage('transactions')} onSelectEvent={() => openPage('transactions')} onOpenImports={() => openPage('import')} />{platformClient.runtime === 'tauri' && householdId && actionCenter && <SafeToSpendPanel calendar={calendar} openingCashJpy={actionCenter.cashJpy} householdId={householdId} listReminders={platformClient.listPaymentReminders} />}{platformClient.runtime === 'tauri' && householdId && <MonthlyActionsPanel calendar={calendar} householdId={householdId} listReminders={platformClient.listPaymentReminders} onOpen={(target) => openPage(target === 'import' ? 'import' : 'budgets')} />}<MonthCloseChecklistPanel calendar={calendar} onOpen={(target) => openPage(target)} />{platformClient.runtime === 'tauri' && householdId && <BillRemindersPanel householdId={householdId} today={currentTokyoDate()} list={platformClient.listPaymentReminders} create={platformClient.createPaymentReminder} setDone={platformClient.setPaymentReminderDone} remove={platformClient.deletePaymentReminder} />}{platformClient.runtime === 'tauri' && householdId && <DecisionJournalPanel householdId={householdId} today={currentTokyoDate()} list={platformClient.listDecisions} create={platformClient.createDecision} recordOutcome={platformClient.recordDecisionOutcome} remove={platformClient.deleteDecision} />}{platformClient.runtime === 'tauri' && householdId && <WarrantyPanel householdId={householdId} today={currentTokyoDate()} list={platformClient.listWarranties} create={platformClient.createWarranty} remove={platformClient.deleteWarranty} />}</> : <section className="panel report-loading"><CalendarDays size={28} /><p>{notice || localize("日次カレンダーを読み込んでいます…")}</p></section>
    : view === 'MONTHLY'
      ? monthlyReport ? <><MonthlyReportView data={monthlyReport} comparison={comparison} savingCsv={monthlyCsvSaving} savingXlsx={monthlyXlsxSaving} savingPdf={monthlyPdfSaving} onComparisonChange={setComparison} onSelectDriver={() => openPage('transactions')} onOpenBudget={() => openPage('budgets')} onOpenGoals={() => openPage('budgets')} onOpenImports={() => openPage('import')} onOpenReconciliation={() => openPage('cards')} onSaveCsv={() => void saveMonthlyCsv()} onSaveXlsx={() => void saveMonthlyXlsx()} onSavePdf={() => void saveMonthlyPdf()} /><MonthlyReviewMemo householdId={householdId} month={month} />{platformClient.runtime === 'tauri' && householdId && <DataConfidencePanel month={month} load={() => platformClient.queryDataConfidence(householdId, month)} loadMissing={() => platformClient.queryMissingReceipts(householdId, month, 3000, 8)} onOpenTransactions={() => openPage('transactions')} />}{platformClient.runtime === 'tauri' && householdId && <BalanceCheckPanel asOf={currentTokyoDate()} load={loadAccountBalances} />}{platformClient.runtime === 'tauri' && householdId && <DuplicateChargesPanel month={month} load={loadDuplicateCharges} onOpenTransactions={() => openPage('transactions')} />}{platformClient.runtime === 'tauri' && householdId && <TimeMachinePanel month={month} load={() => platformClient.queryCategoryHistory(householdId, month, 12)} />}{monthlyExportNotice && <p role="status">{monthlyExportNotice}</p>}</> : <section className="panel report-loading"><FileText size={28} /><p>{notice || localize("月次比較レポートを読み込んでいます…")}</p></section>
      : view === 'ANNUAL' ? annualReport ? <><AnnualReviewView data={annualReport} savingCsv={annualCsvSaving} savingXlsx={annualXlsxSaving} savingPdf={annualPdfSaving} onSelectDriver={() => openPage('transactions')} onOpenBudget={() => openPage('budgets')} onOpenImports={() => openPage('import')} onOpenReconciliation={() => openPage('cards')} onSaveCsv={() => void saveAnnualCsv()} onSaveXlsx={() => void saveAnnualXlsx()} onSavePdf={() => void saveAnnualPdf()} />{annualNotice && <p role="status">{annualNotice}</p>}<AnnualMilestonesPanel today={currentTokyoDate()} /><TaxSupportPanel year={month.slice(0, 4)} loadYear={loadTaxYear} /><FurusatoPanel /><MedicalCapPanel /></> : <section className="panel report-loading"><FileText size={28} /><p>{annualNotice || localize("前年同期間と年次推移を比較しています…")}</p></section>
      : view === 'ACTIONS' ? actionCenter ? <ActionCenter actions={actionCenter.actions} onAction={(action: ActionItemDto) => openPage(pageForAction(action))} /> : <section className="panel report-loading"><TrendingUp size={28} /><p>{notice || localize("対応項目を確認中")}</p></section>
        : view === 'INTELLIGENCE' ? <FinancialIntelligencePanel householdId={householdId} accountGroupId={accountGroupId} attributionScope={attributionScope} month={month} revision={revision} preferenceRevision={recurringPreferenceRevision} openTransactions={() => openPage('transactions')} onDecisionChanged={() => setRecurringPreferenceRevision((value) => value + 1)} />
          : view === 'FIXED_COST' ? <FixedCostReviewPanel householdId={householdId} accountGroupId={accountGroupId} attributionScope={attributionScope} month={month} revision={revision} preferenceRevision={recurringPreferenceRevision} openTransactions={() => openPage('transactions')} />
            : <AccountGroupsExportPanel householdId={householdId} accounts={accounts} month={month} groups={accountGroups} selectedAccountGroupId={accountGroupId} attributionScope={attributionScope} onGroupsChanged={onGroupsChanged} />
  const reportGroupId = view === 'CALENDAR' ? 'report-tab-calendar' : view === 'MONTHLY' || view === 'ANNUAL' ? 'report-tab-review' : view === 'EXPORT' ? 'report-tab-export' : 'report-tab-analysis'
  const reportBody = <section id="report-tabpanel" role="tabpanel" aria-labelledby={reportGroupId} tabIndex={0}>{reportBodyContent}</section>
  return <><PageHeader eyebrow={localize("家計レビュー")} title={localize("カレンダー・レポート")} description={localize("計算対象の確定台帳（集計対象外を除く）を日次、月次、年次、定期支出・異常支出の視点で確認します。")}><ReportTabs view={view} onChange={setView} /></PageHeader><ReportSubTabs view={view} onChange={setView} />{reportBody}<MonthlyContextNotes householdId={householdId} month={month} /></>
}
