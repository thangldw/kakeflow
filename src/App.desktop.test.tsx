import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const desktop = vi.hoisted(() => ({
  listHouseholds: vi.fn(),
  listHouseholdMembers: vi.fn(),
  createHouseholdMember: vi.fn(),
  updateHouseholdMember: vi.fn(),
  archiveHouseholdMember: vi.fn(),
  listAccounts: vi.fn(),
  queryDashboard: vi.fn(),
  importSummary: vi.fn(),
  listPendingReviews: vi.fn(),
  listRecentImports: vi.fn(async () => []),
  listMobileCaptureInbox: vi.fn(),
  getMonthlyReviewMemo: vi.fn(),
  upsertMonthlyReviewMemo: vi.fn(),
  getMobileCaptureBackgroundStatus: vi.fn(),
  enableMobileCaptureBackground: vi.fn(),
  disableMobileCaptureBackground: vi.fn(),
  runMobileCaptureBackgroundNow: vi.fn(),
  getDashboardPreferences: vi.fn(),
  upsertDashboardPreferences: vi.fn(),
  queryTransactions: vi.fn(),
  createManualTransaction: vi.fn(),
  getTransactionDetail: vi.fn(),
  updateTransaction: vi.fn(),
  bulkUpdateTransactionMetadata: vi.fn(),
  listTransactionSourceRecords: vi.fn(),
  updateSourceDocumentAudience: vi.fn(),
  listWatchedFolders: vi.fn(),
  selectWatchedFolder: vi.fn(),
  selectIcloudFolder: vi.fn(),
  removeWatchedFolder: vi.fn(),
  scanWatchedFolder: vi.fn(),
  readWatchedFile: vi.fn(),
  listWatchedFileInbox: vi.fn(),
  countWatchedFileInbox: vi.fn(),
  ignoreWatchedFileInboxItem: vi.fn(),
  retryWatchedFileInboxItem: vi.fn(),
  claimWatchedFileInboxItems: vi.fn(),
  markWatchedFileInboxReady: vi.fn(),
  markWatchedFileInboxNeedsMapping: vi.fn(),
  markWatchedFileInboxFailed: vi.fn(),
  markWatchedFileInboxStaged: vi.fn(),
  listCardSettlements: vi.fn(),
  confirmCardMatch: vi.fn(),
  confirmCardPaymentLink: vi.fn(),
  unlinkCardPaymentLink: vi.fn(),
  updateCardStatementDueDate: vi.fn(),
  listCardSettlementBankMappings: vi.fn(),
  upsertCardSettlementBankMapping: vi.fn(),
  deleteCardSettlementBankMapping: vi.fn(),
  queryCardSettlementBalanceCoverage: vi.fn(),
  stageBackupRestore: vi.fn(),
  restartForRestore: vi.fn(),
  listBudgets: vi.fn(),
  listTransferPairDecisions: vi.fn(),
  decideTransferPair: vi.fn(),
  upsertBudget: vi.fn(),
  copyBudgets: vi.fn(),
  listSavingsGoals: vi.fn(),
  createSavingsGoal: vi.fn(),
  updateSavingsGoal: vi.fn(),
  deleteSavingsGoal: vi.fn(),
  startImport: vi.fn(),
  previewImport: vi.fn(),
  commitImport: vi.fn(),
  rollbackImport: vi.fn(),
  createAccount: vi.fn(),
  renameAccount: vi.fn(),
  archiveAccount: vi.fn(),
  updateAccountOwnership: vi.fn(),
  listClassificationRules: vi.fn(),
  createClassificationRule: vi.fn(),
  updateClassificationRule: vi.fn(),
  deleteClassificationRule: vi.fn(),
  previewClassificationRules: vi.fn(),
  applyClassificationRule: vi.fn(),
  ocrDocument: vi.fn(),
  paddleOcrRenderedPdfPages: vi.fn(),
  suggestReceiptMatches: vi.fn(),
  confirmReceiptMatch: vi.fn(),
  getDesktopRelayStatus: vi.fn(),
  saveDesktopRelayConnection: vi.fn(),
  disconnectDesktopRelay: vi.fn(),
  prepareDesktopRelaySend: vi.fn(),
  acceptDesktopRelaySend: vi.fn(),
  registerDesktopRelayInbound: vi.fn(),
  stageDesktopRelayInbound: vi.fn(),
  getGoogleDriveAvailability: vi.fn(),
  listGoogleDriveConnections: vi.fn(),
  connectGoogleDrive: vi.fn(),
  bindGoogleDriveFolder: vi.fn(),
  disconnectGoogleDrive: vi.fn(),
  getGoogleDriveSchedule: vi.fn(),
  updateGoogleDriveSchedule: vi.fn(),
  syncGoogleDriveNow: vi.fn(),
  listGoogleDriveInbox: vi.fn(),
  readGoogleDriveInboxFile: vi.fn(),
  retryGoogleDriveInboxItem: vi.fn(),
  ignoreGoogleDriveInboxItem: vi.fn(),
  reopenGoogleDriveInboxItem: vi.fn(),
  disconnectGmail: vi.fn(),
  listGmailInbox: vi.fn(),
  readGmailInboxFile: vi.fn(),
  retryGmailInboxItem: vi.fn(),
  ignoreGmailInboxItem: vi.fn(),
  reopenGmailInboxItem: vi.fn(),
  listConnectorSummaries: vi.fn(),
  listConnectorBindings: vi.fn(),
  upsertConnectorBinding: vi.fn(),
  deleteConnectorBinding: vi.fn(),
  startConnectorRefresh: vi.fn(),
  startConnectorRefreshAll: vi.fn(),
  getActiveConnectorRefreshBatch: vi.fn(),
  getConnectorRefreshBatch: vi.fn(),
}))

const dialog = vi.hoisted(() => ({ open: vi.fn(), save: vi.fn() }))
const nativeInvoke = vi.hoisted(() => vi.fn())
const accountGroupState = vi.hoisted(() => ({ groups: [] as Array<{ id: string; householdId: string; name: string; groupKind: string; sortOrder: number; accountIds: string[]; createdAt: string; updatedAt: string }> }))

vi.mock('@tauri-apps/plugin-dialog', () => dialog)
vi.mock('@tauri-apps/api/core', () => ({ invoke: nativeInvoke }))
vi.mock('./features/import/paddleOcr', () => ({ paddleOcrDocument: desktop.ocrDocument, paddleOcrRenderedPdfPages: desktop.paddleOcrRenderedPdfPages }))

vi.mock('./platform', async () => {
  const actual = await vi.importActual<typeof import('./platform')>('./platform')
  return {
    ...actual,
    platformClient: {
      runtime: 'tauri' as const,
      bootstrap: vi.fn().mockResolvedValue({ application: 'KakeFlow', database: { healthy: true, schemaVersion: 5 } }),
      listHouseholds: desktop.listHouseholds,
      createHousehold: vi.fn(),
      listHouseholdMembers: desktop.listHouseholdMembers,
      createHouseholdMember: desktop.createHouseholdMember,
      updateHouseholdMember: desktop.updateHouseholdMember,
      archiveHouseholdMember: desktop.archiveHouseholdMember,
      listAccounts: desktop.listAccounts,
      createAccount: desktop.createAccount,
      renameAccount: desktop.renameAccount,
      archiveAccount: desktop.archiveAccount,
      updateAccountOwnership: desktop.updateAccountOwnership,
      queryDashboard: desktop.queryDashboard,
      getDashboardPreferences: desktop.getDashboardPreferences,
      upsertDashboardPreferences: desktop.upsertDashboardPreferences,
      listBudgets: desktop.listBudgets,
      listTransferPairDecisions: desktop.listTransferPairDecisions,
      decideTransferPair: desktop.decideTransferPair,
      upsertBudget: desktop.upsertBudget,
      copyBudgets: desktop.copyBudgets,
      listSavingsGoals: desktop.listSavingsGoals,
      createSavingsGoal: desktop.createSavingsGoal,
      updateSavingsGoal: desktop.updateSavingsGoal,
      deleteSavingsGoal: desktop.deleteSavingsGoal,
      queryTransactions: desktop.queryTransactions,
      createManualTransaction: desktop.createManualTransaction,
      getTransactionDetail: desktop.getTransactionDetail,
      updateTransaction: desktop.updateTransaction,
      bulkUpdateTransactionMetadata: desktop.bulkUpdateTransactionMetadata,
      listTransactionSourceRecords: desktop.listTransactionSourceRecords,
      updateSourceDocumentAudience: desktop.updateSourceDocumentAudience,
      listWatchedFolders: desktop.listWatchedFolders,
      selectWatchedFolder: desktop.selectWatchedFolder,
      selectIcloudFolder: desktop.selectIcloudFolder,
      removeWatchedFolder: desktop.removeWatchedFolder,
      scanWatchedFolder: desktop.scanWatchedFolder,
      readWatchedFile: desktop.readWatchedFile,
      listWatchedFileInbox: desktop.listWatchedFileInbox,
      countWatchedFileInbox: desktop.countWatchedFileInbox,
      ignoreWatchedFileInboxItem: desktop.ignoreWatchedFileInboxItem,
      retryWatchedFileInboxItem: desktop.retryWatchedFileInboxItem,
      claimWatchedFileInboxItems: desktop.claimWatchedFileInboxItems,
      markWatchedFileInboxReady: desktop.markWatchedFileInboxReady,
      markWatchedFileInboxNeedsMapping: desktop.markWatchedFileInboxNeedsMapping,
      markWatchedFileInboxFailed: desktop.markWatchedFileInboxFailed,
      markWatchedFileInboxStaged: desktop.markWatchedFileInboxStaged,
      importSummary: desktop.importSummary,
      listPendingReviews: desktop.listPendingReviews,
      listRecentImports: desktop.listRecentImports,
      listMobileCaptureInbox: desktop.listMobileCaptureInbox,
      getMonthlyReviewMemo: desktop.getMonthlyReviewMemo,
      upsertMonthlyReviewMemo: desktop.upsertMonthlyReviewMemo,
      getMobileCaptureBackgroundStatus: desktop.getMobileCaptureBackgroundStatus,
      enableMobileCaptureBackground: desktop.enableMobileCaptureBackground,
      disableMobileCaptureBackground: desktop.disableMobileCaptureBackground,
      runMobileCaptureBackgroundNow: desktop.runMobileCaptureBackgroundNow,
      startImport: desktop.startImport,
      previewImport: desktop.previewImport,
      commitImport: desktop.commitImport,
      rollbackImport: desktop.rollbackImport,
      listCardSettlements: desktop.listCardSettlements,
      confirmCardMatch: desktop.confirmCardMatch,
      confirmCardPaymentLink: desktop.confirmCardPaymentLink,
      unlinkCardPaymentLink: desktop.unlinkCardPaymentLink,
      updateCardStatementDueDate: desktop.updateCardStatementDueDate,
      listCardSettlementBankMappings: desktop.listCardSettlementBankMappings,
      upsertCardSettlementBankMapping: desktop.upsertCardSettlementBankMapping,
      deleteCardSettlementBankMapping: desktop.deleteCardSettlementBankMapping,
      queryCardSettlementBalanceCoverage: desktop.queryCardSettlementBalanceCoverage,
      createBackup: vi.fn(),
      stageBackupRestore: desktop.stageBackupRestore,
      listPaymentReminders: vi.fn(async () => []),
      listDecisions: vi.fn(async () => []),
      listWarranties: vi.fn(async () => []),
      queryCategoryHistory: vi.fn(async () => ({ months: [], categories: [] })),
      queryMissingReceipts: vi.fn(async () => []),
      checkBackupFiles: vi.fn(async () => []),
      queryDuplicateCharges: vi.fn(async () => []),
      queryAccountLedgerBalances: vi.fn(async () => []),
      queryDataConfidence: vi.fn(async () => ({ month: '2026-11', totalTransactions: 0, totalAmountJpy: 0, evidencedShareBps: 0, buckets: (['DOCUMENT_AND_IMPORT', 'DOCUMENT', 'IMPORT', 'MANUAL'] as const).map((level) => ({ level, transactions: 0, amountJpy: 0 })) })),
      restartForRestore: desktop.restartForRestore,
      extractDocument: vi.fn(),
      ocrDocument: desktop.ocrDocument,
      suggestReceiptMatches: desktop.suggestReceiptMatches,
      confirmReceiptMatch: desktop.confirmReceiptMatch,
      getDesktopRelayStatus: desktop.getDesktopRelayStatus,
      saveDesktopRelayConnection: desktop.saveDesktopRelayConnection,
      disconnectDesktopRelay: desktop.disconnectDesktopRelay,
      prepareDesktopRelaySend: desktop.prepareDesktopRelaySend,
      acceptDesktopRelaySend: desktop.acceptDesktopRelaySend,
      registerDesktopRelayInbound: desktop.registerDesktopRelayInbound,
      stageDesktopRelayInbound: desktop.stageDesktopRelayInbound,
      getGoogleDriveAvailability: desktop.getGoogleDriveAvailability,
      listGoogleDriveConnections: desktop.listGoogleDriveConnections,
      connectGoogleDrive: desktop.connectGoogleDrive,
      bindGoogleDriveFolder: desktop.bindGoogleDriveFolder,
      disconnectGoogleDrive: desktop.disconnectGoogleDrive,
      getGoogleDriveSchedule: desktop.getGoogleDriveSchedule,
      updateGoogleDriveSchedule: desktop.updateGoogleDriveSchedule,
      syncGoogleDriveNow: desktop.syncGoogleDriveNow,
      listGoogleDriveInbox: desktop.listGoogleDriveInbox,
      readGoogleDriveInboxFile: desktop.readGoogleDriveInboxFile,
      retryGoogleDriveInboxItem: desktop.retryGoogleDriveInboxItem,
      ignoreGoogleDriveInboxItem: desktop.ignoreGoogleDriveInboxItem,
      reopenGoogleDriveInboxItem: desktop.reopenGoogleDriveInboxItem,
      disconnectGmail: desktop.disconnectGmail,
      listGmailInbox: desktop.listGmailInbox,
      readGmailInboxFile: desktop.readGmailInboxFile,
      retryGmailInboxItem: desktop.retryGmailInboxItem,
      ignoreGmailInboxItem: desktop.ignoreGmailInboxItem,
      reopenGmailInboxItem: desktop.reopenGmailInboxItem,
      listConnectorSummaries: desktop.listConnectorSummaries,
      listConnectorBindings: desktop.listConnectorBindings,
      upsertConnectorBinding: desktop.upsertConnectorBinding,
      deleteConnectorBinding: desktop.deleteConnectorBinding,
      startConnectorRefresh: desktop.startConnectorRefresh,
      startConnectorRefreshAll: desktop.startConnectorRefreshAll,
      getActiveConnectorRefreshBatch: desktop.getActiveConnectorRefreshBatch,
      getConnectorRefreshBatch: desktop.getConnectorRefreshBatch,
      listClassificationRules: desktop.listClassificationRules,
      createClassificationRule: desktop.createClassificationRule,
      updateClassificationRule: desktop.updateClassificationRule,
      deleteClassificationRule: desktop.deleteClassificationRule,
      previewClassificationRules: desktop.previewClassificationRules,
      applyClassificationRule: desktop.applyClassificationRule,
    },
  }
})

import App, { ImportPage } from './App'
import { I18nProvider, translateText, type AppLocale } from './i18n'
import { findBudgetMonth } from './features/simple/homeLoader'
import { formatMonthLabel } from './monthLabel'
import { PlatformIpcError } from './platform'
import { previewImportFiles } from './features/import/importService'
import type { StartImportRequest } from './features/import/importMapper'
import type { CopyMonthlyBudgetsInputDto, ImportPreviewDto, MonthlyCategoryBudgetDto, PostingDecisionDto, UpsertMonthlyCategoryBudgetInputDto } from './platform/types'

const dashboardLayouts = (overrides: Record<string, { widgetOrder: readonly string[]; hiddenWidgets: readonly string[] }> = {}) => ({
  FINANCIAL_OVERVIEW: { widgetOrder: ['TREND', 'SPENDING', 'RECENT', 'CARDS'], hiddenWidgets: [] },
  HOUSEHOLD_LEDGER: { widgetOrder: ['SPENDING', 'RECENT', 'TREND', 'CARDS'], hiddenWidgets: [] },
  ASSETS_LIABILITIES: { widgetOrder: ['TREND', 'SPENDING', 'CARDS', 'RECENT'], hiddenWidgets: [] },
  CARD_RECONCILIATION: { widgetOrder: ['CARDS', 'RECENT', 'TREND', 'SPENDING'], hiddenWidgets: [] },
  CASH_FLOW: { widgetOrder: ['TREND', 'RECENT', 'CARDS', 'SPENDING'], hiddenWidgets: [] },
  ...overrides,
})

const classificationAccounts = [
  { id: 'family-bank', name: '銀行', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'MEMBER', ownerMemberId: 'taro', ownerMemberName: '太郎', visibility: 'PERSONAL' },
  { id: 'family-wallet', name: 'PayPay', accountKind: 'ASSET', accountSubtype: 'WALLET', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
  { id: 'family-other-expense', name: 'その他', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
  { id: 'family-food-expense', name: '食費', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
  { id: 'family-income', name: '収入', accountKind: 'INCOME', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
  { id: 'family-card', name: 'カード', accountKind: 'LIABILITY', accountSubtype: 'CREDIT_CARD', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
]

const storeClassificationRule = {
  id: 'rule-store-food', householdId: 'family', name: 'STOREを食費へ', priority: 10, isEnabled: true,
  merchantContains: 'store', descriptionContains: null, categoryAccountId: 'family-food-expense', categoryName: '食費',
  labels: ['RECURRING'], tags: ['groceries'], createdAt: '2026-07-14T00:00:00Z', updatedAt: '2026-07-15T01:02:03Z',
}

const pendingBankReview = {
  householdId: 'family',
  runs: [{ runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', adapterId: 'japanese-bank-ledger-v1', adapterVersion: '1', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 }],
}

const connectorSummary = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  connectorKind: 'GOOGLE_DRIVE',
  connectionKey: 'drive-primary',
  displayLabel: 'Household statements',
  availability: 'AVAILABLE',
  lifecycle: 'CONNECTED',
  health: 'FRESH',
  capabilities: ['CONFIGURE', 'REFRESH_NOW', 'SCHEDULE'],
  lastAttemptAt: '2026-08-25T00:00:00Z',
  lastSuccessAt: '2026-08-25T00:00:00Z',
  freshnessDeadlineAt: '2026-08-26T00:00:00Z',
  nextDueAt: '2026-08-25T00:30:00Z',
  pendingReviewCount: 2,
  consecutiveFailures: 0,
  lastErrorCode: null,
  bindingSummary: null,
  configurationDestination: 'GOOGLE_DRIVE_SETTINGS',
  ...overrides,
})

const refreshBatch = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  batchId: 'batch-1',
  householdId: 'family',
  status: 'ACTIVE',
  totalCount: 1,
  terminalCount: 0,
  succeededCount: 0,
  noChangesCount: 0,
  skippedManualCount: 0,
  failedCount: 0,
  changedCount: 0,
  createdAt: '2026-08-25T00:00:00Z',
  updatedAt: '2026-08-25T00:00:00Z',
  completedAt: null,
  items: [{ connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', status: 'RUNNING', changedCount: 0, lastErrorCode: null, updatedAt: '2026-08-25T00:00:00Z', startedAt: '2026-08-25T00:00:00Z', completedAt: null }],
  ...overrides,
})

const observableParserProfileResponse = (onFilter: () => void): readonly unknown[] => {
  const raw: Array<Record<string, unknown>> = [{
    id: 'late-profile', householdId: 'family', name: 'Late profile', delimiter: 'COMMA', encoding: 'UTF8', headerRow: 1,
    dateColumn: 'Date', dateFormat: 'YYYY_MM_DD', descriptionColumn: 'Description', payeeColumn: null,
    amountMode: 'SIGNED', signedPositiveDirection: 'IN', signedAmountColumn: 'Amount', debitColumn: null, creditColumn: null,
    externalIdColumn: null, accountHintColumn: 'Account', isEnabled: true, priority: 50, version: 1,
    createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
  }]
  Object.defineProperty(raw, 'map', {
    value: (transform: (value: Record<string, unknown>, index: number, array: Array<Record<string, unknown>>) => unknown) => {
      const mapped = [transform(raw[0], 0, raw)]
      Object.defineProperty(mapped, 'filter', {
        value: (predicate: (value: unknown, index: number, array: unknown[]) => unknown) => {
          onFilter()
          return Array.prototype.filter.call(mapped, predicate) as unknown[]
        },
      })
      return mapped
    },
  })
  return raw
}

const recurringIntelligenceResponse = {
  asOf: '2026-07-31', historyFrom: '2025-07-31',
  recurringItems: [
    { normalizedPayee: 'netflix', displayPayee: 'Netflix', occurrenceCount: 6, cadence: 'MONTHLY', medianIntervalDays: 30, typicalAmountJpy: 1490, latestAmountJpy: 1490, lastSeenOn: '2026-07-20', nextExpectedOn: '2026-08-20', confidenceBps: 9500, priceChangeBps: null, reasons: ['monthly'], decisionStatus: 'AUTO_DETECTED' },
    { normalizedPayee: 'power', displayPayee: '電気料金', occurrenceCount: 8, cadence: 'MONTHLY', medianIntervalDays: 30, typicalAmountJpy: 8000, latestAmountJpy: 8200, lastSeenOn: '2026-07-10', nextExpectedOn: '2026-08-10', confidenceBps: 9200, priceChangeBps: 250, reasons: ['monthly'], decisionStatus: 'CONFIRMED' },
  ],
  ignoredRecurringItems: [
    { normalizedPayee: 'gym', displayPayee: '休会中ジム', occurrenceCount: 6, cadence: 'MONTHLY', medianIntervalDays: 30, typicalAmountJpy: 6000, latestAmountJpy: 6000, lastSeenOn: '2026-07-05', nextExpectedOn: '2026-08-05', confidenceBps: 9000, priceChangeBps: null, reasons: ['monthly'], decisionStatus: 'IGNORED' },
  ],
  anomalies: [],
}

const recurringPreferences = [
  { householdId: 'family', normalizedPayee: 'power', decision: 'CONFIRMED', version: 4, createdAt: '2026-07-14T00:00:00Z', updatedAt: '2026-07-15T00:00:00Z' },
  { householdId: 'family', normalizedPayee: 'gym', decision: 'IGNORED', version: 5, createdAt: '2026-07-14T00:00:00Z', updatedAt: '2026-07-15T00:00:00Z' },
]

/** Pages outside the short menu are listed under Settings. */
function openFeature(name: string, t: (source: string) => string = (source) => source) {
  fireEvent.click(screen.getByRole('button', { name: t('設定') }))
  fireEvent.click(within(screen.getByRole('region', { name: t('ほかの機能') })).getByRole('button', { name }))
}

describe('KakeFlow desktop read models', () => {
  beforeEach(() => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    localStorage.clear()
    localStorage.setItem('kakeflow.selectedMonth', '2026-07')
    // These tests read the detailed dashboard; the one-page overview has its own.
    localStorage.setItem('kakeflow.detailedHome', 'true')
    delete document.documentElement.dataset.theme
    delete document.documentElement.dataset.themePreference
    delete document.documentElement.dataset.density
    accountGroupState.groups = []
    desktop.listHouseholds.mockReset().mockResolvedValue([{ id: 'family', name: '田中家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' }])
    desktop.listHouseholdMembers.mockReset().mockResolvedValue([{ id: 'taro', householdId: 'family', displayName: '太郎', relationshipLabel: '父', status: 'ACTIVE', sortOrder: 0, createdAt: '2026-07-01T00:00:00Z', updatedAt: '2026-07-01T00:00:00Z' }])
    desktop.createHouseholdMember.mockReset().mockImplementation(async (input) => ({ ...input, status: 'ACTIVE', sortOrder: 1, createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z' }))
    desktop.updateHouseholdMember.mockReset().mockImplementation(async (input) => ({ ...input, id: input.memberId, status: 'ACTIVE', createdAt: '2026-07-01T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z' }))
    desktop.archiveHouseholdMember.mockReset().mockResolvedValue(undefined)
    desktop.listAccounts.mockReset().mockResolvedValue([
      { id: 'family-bank', name: '銀行', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'MEMBER', ownerMemberId: 'taro', ownerMemberName: '太郎', visibility: 'PERSONAL' },
      { id: 'family-wallet', name: 'PayPay', accountKind: 'ASSET', accountSubtype: 'WALLET', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-other-expense', name: 'その他', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-income', name: '収入', accountKind: 'INCOME', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-card', name: 'カード', accountKind: 'LIABILITY', accountSubtype: 'CREDIT_CARD', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
    ])
    desktop.getDashboardPreferences.mockReset().mockImplementation(async (householdId: string) => ({ householdId, template: 'FINANCIAL_OVERVIEW', theme: 'SYSTEM', density: 'COMFORTABLE', templateLayouts: dashboardLayouts(), updatedAt: '2026-07-13T00:00:00Z' }))
    desktop.upsertDashboardPreferences.mockReset().mockImplementation(async (input) => ({ ...input, updatedAt: '2026-07-13T00:01:00Z' }))
    desktop.listCardSettlements.mockReset().mockResolvedValue([])
    desktop.importSummary.mockReset().mockResolvedValue({ totalRuns: 3, discovered: 0, extracting: 0, reviewRequired: 1, posted: 2, failed: 0, rolledBack: 0, sourceDocuments: 2, sourceRecords: 42, pendingCandidates: 1, readyCandidates: 2, latestSuccessfulImportAt: '2026-07-12T14:55:16Z', latestSourceFilename: 'yucho.csv', latestSourceType: 'MANUAL_UPLOAD', distinctSourceTypes: 2 })
    desktop.listPendingReviews.mockReset().mockImplementation(async (householdId: string) => ({ householdId, runs: [] }))
    desktop.listMobileCaptureInbox.mockReset().mockResolvedValue([])
    desktop.getMonthlyReviewMemo.mockReset().mockResolvedValue(null)
    desktop.upsertMonthlyReviewMemo.mockReset().mockResolvedValue(null)
    desktop.getMobileCaptureBackgroundStatus.mockReset().mockResolvedValue({ householdId: 'family', enabled: false, intervalMinutes: 30, nextDueAt: null, running: false, leaseExpiresAt: null, lastAttemptAt: null, lastSuccessAt: null, lastResult: 'DISABLED', lastIngestedCount: 0, consecutiveFailures: 0, suspendedUntil: null, suspensionReason: null, lastErrorCode: null, updatedAt: '2026-07-15T00:00:00Z' })
    desktop.enableMobileCaptureBackground.mockReset()
    desktop.disableMobileCaptureBackground.mockReset()
    desktop.runMobileCaptureBackgroundNow.mockReset()
    desktop.confirmCardMatch.mockReset().mockResolvedValue({ statementId: 'statement-1', paymentId: 'payment-1', reconciliationStatus: 'FULLY_RECONCILED' })
    desktop.confirmCardPaymentLink.mockReset().mockResolvedValue({})
    desktop.unlinkCardPaymentLink.mockReset().mockResolvedValue({})
    desktop.updateCardStatementDueDate.mockReset().mockImplementation(async (input) => ({
      id: input.statementId, cardAccountId: 'family-card', cardName: '期日未登録カード', maskedIdentifier: null,
      periodStart: '2026-06-01', periodEnd: '2026-06-30', paymentDueOn: input.paymentDueOn,
      statementAmountJpy: 20_000, detailAmountJpy: 20_000, lineCount: 1,
      paymentId: null, bankTransactionId: null, paymentAmountJpy: null, paymentOn: null, matchScoreBps: null,
      reconciliationStatus: 'UNMATCHED', paidAmountJpy: 0, outstandingAmountJpy: 20_000, overpaidAmountJpy: 0,
      payments: [], eligiblePayments: [],
    }))
    desktop.listCardSettlementBankMappings.mockReset().mockResolvedValue([])
    desktop.upsertCardSettlementBankMapping.mockReset().mockImplementation(async (input) => ({ ...input, cardAccountName: 'カード', bankAccountName: '銀行', createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z' }))
    desktop.deleteCardSettlementBankMapping.mockReset().mockResolvedValue(undefined)
    desktop.queryCardSettlementBalanceCoverage.mockReset().mockResolvedValue({ asOf: '2026-07-13', historyFrom: '2026-07-13', horizonThrough: '2026-08-27', horizonDays: 45, banks: [], unmappedStatements: [], missingDueStatements: [] })
    desktop.stageBackupRestore.mockReset().mockResolvedValue({ formatVersion: 2, entryCount: 4, plaintextBytes: 4096 })
    desktop.restartForRestore.mockReset().mockResolvedValue(undefined)
    desktop.getDesktopRelayStatus.mockReset().mockResolvedValue({ householdId: 'family', connectionState: 'NOT_CONFIGURED', localDeviceId: 'device-local', remotePrincipalId: null, endpoint: null, outbound: { pendingEnvelopeCount: 0, totalEnvelopeCount: 0, deliveryState: 'IDLE', latestAcceptedAt: null }, inbound: [] })
    desktop.saveDesktopRelayConnection.mockReset()
    desktop.disconnectDesktopRelay.mockReset()
    desktop.prepareDesktopRelaySend.mockReset()
    desktop.acceptDesktopRelaySend.mockReset()
    desktop.registerDesktopRelayInbound.mockReset()
    desktop.stageDesktopRelayInbound.mockReset()
    desktop.getGoogleDriveAvailability.mockReset().mockResolvedValue({ available: true, authorizationMode: 'SYSTEM_BROWSER_LOOPBACK', scopeProfile: 'DRIVE_READONLY', unavailableReason: null })
    desktop.listGoogleDriveConnections.mockReset().mockResolvedValue([])
    desktop.connectGoogleDrive.mockReset()
    desktop.bindGoogleDriveFolder.mockReset()
    desktop.disconnectGoogleDrive.mockReset()
    desktop.getGoogleDriveSchedule.mockReset()
    desktop.updateGoogleDriveSchedule.mockReset()
    desktop.syncGoogleDriveNow.mockReset()
    desktop.listGoogleDriveInbox.mockReset().mockResolvedValue([])
    desktop.readGoogleDriveInboxFile.mockReset()
    desktop.retryGoogleDriveInboxItem.mockReset()
    desktop.ignoreGoogleDriveInboxItem.mockReset()
    desktop.reopenGoogleDriveInboxItem.mockReset()
    desktop.disconnectGmail.mockReset().mockResolvedValue(undefined)
    desktop.listGmailInbox.mockReset().mockResolvedValue([])
    desktop.readGmailInboxFile.mockReset()
    desktop.retryGmailInboxItem.mockReset()
    desktop.ignoreGmailInboxItem.mockReset()
    desktop.reopenGmailInboxItem.mockReset()
    desktop.listConnectorSummaries.mockReset().mockResolvedValue({ schemaVersion: 1, items: [], nextCursor: null })
    desktop.listConnectorBindings.mockReset().mockResolvedValue([])
    desktop.upsertConnectorBinding.mockReset()
    desktop.deleteConnectorBinding.mockReset()
    desktop.startConnectorRefresh.mockReset()
    desktop.startConnectorRefreshAll.mockReset()
    desktop.getActiveConnectorRefreshBatch.mockReset().mockResolvedValue(null)
    desktop.getConnectorRefreshBatch.mockReset()
    desktop.listBudgets.mockReset().mockResolvedValue([])
    desktop.listTransferPairDecisions.mockReset().mockResolvedValue([])
    desktop.decideTransferPair.mockReset().mockResolvedValue([])
    desktop.upsertBudget.mockReset().mockResolvedValue({ householdId: 'family', month: '2026-07', categoryAccountId: 'family-other-expense', categoryName: 'その他', budgetJpy: 50000, actualJpy: 0, remainingJpy: 50000 })
    desktop.listSavingsGoals.mockReset().mockResolvedValue([])
    desktop.createSavingsGoal.mockReset().mockResolvedValue({ id: 'goal', householdId: 'family', name: '旅行', targetJpy: 100000, savedJpy: 0, targetDate: '2027-07-01', status: 'ACTIVE', createdAt: '2026-07-01', updatedAt: '2026-07-01' })
    desktop.updateSavingsGoal.mockReset()
    desktop.deleteSavingsGoal.mockReset()
    desktop.startImport.mockReset().mockResolvedValue({ runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false })
    desktop.previewImport.mockReset().mockResolvedValue({
      summary: { runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 1, sha256: 'hash', audienceVisibility: 'SHARED', audienceMemberId: null },
      expectedConnectorBinding: null,
      candidates: [{ id: 'candidate-1', accountId: 'family-bank', occurredOn: '2026-07-12', postedOn: null, amountJpy: 1200, direction: 'OUT', descriptionRaw: 'STORE', merchantRaw: 'STORE', externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] }],
    })
    desktop.commitImport.mockReset().mockResolvedValue({ runId: 'run-1', postedCount: 1 })
    desktop.rollbackImport.mockReset().mockResolvedValue(undefined)
    desktop.createAccount.mockReset().mockResolvedValue({ id: 'new-bank', name: 'ゆうちょ銀行', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
    desktop.renameAccount.mockReset()
    desktop.archiveAccount.mockReset()
    desktop.updateAccountOwnership.mockReset()
    desktop.createManualTransaction.mockReset().mockResolvedValue({ id: 'manual', occurredOn: '2026-07-12', postedOn: null, transactionType: 'EXPENSE', payee: '八百屋', description: null, amountJpy: 1500, status: 'POSTED', calculationTarget: true, debitAccountId: 'family-other-expense', debitAccountName: 'その他', creditAccountId: 'family-bank', creditAccountName: '銀行', categoryAccountId: 'family-other-expense', categoryName: 'その他', attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null })
    desktop.getTransactionDetail.mockReset().mockResolvedValue({ id: 'purchase', householdId: 'family', occurredOn: '2026-07-10', postedOn: null, transactionType: 'CARD_PURCHASE', payee: '生協', description: '食料品', calculationTarget: true, attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null, status: 'POSTED', createdAt: '2026-07-10T00:00:00Z', updatedAt: '2026-07-10T00:00:00Z', editable: true, entries: [{ id: 'debit', accountId: 'family-other-expense', accountName: 'その他', accountKind: 'EXPENSE', side: 'DEBIT', amountJpy: 120000, lineNumber: 1 }, { id: 'credit', accountId: 'family-card', accountName: 'カード', accountKind: 'LIABILITY', side: 'CREDIT', amountJpy: 120000, lineNumber: 2 }], sourceEvidence: [{ sourceRecordId: 'record', sourceDocumentId: 'document', sourceType: 'MANUAL_UPLOAD', originalFilename: 'card.csv', mediaType: 'text/csv', rowNumber: 2, importedAt: '2026-07-12T00:00:00Z', evidenceRole: 'PRIMARY', audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null }] })
    desktop.updateTransaction.mockReset().mockImplementation(async (input) => ({ ...(await desktop.getTransactionDetail()), ...input, id: input.transactionId }))
    desktop.bulkUpdateTransactionMetadata.mockReset().mockResolvedValue({ updatedCount: 1 })
    desktop.listTransactionSourceRecords.mockReset().mockResolvedValue([{ id: 'record', sourceDocumentId: 'document', rowNumber: 2, recordHash: 'hash', payloadJson: JSON.stringify({ merchant: '生協', amount: 120000, fields: { 利用日: '2026/06/29', '利用店名・商品名': '生協', 利用者: '本人', 支払方法: '1回払い', 利用金額: '120000', '手数料/利息': '0', 支払総額: '120000', '7月支払金額': '120000', 当月請求額: '120000', '8月繰越残高': '0', 新規サイン: '*' } }), createdAt: '2026-07-12T00:00:00Z', evidenceRole: 'PRIMARY' }])
    desktop.updateSourceDocumentAudience.mockReset().mockImplementation(async (input) => ({ id: input.sourceDocumentId, householdId: input.householdId, importRunId: 'run-1', sourceType: 'MANUAL_UPLOAD', originalFilename: 'card.csv', mediaType: 'text/csv', byteSize: 100, sha256: 'hash', sourceModifiedAt: null, importedAt: '2026-07-12T00:00:00Z', adapterId: 'card', adapterVersion: '1', recordCount: 1, audienceVisibility: input.audienceVisibility, audienceMemberId: input.audienceMemberId, audienceMemberName: input.audienceMemberId ? '太郎' : null }))
    desktop.listClassificationRules.mockReset().mockResolvedValue([])
    desktop.createClassificationRule.mockReset().mockImplementation(async (input) => ({ ...input, categoryName: 'その他', createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z' }))
    desktop.updateClassificationRule.mockReset()
    desktop.deleteClassificationRule.mockReset().mockResolvedValue(undefined)
    desktop.previewClassificationRules.mockReset().mockResolvedValue({ winningRuleId: null, matches: [] })
    desktop.applyClassificationRule.mockReset()
    desktop.ocrDocument.mockReset().mockResolvedValue({ method: 'OCR', text: 'STORE\n2026/07/12\n合計 ¥1,200', confidenceBps: 9000, issues: [] })
    desktop.paddleOcrRenderedPdfPages.mockReset().mockResolvedValue({ method: 'OCR', text: 'STORE\n2026/07/12\n合計 ¥1,200', confidenceBps: 9000, issues: [], pageCount: 1, pages: [{ pageNumber: 1, widthPixels: 1000, heightPixels: 1400, confidenceBps: 9000, issues: [] }], regions: [] })
    desktop.suggestReceiptMatches.mockReset().mockResolvedValue([{ candidateId: 'candidate-1', transactionId: 'purchase', occurredOn: '2026-07-12', payee: 'STORE', description: null, transactionType: 'EXPENSE', amountJpy: 1200, dayDifference: 0, merchantSimilarityBps: 10000, scoreBps: 10000, reasons: ['Exact receipt and posted-expense amount'] }])
    desktop.confirmReceiptMatch.mockReset().mockResolvedValue({ runId: 'run-1', candidateId: 'candidate-1', transactionId: 'purchase', resolutionStatus: 'LINKED', evidenceCount: 1, runStatus: 'POSTED' })
    desktop.listWatchedFolders.mockReset().mockResolvedValue([])
    desktop.selectWatchedFolder.mockReset().mockResolvedValue(null)
    desktop.selectIcloudFolder.mockReset().mockResolvedValue(null)
    desktop.removeWatchedFolder.mockReset().mockResolvedValue(undefined)
    desktop.scanWatchedFolder.mockReset().mockResolvedValue({ watchedFolderId: 'folder', files: [] })
    desktop.readWatchedFile.mockReset()
    desktop.listWatchedFileInbox.mockReset().mockResolvedValue([])
    desktop.countWatchedFileInbox.mockReset().mockResolvedValue({ discovered: 0, processing: 0, ready: 0, needsMapping: 0, staged: 0, failed: 0, ignored: 0, removed: 0, actionable: 0, total: 0 })
    desktop.ignoreWatchedFileInboxItem.mockReset()
    desktop.retryWatchedFileInboxItem.mockReset()
    desktop.claimWatchedFileInboxItems.mockReset().mockResolvedValue({ leaseToken: 'lease', leaseExpiresAt: '2026-07-13T00:05:00Z', items: [] })
    desktop.markWatchedFileInboxReady.mockReset()
    desktop.markWatchedFileInboxNeedsMapping.mockReset()
    desktop.markWatchedFileInboxFailed.mockReset()
    desktop.markWatchedFileInboxStaged.mockReset()
    dialog.open.mockReset().mockResolvedValue('/tmp/family.kakeflow-backup')
    dialog.save.mockReset().mockResolvedValue(null)
    nativeInvoke.mockReset().mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      const quality = { totalImports: 1, postedImports: 1, reviewRequiredImports: 0, failedImports: 0, inProgressImports: 0, importCompletionBps: 10000, latestImportedAt: '2026-07-12T00:00:00Z', staleDays: 1, hasUnresolvedImports: false }
      const budget = { budgetJpy: 150000, actualJpy: 120000, remainingJpy: 30000, utilizationBps: 8000, categoryCount: 4, overBudgetCount: 0 }
      const goals = { activeCount: 1, targetJpy: 1000000, savedJpy: 400000, remainingJpy: 600000, dueWithinPeriodCount: 0 }
      const metrics = { incomeJpy: 500000, expenseJpy: 120000, savingsJpy: 380000, savingsRateBps: 7600, postedTransactionCount: 1 }
      const deltas = { income: { amountJpy: 10000, rateBps: 204 }, expense: { amountJpy: -5000, rateBps: -400 }, savings: { amountJpy: 15000, rateBps: 410 } }
      if (command === 'financial_calendar_query') return { month: '2026-07', asOf: '2026-07-31', days: [{ date: '2026-07-10', accrualIncomeJpy: 0, accrualExpenseJpy: 120000, cashInflowJpy: 0, cashOutflowJpy: 0, postedTransactionCount: 1, noSpendDay: false, events: [] }], budget, goals, dataQuality: quality }
      if (command === 'financial_report_monthly_query') return { period: '2026-07', asOf: '2026-07-31', current: metrics, priorMonth: { incomeJpy: 490000, expenseJpy: 125000, savingsJpy: 365000, savingsRateBps: 7448, postedTransactionCount: 1 }, priorYear: { incomeJpy: 490000, expenseJpy: 125000, savingsJpy: 365000, savingsRateBps: 7448, postedTransactionCount: 1 }, vsPriorMonth: deltas, vsPriorYear: deltas, topCategoryDrivers: [{ id: 'food', name: '食費', currentJpy: 70000, previousJpy: 60000, deltaJpy: 10000 }], topMerchantDrivers: [{ merchant: '生協', currentJpy: 50000, previousJpy: 40000, deltaJpy: 10000 }], budget, goals, dataQuality: quality, reconciliation: { totalStatements: 1, fullyReconciled: 1, possibleMatches: 0, partiallyReconciled: 0, unmatched: 0, mismatchCount: 0, paymentTotalJpy: 204987 } }
      if (command === 'financial_report_yearly_query') {
        const current = { incomeJpy: 600000, expenseJpy: 300000, savingsJpy: 300000, savingsRateBps: 5000, postedTransactionCount: 12 }
        const prior = { incomeJpy: 540000, expenseJpy: 300000, savingsJpy: 240000, savingsRateBps: 4444, postedTransactionCount: 12 }
        const delta = { income: { amountJpy: 60000, rateBps: 1111 }, expense: { amountJpy: 0, rateBps: 0 }, savings: { amountJpy: 60000, rateBps: 2500 } }
        const months = Array.from({ length: 12 }, (_, index) => ({ month: `2026-${String(index + 1).padStart(2, '0')}`, status: index < 6 ? 'COMPLETE' : index === 6 ? 'PARTIAL' : 'FUTURE', incomeJpy: index < 6 ? 100000 : 0, expenseJpy: index < 6 ? 50000 : 0, savingsJpy: index < 6 ? 50000 : 0, savingsRateBps: index < 6 ? 5000 : null, postedTransactionCount: index < 6 ? 2 : 0 }))
        return { period: '2026', asOf: '2026-07-13', throughMonth: '2026-06', completedMonthCount: 6, isCompleteYear: false, currentComparable: current, priorYearComparable: prior, vsPriorYearComparable: delta, current, priorYear: prior, vsPriorYear: delta, months, topCategoryDrivers: [{ id: 'food', name: '食費', currentJpy: 90000, previousJpy: 70000, deltaJpy: 20000 }], topMerchantDrivers: [{ merchant: '生協', currentJpy: 60000, previousJpy: 50000, deltaJpy: 10000 }], budget, goals, dataQuality: quality, reconciliation: { totalStatements: 6, fullyReconciled: 5, possibleMatches: 1, partiallyReconciled: 0, unmatched: 0, mismatchCount: 0, paymentTotalJpy: 204987 } }
      }
      if (command === 'forecast_action_query') return { asOf: '2026-07-31', forecastFrom: '2026-08', forecastThrough: '2026-10', openingCashJpy: 620000, assumptions: { historyFrom: '2026-04', historyThrough: '2026-06', historyMonths: 3, averageMonthlyIncomeJpy: 500000, averageMonthlyExpenseJpy: 120000, averageMonthlyNonRecurringExpenseJpy: 100000, averageMonthlyCashChangeBeforeCardPaymentsJpy: 300000, recurringMonthlyExpenseJpy: 20000, recurringItemCount: 2, reasons: ['確定台帳の直近3か月平均'] }, months: ['2026-08', '2026-09', '2026-10'].map((month, index) => ({ month, openingCashJpy: 620000 + index * 250000, projectedIncomeJpy: 500000, projectedNonRecurringExpenseJpy: 100000, projectedRecurringExpenseJpy: 20000, projectedSavingsJpy: 380000, projectedCashChangeBeforeCardPaymentsJpy: 300000, knownCardPaymentsJpy: 50000, projectedCashChangeJpy: 250000, closingCashJpy: 870000 + index * 250000 })), actions: [{ id: 'budget-food', kind: 'BUDGET_OVERRUN', priority: 'HIGH', title: '食費予算を超過', detail: '予算を確認してください', dueOn: null, amountJpy: 12000, entityId: 'food', reasons: ['確定支出が予算を超えました'] }, { id: 'import-review', kind: 'IMPORT_REVIEW', priority: 'MEDIUM', title: '取込を確認', detail: '候補を確認してください', dueOn: null, amountJpy: null, entityId: null, reasons: ['未確定'] }, { id: 'card-due', kind: 'CARD_PAYMENT_DUE', priority: 'MEDIUM', title: 'カード引落を確認', detail: '引落予定があります', dueOn: '2026-07-27', amountJpy: 20000, entityId: 'card', reasons: ['支払期日'] }, { id: 'anomaly', kind: 'SPENDING_ANOMALY', priority: 'LOW', title: '支出を確認', detail: '通常より高額です', dueOn: null, amountJpy: 9000, entityId: 'purchase', reasons: ['履歴比較'] }] }
      if (command === 'financial_intelligence_query') return { asOf: '2026-07-31', historyFrom: '2025-07-31', recurringItems: [], ignoredRecurringItems: [], anomalies: [] }
      if (command === 'recurring_series_preferences_list') return []
      if (command === 'recurring_series_preference_upsert') return { ...(args?.input as object), version: 1, createdAt: '2026-07-15T00:00:00Z', updatedAt: '2026-07-15T00:00:00Z' }
      if (command === 'recurring_series_preference_delete') return null
      if (command === 'fixed_cost_review_query') {
        const monthlyPoints = [9000, 10000, 11000, 12000, 13000, 14000].map((totalJpy, index) => ({ month: `2026-${String(index + 1).padStart(2, '0')}`, totalJpy, recurringPayeeCount: 1, transactionCount: 1 }))
        return { asOf: '2026-07-31', historyFrom: '2026-01-01', historyThrough: '2026-06-30', monthlyPoints, segments: [{ segment: 'MOBILE', monthlyPoints, recentThreeAverageJpy: 13000, previousThreeAverageJpy: 10000, changeJpy: 3000, changeRateBps: 3000, annualizedJpy: 156000, recurringPayeeCount: 1, transactionCount: 6, latestPaymentOn: '2026-06-20', topPayees: [{ normalizedPayee: 'mobile', displayPayee: 'Mobile Co', expenseCategoryNames: ['通信費'], cadence: 'MONTHLY', typicalAmountJpy: 13000, latestAmountJpy: 14000, latestPaymentOn: '2026-06-20', occurrenceCount: 6, confidenceBps: 9600, reasons: ['毎月の支払い'] }], reasons: ['直近3か月平均が増加'] }], totals: { recentThreeAverageJpy: 13000, previousThreeAverageJpy: 10000, changeJpy: 3000, changeRateBps: 3000, annualizedJpy: 156000, recurringPayeeCount: 1, transactionCount: 6 }, coverage: { completeMonthCount: 6, observedMonthCount: 12, confirmedTransactionCount: 100, recurringTransactionCount: 6, unclassifiedRecurringPayeeCount: 0 }, limitations: ['確定済み取引のみ'] }
      }
      if (command === 'export_csv_save') return { fileName: 'transactions.csv', rowCount: 1, byteSize: 100 }
      if (command === 'transaction_ledger_xlsx_save') return { fileName: 'kakeflow-transactions-2026-07-01-2026-07-31.xlsx', rowCount: 1, byteSize: 8_000, sheetCount: 2 }
      if (command === 'transaction_ledger_pdf_save') return { fileName: 'kakeflow-transactions-2026-07-01-2026-07-31.pdf', rowCount: 1, pageCount: 2, byteSize: 24_000 }
      if (command === 'annual_household_review_csv_save') return { fileName: 'kakeflow-annual-review-2026.csv', rowCount: 6, byteSize: 800 }
      if (command === 'annual_household_review_xlsx_save') return { fileName: 'kakeflow-annual-review-2026.xlsx', rowCount: 48, byteSize: 8_000 }
      if (command === 'annual_household_review_pdf_save') return { fileName: 'kakeflow-annual-review-2026.pdf', pageCount: 8, byteSize: 24_000, rendererVersion: 1 }
      if (command === 'monthly_household_review_csv_save') return { fileName: 'kakeflow-monthly-household-review-2026-07-as-of-2026-07-31.csv', rowCount: 42, byteSize: 4_000 }
      if (command === 'monthly_household_review_xlsx_save') return { fileName: 'kakeflow-monthly-review-2026-07.xlsx', rowCount: 32, byteSize: 7_000, sheetCount: 4 }
      if (command === 'monthly_household_review_pdf_save') return { fileName: 'kakeflow-monthly-review-2026-07.pdf', pageCount: 4, byteSize: 12_000, rendererVersion: 1 }
      if (command === 'aggregate_asset_history_list') return [{ id: 'aggregate-jul', householdId: 'family', sourceDocumentId: 'mf-doc', sourceRow: 3, asOf: '2026-07-31', totalAssetsJpy: 8700000, components: [{ assetClass: 'DEPOSITS_CASH_CRYPTO', officialHeader: '預金・現金・暗号資産(円)', valueJpy: 2100000 }, { assetClass: 'LISTED_STOCKS', officialHeader: '株式(現物)(円)', valueJpy: 3100000 }] }, { id: 'aggregate-jun', householdId: 'family', sourceDocumentId: 'mf-doc', sourceRow: 2, asOf: '2026-06-30', totalAssetsJpy: 8500000, components: [{ assetClass: 'DEPOSITS_CASH_CRYPTO', officialHeader: '預金・現金・暗号資産(円)', valueJpy: 2000000 }] }]
      if (command === 'aggregate_asset_history_import') {
        const input = args?.input as { snapshots: Array<Record<string, unknown>> }
        return { createdCount: input.snapshots.length, reusedCount: 0, snapshots: input.snapshots }
      }
      if (command === 'delimited_parser_profiles_list') return [{ id: 'custom-bank', householdId: 'family', name: 'Local bank CSV', delimiter: 'COMMA', encoding: 'UTF8', headerRow: 1, dateColumn: 'Date', dateFormat: 'YYYY_MM_DD', descriptionColumn: 'Description', payeeColumn: null, amountMode: 'SIGNED', signedPositiveDirection: 'IN', signedAmountColumn: 'Amount', debitColumn: null, creditColumn: null, externalIdColumn: null, accountHintColumn: 'Account', isEnabled: true, priority: 50, version: 2, createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z' }]
      if (command === 'account_groups_list') return accountGroupState.groups
      if (command === 'account_group_delete') {
        const deletedId = args?.groupId
        accountGroupState.groups = accountGroupState.groups.filter((group) => group.id !== deletedId)
        return null
      }
      throw new Error(`Unexpected native command: ${command}`)
    })
    desktop.queryDashboard.mockReset().mockImplementation(async ({ accountingBasis }: { accountingBasis: 'ACCRUAL' | 'CASH' }) => ({
      month: '2026-07', accountingBasis,
      incomeJpy: accountingBasis === 'ACCRUAL' ? 500_000 : 480_000,
      expenseJpy: accountingBasis === 'ACCRUAL' ? 120_000 : 204_987,
      savingsJpy: accountingBasis === 'ACCRUAL' ? 380_000 : 275_013,
      postedTransactionCount: 1,
      netWorthAsOf: '2026-07-31', assetsJpy: 620_000, liabilitiesJpy: 120_000, netWorthJpy: 500_000,
      accrualTrend: [{ month: '2026-07', incomeJpy: 500_000, expenseJpy: 120_000 }],
      cashFlowTrend: Array.from({ length: 6 }, (_, index) => ({ month: `2026-${String(index + 2).padStart(2, '0')}`, inflowJpy: index === 5 ? 480_000 : 0, outflowJpy: index === 5 ? 204_987 : 0, netCashFlowJpy: index === 5 ? 275_013 : 0 })),
      expenseCategories: [{ accountId: 'family-other-expense', name: 'その他', amountJpy: 120_000 }],
    }))
    desktop.queryTransactions.mockReset().mockImplementation(async ({ accountingBasis, pageSize }: { accountingBasis: 'ACCRUAL' | 'CASH'; pageSize: number }) => ({
      items: accountingBasis === 'ACCRUAL'
        ? [{ id: 'purchase', occurredOn: '2026-07-10', postedOn: null, transactionType: 'CARD_PURCHASE', payee: '生協', description: '食料品', amountJpy: 120_000, status: 'POSTED', calculationTarget: true, attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null, labels: ['RECURRING'], tags: ['food'] }]
        : [{ id: 'payment', occurredOn: '2026-07-27', postedOn: null, transactionType: 'CARD_PAYMENT', payee: 'Rakuten Card', description: '口座引落', amountJpy: 204_987, status: 'POSTED', calculationTarget: true, attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null, labels: [], tags: [] }],
      page: 1, pageSize, totalItems: 1, totalPages: 1,
    }))
  })

  it('renders SQLite-backed monthly totals and recent transactions', async () => {
    const { container } = render(<App />)

    expect(await screen.findByText('生協')).toBeInTheDocument()
    expect(container.querySelector('.app-shell')).toHaveClass('app-shell--native')
    expect(container.querySelector('.desktop-titlebar')).not.toBeInTheDocument()
    expect(screen.getAllByText('¥500,000').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('−¥120,000')).toBeInTheDocument()
    expect(screen.queryByText('¥8,246,320')).not.toBeInTheDocument()
    const dataQuality = screen.getByRole('heading', { name: 'データ品質' }).closest('section')!
    expect(within(dataQuality).getByText('yucho.csv ・ MANUAL_UPLOAD')).toBeInTheDocument()
    expect(within(dataQuality).getByText('3件')).toBeInTheDocument()
    expect(within(dataQuality).getByText('42行 ・ 2種類')).toBeInTheDocument()
    expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', accountingBasis: 'ACCRUAL' }))
  })

  it('shows the bounded Home Action Center and opens its workspace or complete forecast view', async () => {
    render(<App />)

    expect(await screen.findByText('食費予算を超過')).toBeInTheDocument()
    expect(screen.getByText('カード引落を確認')).toBeInTheDocument()
    expect(screen.getByText('取込を確認')).toBeInTheDocument()
    expect(screen.queryByText('支出を確認')).not.toBeInTheDocument()
    expect(nativeInvoke).toHaveBeenCalledWith('forecast_action_query', { request: { householdId: 'family', accountGroupId: null, attributionScope: { kind: 'ALL' }, asOf: '2026-07-31' } })

    fireEvent.click(screen.getByRole('button', { name: '食費予算を超過を確認' }))
    expect(await screen.findByRole('heading', { name: '予算・貯蓄目標' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'ホーム' }))
    fireEvent.click(await screen.findByRole('button', { name: '4件すべて見る' }))
    expect(await screen.findByText('現金・貯蓄予測')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '予測とアクション' })).toHaveAttribute('aria-selected', 'true')
  })

  it('implements the report selector as a keyboard-operable ARIA tab set', async () => {
    render(<App />)
    await screen.findByText('生協')
    openFeature('カレンダー・レポート')
    await screen.findByText('家計カレンダー')

    const calendar = screen.getByRole('tab', { name: 'カレンダー' })
    const monthly = screen.getByRole('tab', { name: '月次・年次レビュー' })
    const analysis = screen.getByRole('tab', { name: '分析・予測' })
    const panel = screen.getByRole('tabpanel')
    expect(calendar).toHaveAttribute('id', 'report-tab-calendar')
    expect(calendar).toHaveAttribute('aria-controls', 'report-tabpanel')
    expect(calendar).toHaveAttribute('tabindex', '0')
    expect(monthly).toHaveAttribute('tabindex', '-1')
    expect(panel).toHaveAttribute('aria-labelledby', 'report-tab-calendar')

    calendar.focus()
    fireEvent.keyDown(calendar, { key: 'ArrowRight' })
    expect(monthly).toHaveFocus()
    expect(monthly).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'report-tab-review')

    fireEvent.keyDown(monthly, { key: 'End' })
    expect(analysis).toHaveFocus()
    expect(analysis).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(analysis, { key: 'Home' })
    expect(calendar).toHaveFocus()
    fireEvent.keyDown(calendar, { key: 'ArrowLeft' })
    expect(analysis).toHaveFocus()
    expect(analysis).toHaveAttribute('aria-selected', 'true')
  })

  it('loads and persists household dashboard appearance and focus presets', async () => {
    desktop.getDashboardPreferences.mockResolvedValue({ householdId: 'family', template: 'HOUSEHOLD_LEDGER', theme: 'DARK', density: 'COMPACT', templateLayouts: dashboardLayouts(), updatedAt: '2026-07-13T00:00:00Z' })
    render(<App />)

    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('HOUSEHOLD_LEDGER'))
    // theme and density are applied to <html> by their own effect, which can land a render after the template
    await waitFor(() => {
      expect(screen.getByLabelText('アプリのテーマ')).toHaveValue('DARK')
      expect(screen.getByLabelText('画面の表示密度')).toHaveValue('COMPACT')
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
      expect(document.documentElement).toHaveAttribute('data-density', 'compact')
    })

    fireEvent.change(screen.getByLabelText('ホームの表示テンプレート'), { target: { value: 'ASSETS_LIABILITIES' } })
    await waitFor(() => expect(desktop.upsertDashboardPreferences).toHaveBeenCalledWith({ householdId: 'family', template: 'ASSETS_LIABILITIES', theme: 'DARK', density: 'COMPACT', templateLayouts: dashboardLayouts() }))
    expect(await screen.findByRole('button', { name: /資産・投資を見る/ })).toBeInTheDocument()
    expect(Array.from(document.querySelector('.dashboard-grid')!.children).map((element) => element.className)).toEqual([expect.stringContaining('dashboard-widget--trend'), 'dashboard-widget dashboard-widget--spending', 'dashboard-widget dashboard-widget--cards', expect.stringContaining('dashboard-widget--recent')])

    fireEvent.change(screen.getByLabelText('アプリのテーマ'), { target: { value: 'LIGHT' } })
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'light'))
    fireEvent.change(screen.getByLabelText('画面の表示密度'), { target: { value: 'COMFORTABLE' } })
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-density', 'comfortable'))
  })

  it('restores, reorders, and hides dashboard widgets without changing metric semantics', async () => {
    desktop.getDashboardPreferences.mockResolvedValue({ householdId: 'family', template: 'FINANCIAL_OVERVIEW', theme: 'LIGHT', density: 'COMFORTABLE', templateLayouts: dashboardLayouts({ FINANCIAL_OVERVIEW: { widgetOrder: ['CARDS', 'TREND', 'SPENDING', 'RECENT'], hiddenWidgets: ['SPENDING'] } }), updatedAt: '2026-07-13T00:00:00Z' })
    render(<App />)

    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('FINANCIAL_OVERVIEW'))
    // The default template matches immediately; wait for the stored layout to be applied before asserting on it.
    await waitFor(() => expect(desktop.getDashboardPreferences).toHaveBeenCalled())
    await waitFor(() => expect(document.querySelectorAll('.dashboard-grid > *')).toHaveLength(3))
    expect(Array.from(document.querySelector('.dashboard-grid')!.children).map((element) => element.className)).toEqual(['dashboard-widget dashboard-widget--cards', expect.stringContaining('dashboard-widget--trend'), expect.stringContaining('dashboard-widget--recent')])
    expect(screen.queryByRole('heading', { name: '支出の内訳' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /レイアウト/ }))
    fireEvent.click(screen.getByRole('button', { name: 'カード支払いを下へ移動' }))
    await waitFor(() => expect(desktop.upsertDashboardPreferences).toHaveBeenCalledWith(expect.objectContaining({ templateLayouts: expect.objectContaining({ FINANCIAL_OVERVIEW: { widgetOrder: ['TREND', 'CARDS', 'SPENDING', 'RECENT'], hiddenWidgets: ['SPENDING'] } }) })))
    expect(screen.getByText('カード支払いを2/4へ移動しました')).toBeInTheDocument()
  })

  it('persists independent layouts for each dashboard template', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('FINANCIAL_OVERVIEW'))
    await waitFor(() => expect(desktop.getDashboardPreferences).toHaveBeenCalled())
    await act(async () => {}) // let the stored dashboard preferences resolve before interacting
    fireEvent.click(screen.getByRole('button', { name: /レイアウト/ }))
    let editor = screen.getByRole('region', { name: 'ウィジェットの並びと表示' })
    // Preference changes are ignored while a save is in flight, so each save must have resolved before the next change.
    const saved = async (count: number) => {
      await waitFor(() => expect(desktop.upsertDashboardPreferences).toHaveBeenCalledTimes(count))
      await act(async () => { await desktop.upsertDashboardPreferences.mock.results[count - 1].value })
    }
    fireEvent.click(within(editor).getByRole('button', { name: 'カテゴリ別支出を非表示' }))
    await saved(1)

    fireEvent.change(screen.getByLabelText('ホームの表示テンプレート'), { target: { value: 'CARD_RECONCILIATION' } })
    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('CARD_RECONCILIATION'))
    await saved(2)
    editor = screen.getByRole('region', { name: 'ウィジェットの並びと表示' })
    fireEvent.click(within(editor).getByRole('button', { name: '最近の取引を非表示' }))
    await waitFor(() => expect(desktop.upsertDashboardPreferences).toHaveBeenCalledTimes(3))
    await act(async () => {})

    fireEvent.change(screen.getByLabelText('ホームの表示テンプレート'), { target: { value: 'FINANCIAL_OVERVIEW' } })
    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('FINANCIAL_OVERVIEW'))
    expect(screen.queryByRole('heading', { name: '支出の内訳' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '最近の取引' })).toBeInTheDocument()
    const latest = desktop.upsertDashboardPreferences.mock.calls.at(-1)?.[0]
    expect(latest.templateLayouts.FINANCIAL_OVERVIEW.hiddenWidgets).toEqual(['SPENDING'])
    expect(latest.templateLayouts.CARD_RECONCILIATION.hiddenWidgets).toEqual(['RECENT'])
  })

  it('persists native drag-and-drop widget order and renders the same DOM order', async () => {
    render(<App />)
    await waitFor(() => expect(desktop.getDashboardPreferences).toHaveBeenCalled())
    await act(async () => {}) // let the stored dashboard preferences resolve before interacting
    fireEvent.click(await screen.findByRole('button', { name: /レイアウト/ }))
    const editor = screen.getByRole('region', { name: 'ウィジェットの並びと表示' })
    const trendRow = within(editor).getByText('収支の推移').closest<HTMLElement>('.dashboard-layout-row')!
    const cardsRow = within(editor).getByText('カード支払い').closest<HTMLElement>('.dashboard-layout-row')!
    const dataTransfer = { effectAllowed: 'none', setData: vi.fn(), getData: vi.fn() }

    fireEvent.dragStart(trendRow, { dataTransfer })
    fireEvent.dragOver(cardsRow, { dataTransfer })
    fireEvent.drop(cardsRow, { dataTransfer })

    await waitFor(() => expect(desktop.upsertDashboardPreferences).toHaveBeenCalledWith(expect.objectContaining({ templateLayouts: expect.objectContaining({ FINANCIAL_OVERVIEW: expect.objectContaining({ widgetOrder: ['SPENDING', 'RECENT', 'CARDS', 'TREND'] }) }) })))
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', 'TREND')
    expect(Array.from(document.querySelector('.dashboard-grid')!.children).map((element) => element.className)).toEqual(['dashboard-widget dashboard-widget--spending', expect.stringContaining('dashboard-widget--recent'), 'dashboard-widget dashboard-widget--cards', expect.stringContaining('dashboard-widget--trend')])
  })

  it('keeps the last eligible dashboard widget visible', async () => {
    desktop.getDashboardPreferences.mockResolvedValue({ householdId: 'family', template: 'CASH_FLOW', theme: 'LIGHT', density: 'COMFORTABLE', templateLayouts: dashboardLayouts({ CASH_FLOW: { widgetOrder: ['TREND', 'RECENT', 'CARDS', 'SPENDING'], hiddenWidgets: ['RECENT', 'CARDS'] } }), updatedAt: '2026-07-13T00:00:00Z' })
    render(<App />)

    await waitFor(() => expect(desktop.getDashboardPreferences).toHaveBeenCalled())
    await act(async () => {}) // let the stored dashboard preferences resolve before interacting
    fireEvent.click(await screen.findByRole('button', { name: /レイアウト/ }))
    const editor = screen.getByRole('region', { name: 'ウィジェットの並びと表示' })
    const trendRow = within(editor).getByText('収支の推移').closest<HTMLElement>('.dashboard-layout-row')!
    expect(screen.getByRole('heading', { name: '入出金の推移' })).toBeInTheDocument()
    expect(within(trendRow).getByRole('button', { name: '収支の推移を非表示' })).toBeDisabled()
    expect(within(editor).getByText('少なくとも1つのウィジェットを表示します。')).toBeInTheDocument()
  })

  it('restores an independent dashboard preset when switching households', async () => {
    desktop.listHouseholds.mockResolvedValue([
      { id: 'family', name: '田中家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' },
      { id: 'parents', name: '両親家', baseCurrency: 'JPY', createdAt: '2026-07-02T00:00:00Z' },
    ])
    desktop.getDashboardPreferences.mockImplementation(async (householdId: string) => householdId === 'parents'
      ? { householdId, template: 'CARD_RECONCILIATION', theme: 'DARK', density: 'COMPACT', templateLayouts: dashboardLayouts(), updatedAt: '2026-07-13T00:00:00Z' }
      : { householdId, template: 'FINANCIAL_OVERVIEW', theme: 'LIGHT', density: 'COMFORTABLE', templateLayouts: dashboardLayouts(), updatedAt: '2026-07-13T00:00:00Z' })
    render(<App />)
    expect(await screen.findByLabelText('ホームの表示テンプレート')).toHaveValue('FINANCIAL_OVERVIEW')

    fireEvent.change(screen.getByLabelText('世帯を切り替える'), { target: { value: 'parents' } })

    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('CARD_RECONCILIATION'))
    expect(screen.getByRole('button', { name: /カード照合を開く/ })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(document.documentElement).toHaveAttribute('data-density', 'compact')
    expect(desktop.getDashboardPreferences).toHaveBeenCalledWith('parents')
  })

  it('uses cash basis consistently for the cash-flow Home without double counting card purchases', async () => {
    desktop.getDashboardPreferences.mockResolvedValue({ householdId: 'family', template: 'CASH_FLOW', theme: 'LIGHT', density: 'COMFORTABLE', templateLayouts: dashboardLayouts(), updatedAt: '2026-07-13T00:00:00Z' })
    render(<App />)

    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('CASH_FLOW'))
    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', accountingBasis: 'CASH', month: '2026-07' })))
    expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', accountingBasis: 'CASH', fromDate: '2026-07-01', toDate: '2026-07-31' }))

    expect(within(screen.getByText('今月の入金').closest('article')!).getByText('¥480,000')).toBeInTheDocument()
    expect(within(screen.getByText('今月の出金').closest('article')!).getByText('¥204,987')).toBeInTheDocument()
    expect(within(screen.getByText('差引キャッシュフロー').closest('article')!).getByText('¥275,013')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '直近6か月の入金と出金' })).toBeInTheDocument()
    expect(screen.getByText('Rakuten Card')).toBeInTheDocument()
    expect(screen.queryByText('生協')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '支出の内訳' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /資金移動を見る/ })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('ホームの表示テンプレート'), { target: { value: 'FINANCIAL_OVERVIEW' } })
    await waitFor(() => expect(desktop.upsertDashboardPreferences).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', template: 'FINANCIAL_OVERVIEW' })))
    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', accountingBasis: 'ACCRUAL' })))
    expect(await screen.findByText('生協')).toBeInTheDocument()
  })

  it('does not let a delayed cash-flow response overwrite a newer accrual Home', async () => {
    desktop.getDashboardPreferences.mockResolvedValue({ householdId: 'family', template: 'CASH_FLOW', theme: 'LIGHT', density: 'COMFORTABLE', templateLayouts: dashboardLayouts(), updatedAt: '2026-07-13T00:00:00Z' })
    let resolveCash: ((value: Awaited<ReturnType<typeof desktop.queryDashboard>>) => void) | undefined
    const accrual = {
      month: '2026-07', accountingBasis: 'ACCRUAL' as const, incomeJpy: 500_000, expenseJpy: 120_000, savingsJpy: 380_000, postedTransactionCount: 1,
      netWorthAsOf: '2026-07-31', assetsJpy: 620_000, liabilitiesJpy: 120_000, netWorthJpy: 500_000,
      accrualTrend: [{ month: '2026-07', incomeJpy: 500_000, expenseJpy: 120_000 }], cashFlowTrend: Array.from({ length: 6 }, (_, index) => ({ month: `2026-${String(index + 2).padStart(2, '0')}`, inflowJpy: index === 5 ? 480_000 : 0, outflowJpy: index === 5 ? 204_987 : 0, netCashFlowJpy: index === 5 ? 275_013 : 0 })), expenseCategories: [],
    }
    desktop.queryDashboard.mockImplementation(({ accountingBasis }: { accountingBasis: 'ACCRUAL' | 'CASH' }) => accountingBasis === 'CASH'
      ? new Promise((resolve) => { resolveCash = resolve })
      : Promise.resolve(accrual))
    render(<App />)
    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('CASH_FLOW'))
    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ accountingBasis: 'CASH' })))

    fireEvent.change(screen.getByLabelText('ホームの表示テンプレート'), { target: { value: 'FINANCIAL_OVERVIEW' } })
    expect(await screen.findByText('生協')).toBeInTheDocument()
    resolveCash?.({ ...accrual, accountingBasis: 'CASH', incomeJpy: 480_000, expenseJpy: 204_987, savingsJpy: 275_013 })

    await waitFor(() => expect(screen.getByLabelText('ホームの表示テンプレート')).toHaveValue('FINANCIAL_OVERVIEW'))
    expect(screen.getByText('生協')).toBeInTheDocument()
    expect(screen.queryByText('差引キャッシュフロー')).not.toBeInTheDocument()
  })

  it('bulk adds transaction labels and tags without category edits', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    await screen.findByLabelText('生協を一括編集対象に選択')

    fireEvent.click(screen.getByLabelText('生協を一括編集対象に選択'))
    expect(screen.getByLabelText('選択中の合計')).toHaveTextContent('−¥120,000')
    fireEvent.change(screen.getByLabelText('一括編集するラベル'), { target: { value: 'TAX_DEDUCTIBLE' } })
    fireEvent.change(screen.getByLabelText('一括編集するタグ'), { target: { value: '#tax-2026, business' } })
    fireEvent.click(screen.getByRole('button', { name: '追加を適用' }))

    await waitFor(() => expect(desktop.bulkUpdateTransactionMetadata).toHaveBeenCalledWith({
      householdId: 'family', transactionIds: ['purchase'], addLabels: ['TAX_DEDUCTIBLE'], removeLabels: [], addTags: ['tax-2026', 'business'], removeTags: [],
    }))
    expect(await screen.findByText(/1件のラベル・タグを追加しました/)).toHaveTextContent('カテゴリーと仕訳は変更していません')
  })

  it('persists and forwards the global attribution scope while disclosing household-wide metrics', async () => {
    const tokyoDateParts = Object.fromEntries(new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date()).map((part) => [part.type, part.value]))
    const reportAsOf = `${tokyoDateParts.year}-${tokyoDateParts.month}-${tokyoDateParts.day}`
    const view = render(<App />)
    await screen.findByText('生協')
    const selector = await screen.findByLabelText('家族集計範囲') as HTMLSelectElement
    fireEvent.change(selector, { target: { value: 'MEMBER:taro' } })

    const memberScope = { kind: 'MEMBER', memberId: 'taro' }
    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ attributionScope: memberScope })))
    expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ attributionScope: memberScope }))
    expect(screen.getByText(/純資産・資産残高・貯蓄目標・インポート状況は世帯全体です/)).toHaveTextContent('家族集計範囲: 太郎')
    expect(JSON.parse(localStorage.getItem('kakeflow.attributionScopes') ?? '{}')).toEqual({ family: memberScope })

    openFeature('カレンダー・レポート')
    await screen.findByText('家計カレンダー')
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('financial_calendar_query', { request: expect.objectContaining({ attributionScope: memberScope }) }))
    expect(nativeInvoke).toHaveBeenCalledWith('financial_report_monthly_query', { request: expect.objectContaining({ attributionScope: memberScope }) })
    expect(nativeInvoke).toHaveBeenCalledWith('forecast_action_query', { request: expect.objectContaining({ attributionScope: memberScope }) })

    fireEvent.click(screen.getByRole('tab', { name: /月次・年次レビュー/ }))
    await screen.findByText('月次家計レビュー')
    fireEvent.click(screen.getByRole('button', { name: '前年同月比' }))
    fireEvent.click(screen.getByRole('button', { name: '月次CSVを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('monthly_household_review_csv_save', { request: {
      householdId: 'family', accountGroupId: null, attributionScope: memberScope, month: '2026-07', asOf: '2026-07-31',
    } }))
    const monthlyCsvRequest = nativeInvoke.mock.calls.find(([command]) => command === 'monthly_household_review_csv_save')?.[1]?.request
    expect(monthlyCsvRequest).not.toHaveProperty('comparison')
    expect(await screen.findByText(/kakeflow-monthly-household-review-2026-07-as-of-2026-07-31\.csv（42行）を保存しました/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '月次Excelを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('monthly_household_review_xlsx_save', { request: {
      householdId: 'family', accountGroupId: null, attributionScope: memberScope, month: '2026-07', asOf: '2026-07-31',
    } }))
    const monthlyExportRequest = nativeInvoke.mock.calls.find(([command]) => command === 'monthly_household_review_xlsx_save')?.[1]?.request
    expect(monthlyExportRequest).toEqual(monthlyCsvRequest)
    expect(monthlyExportRequest).not.toHaveProperty('comparison')
    expect(await screen.findByText(/kakeflow-monthly-review-2026-07\.xlsx（32行）を保存しました/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '月次PDFを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('monthly_household_review_pdf_save', { request: {
      householdId: 'family', accountGroupId: null, attributionScope: memberScope, month: '2026-07', asOf: '2026-07-31',
    } }))
    const monthlyPdfRequest = nativeInvoke.mock.calls.find(([command]) => command === 'monthly_household_review_pdf_save')?.[1]?.request
    expect(monthlyPdfRequest).toEqual(monthlyExportRequest)
    expect(monthlyPdfRequest).not.toHaveProperty('comparison')
    expect(await screen.findByText(/kakeflow-monthly-review-2026-07\.pdf（4ページ）を保存しました/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /分析・予測/ }))
    fireEvent.click(screen.getByRole('tab', { name: /定期・異常/ }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('financial_intelligence_query', { request: expect.objectContaining({ attributionScope: memberScope }) }))
    fireEvent.click(screen.getByRole('tab', { name: /固定費/ }))
    expect(await screen.findByText(/市場相場に基づく節約可能額は算出していません/)).toBeInTheDocument()
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('fixed_cost_review_query', { request: expect.objectContaining({ householdId: 'family', attributionScope: memberScope, asOf: '2026-07-31' }) }))
    fireEvent.click(screen.getByRole('tab', { name: /月次・年次レビュー/ }))
    fireEvent.click(screen.getByRole('tab', { name: /^年次レビュー$/ }))
    expect(await screen.findByText(/集計対象外・現在の未完了月・将来月は年間KPIから除外/)).toBeInTheDocument()
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('financial_report_yearly_query', { request: expect.objectContaining({ householdId: 'family', accountGroupId: null, attributionScope: memberScope, year: '2026', asOf: reportAsOf }) }))
    fireEvent.click(screen.getByRole('button', { name: '年次CSVを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('annual_household_review_csv_save', { request: expect.objectContaining({ attributionScope: memberScope, year: '2026', asOf: reportAsOf }) }))
    fireEvent.click(await screen.findByRole('button', { name: '年次Excelを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('annual_household_review_xlsx_save', { request: expect.objectContaining({ attributionScope: memberScope, year: '2026', asOf: reportAsOf }) }))
    expect(await screen.findByText(/kakeflow-annual-review-2026\.xlsx（48行）を保存しました/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '年次PDFを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('annual_household_review_pdf_save', { request: {
      householdId: 'family', accountGroupId: null, attributionScope: memberScope, year: '2026', asOf: reportAsOf,
    } }))
    const annualPdfRequest = nativeInvoke.mock.calls.find(([command]) => command === 'annual_household_review_pdf_save')?.[1]?.request
    const annualXlsxRequest = nativeInvoke.mock.calls.find(([command]) => command === 'annual_household_review_xlsx_save')?.[1]?.request
    expect(annualPdfRequest).toEqual(annualXlsxRequest)
    expect(await screen.findByText(/kakeflow-annual-review-2026\.pdf（8ページ）を保存しました/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('口座グループ・出力'))
    fireEvent.click(await screen.findByRole('button', { name: 'CSVを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('export_csv_save', { request: expect.objectContaining({ attributionScope: memberScope }) }))
    const ledgerCsvRequest = nativeInvoke.mock.calls.find(([command]) => command === 'export_csv_save')?.[1]?.request
    fireEvent.click(screen.getByRole('button', { name: '取引台帳Excelを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('transaction_ledger_xlsx_save', { request: ledgerCsvRequest }))
    expect(await screen.findByText(/kakeflow-transactions-2026-07-01-2026-07-31\.xlsx（1行）を保存しました/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取引台帳PDFを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('transaction_ledger_pdf_save', { request: ledgerCsvRequest }))
    expect(await screen.findByText(/kakeflow-transactions-2026-07-01-2026-07-31\.pdf（1行・2ページ）を保存しました/)).toBeInTheDocument()

    view.unmount()
    render(<App />)
    await screen.findByText('生協')
    await waitFor(() => expect(screen.getByLabelText('家族集計範囲')).toHaveValue('MEMBER:taro'))
    fireEvent.change(screen.getByLabelText('家族集計範囲'), { target: { value: 'HOUSEHOLD_COMMON' } })
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ attributionScope: { kind: 'HOUSEHOLD_COMMON' } })))
  }, 15000)

  it('preserves account and family scopes when filtering calculation-target transactions', async () => {
    accountGroupState.groups = [{
      id: 'daily', householdId: 'family', name: '生活費', groupKind: 'DAILY_SPENDING', sortOrder: 0,
      accountIds: ['family-bank', 'family-card'], createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z',
    }]
    const { container } = render(<App />)
    await screen.findByText('生協')
    const scope = await screen.findByLabelText('口座スコープ') as HTMLSelectElement
    await waitFor(() => expect(scope).toHaveDisplayValue('すべての口座'))
    fireEvent.change(scope, { target: { value: 'daily' } })
    fireEvent.change(screen.getByLabelText('家族集計範囲'), { target: { value: 'MEMBER:taro' } })

    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', accountGroupId: 'daily' })))
    expect(localStorage.getItem('kakeflow.accountScope')).toContain('daily')
    expect(container.querySelector('.scope-footnote')).toHaveTextContent('口座スコープ: 生活費')

    fireEvent.change(screen.getByLabelText('対象月'), { target: { value: '2026-08' } })
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ accountGroupId: 'daily', attributionScope: { kind: 'MEMBER', memberId: 'taro' }, fromDate: '2026-08-01' })))
    fireEvent.click(screen.getByRole('button', { name: /詳細フィルタ/ }))
    fireEvent.change(screen.getByLabelText('計算対象で絞り込み'), { target: { value: 'EXCLUDED' } })
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ accountGroupId: 'daily', attributionScope: { kind: 'MEMBER', memberId: 'taro' }, calculationTargetFilter: 'EXCLUDED' })))
    expect(scope).toHaveValue('daily')
    expect(screen.getByLabelText('家族集計範囲')).toHaveValue('MEMBER:taro')

    openFeature('カレンダー・レポート')
    await screen.findByText('家計カレンダー')
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('financial_calendar_query', { request: expect.objectContaining({ accountGroupId: 'daily' }) }))
    fireEvent.click(screen.getByRole('tab', { name: /月次・年次レビュー/ }))
    fireEvent.click(await screen.findByRole('button', { name: '月次Excelを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('monthly_household_review_xlsx_save', { request: expect.objectContaining({
      householdId: 'family', accountGroupId: 'daily', attributionScope: { kind: 'MEMBER', memberId: 'taro' }, month: '2026-08', asOf: '2026-08-31',
    }) }))
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('口座グループ・出力'))
    expect(await screen.findByLabelText('エクスポートグループ')).toHaveValue('daily')

    fireEvent.click(screen.getByRole('button', { name: '削除' }))
    await waitFor(() => expect(localStorage.getItem('kakeflow.accountScope')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    await waitFor(() => expect(screen.getByLabelText('口座スコープ')).toHaveValue(''))
    expect(localStorage.getItem('kakeflow.accountScope')).toBeNull()
    expect(container.querySelector('.scope-footnote')).toHaveTextContent('口座スコープ: すべての口座')
  })

  it('loads the financial calendar and monthly report from native read models', async () => {
    render(<App />)
    await screen.findByText('生協')
    openFeature('カレンダー・レポート')

    expect(await screen.findByText('家計カレンダー')).toBeInTheDocument()
    expect(screen.getAllByText('無支出日')).toHaveLength(2)
    expect(nativeInvoke).toHaveBeenCalledWith('financial_calendar_query', expect.any(Object))

    fireEvent.click(screen.getByRole('tab', { name: /月次・年次レビュー/ }))
    expect(await screen.findByText('月次家計レビュー')).toBeInTheDocument()
    expect(screen.getByText('食費')).toBeInTheDocument()
    expect(nativeInvoke).toHaveBeenCalledWith('financial_report_monthly_query', expect.any(Object))

    fireEvent.click(screen.getByRole('tab', { name: /分析・予測/ }))
    fireEvent.click(screen.getByRole('tab', { name: /予測とアクション/ }))
    expect(await screen.findByText('現金・貯蓄予測')).toBeInTheDocument()
    expect(screen.getByText('食費予算を超過')).toBeInTheDocument()
    expect(nativeInvoke).toHaveBeenCalledWith('forecast_action_query', expect.any(Object))
  })

  it('shows active and ignored recurring series and sends versioned review decisions', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'financial_intelligence_query') return recurringIntelligenceResponse
      if (command === 'recurring_series_preferences_list') return recurringPreferences
      if (command === 'recurring_series_preference_upsert') return { ...(args?.input as object), version: 1, createdAt: '2026-07-15T00:00:00Z', updatedAt: '2026-07-15T00:00:00Z' }
      if (command === 'recurring_series_preference_delete') return null
      return fallback(command, args)
    })
    render(<App />)
    await screen.findByText('生協')
    openFeature('カレンダー・レポート')
    fireEvent.click(await screen.findByRole('tab', { name: /分析・予測/ }))
    fireEvent.click(await screen.findByRole('tab', { name: /定期・異常/ }))

    expect(await screen.findByText('Netflix')).toBeInTheDocument()
    expect(screen.getByText('電気料金')).toBeInTheDocument()
    expect(screen.getByText('休会中ジム')).toBeInTheDocument()
    expect(screen.getByText('自動検出')).toBeInTheDocument()
    expect(screen.getByText('確認済み')).toBeInTheDocument()
    expect(screen.getByText('対象外')).toBeInTheDocument()

    const confirmedRow = screen.getByText('電気料金').closest<HTMLElement>('.recurring-row')!
    fireEvent.click(within(confirmedRow).getByRole('button', { name: '対象外にする' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('recurring_series_preference_upsert', { input: { householdId: 'family', normalizedPayee: 'power', decision: 'IGNORED', expectedVersion: 4 } }))

    const forecastCallsBefore = nativeInvoke.mock.calls.filter(([command]) => command === 'forecast_action_query').length
    const intelligenceCallsBefore = nativeInvoke.mock.calls.filter(([command]) => command === 'financial_intelligence_query').length
    const confirmButton = screen.getByRole('button', { name: '定期支出として確認' })
    await waitFor(() => expect(confirmButton).toBeEnabled())
    fireEvent.click(confirmButton)
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('recurring_series_preference_upsert', { input: { householdId: 'family', normalizedPayee: 'netflix', decision: 'CONFIRMED', expectedVersion: null } }))
    expect(await screen.findByText(/定期支出として確認しました/)).toBeInTheDocument()
    await waitFor(() => expect(nativeInvoke.mock.calls.filter(([command]) => command === 'financial_intelligence_query').length).toBeGreaterThan(intelligenceCallsBefore))
    await waitFor(() => expect(nativeInvoke.mock.calls.filter(([command]) => command === 'forecast_action_query').length).toBeGreaterThan(forecastCallsBefore))

    fireEvent.click(screen.getByRole('button', { name: '自動検出へ戻す' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('recurring_series_preference_delete', { input: { householdId: 'family', normalizedPayee: 'gym', expectedVersion: 5 } }))
  })

  it('keeps the previous recurring-series UI state when a decision command fails', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'financial_intelligence_query') return recurringIntelligenceResponse
      if (command === 'recurring_series_preferences_list') return recurringPreferences
      if (command === 'recurring_series_preference_upsert') throw new Error('stale preference version')
      return fallback(command, args)
    })
    render(<App />)
    await screen.findByText('生協')
    openFeature('カレンダー・レポート')
    fireEvent.click(await screen.findByRole('tab', { name: /分析・予測/ }))
    fireEvent.click(await screen.findByRole('tab', { name: /定期・異常/ }))

    expect(await screen.findByText('Netflix')).toBeInTheDocument()
    const intelligenceCallsBefore = nativeInvoke.mock.calls.filter(([command]) => command === 'financial_intelligence_query').length
    fireEvent.click(screen.getByRole('button', { name: '定期支出として確認' }))
    expect(await screen.findByText(/表示中の状態は変更していません/)).toBeInTheDocument()
    expect(screen.getByText('Netflix')).toBeInTheDocument()
    expect(screen.getByText('自動検出')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '定期支出として確認' })).toBeEnabled()
    expect(nativeInvoke.mock.calls.filter(([command]) => command === 'financial_intelligence_query')).toHaveLength(intelligenceCallsBefore)
  })

  it('reports canceled and failed transaction ledger Excel saves', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'transaction_ledger_xlsx_save' ? null : fallback(command, args))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('口座グループ・出力'))
    expect(await screen.findByRole('heading', { name: '台帳エクスポート' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取引台帳Excelを保存' }))
    expect(await screen.findByText('Excelエクスポートをキャンセルしました。')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'transaction_ledger_xlsx_save') throw new Error('save failed')
      return fallback(command, args)
    })
    fireEvent.click(screen.getByRole('button', { name: '取引台帳Excelを保存' }))
    expect(await screen.findByText('取引台帳Excelを書き出せませんでした。対象期間とグループを確認してください。')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '台帳エクスポート' })).toBeInTheDocument()
  })

  it('reports canceled and failed transaction ledger PDF saves', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'transaction_ledger_pdf_save' ? null : fallback(command, args))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('口座グループ・出力'))
    fireEvent.click(await screen.findByRole('button', { name: '取引台帳PDFを保存' }))
    expect(await screen.findByText('PDFエクスポートをキャンセルしました。')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'transaction_ledger_pdf_save') throw new Error('save failed')
      return fallback(command, args)
    })
    fireEvent.click(screen.getByRole('button', { name: '取引台帳PDFを保存' }))
    expect(await screen.findByText('取引台帳PDFを書き出せませんでした。対象期間とグループを確認してください。')).toBeInTheDocument()
  })

  it('reports canceled and failed monthly CSV, Excel, and PDF saves without changing the review', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'monthly_household_review_csv_save' ? null : fallback(command, args))
    render(<App />)
    await screen.findByText('生協')
    openFeature('カレンダー・レポート')
    fireEvent.click(await screen.findByRole('tab', { name: /月次・年次レビュー/ }))
    fireEvent.click(await screen.findByRole('button', { name: '月次CSVを保存' }))
    expect(await screen.findByText('月次CSVエクスポートをキャンセルしました。')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'monthly_household_review_csv_save') throw new Error('save failed')
      return fallback(command, args)
    })
    fireEvent.click(screen.getByRole('button', { name: '月次CSVを保存' }))
    expect(await screen.findByText('月次CSVを書き出せませんでした。対象月とスコープを確認してください。')).toBeInTheDocument()
    expect(screen.getByText('月次家計レビュー')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'monthly_household_review_xlsx_save' ? null : fallback(command, args))
    fireEvent.click(await screen.findByRole('button', { name: '月次Excelを保存' }))
    expect(await screen.findByText('月次Excelエクスポートをキャンセルしました。')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'monthly_household_review_xlsx_save') throw new Error('save failed')
      return fallback(command, args)
    })
    fireEvent.click(screen.getByRole('button', { name: '月次Excelを保存' }))
    expect(await screen.findByText('月次Excelを書き出せませんでした。対象月とスコープを確認してください。')).toBeInTheDocument()
    expect(screen.getByText('月次家計レビュー')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'monthly_household_review_pdf_save' ? null : fallback(command, args))
    fireEvent.click(screen.getByRole('button', { name: '月次PDFを保存' }))
    expect(await screen.findByText('月次PDFエクスポートをキャンセルしました。')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'monthly_household_review_pdf_save') throw new Error('save failed')
      return fallback(command, args)
    })
    fireEvent.click(screen.getByRole('button', { name: '月次PDFを保存' }))
    expect(await screen.findByText('月次PDFを書き出せませんでした。対象月とスコープを確認してください。')).toBeInTheDocument()
    expect(screen.getByText('月次家計レビュー')).toBeInTheDocument()
  })

  it('reports canceled and failed annual PDF saves without changing the review', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'annual_household_review_pdf_save' ? null : fallback(command, args))
    render(<App />)
    await screen.findByText('生協')
    openFeature('カレンダー・レポート')
    fireEvent.click(await screen.findByRole('tab', { name: /月次・年次レビュー/ }))
    fireEvent.click(await screen.findByRole('tab', { name: /^年次レビュー$/ }))
    fireEvent.click(await screen.findByRole('button', { name: '年次PDFを保存' }))
    expect(await screen.findByText('PDFエクスポートをキャンセルしました。')).toBeInTheDocument()
    expect(screen.getByText('年次家計レビュー')).toBeInTheDocument()

    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'annual_household_review_pdf_save') throw new Error('save failed')
      return fallback(command, args)
    })
    fireEvent.click(screen.getByRole('button', { name: '年次PDFを保存' }))
    expect(await screen.findByText('年次PDFを書き出せませんでした。対象年とスコープを確認してください。')).toBeInTheDocument()
    expect(screen.getByText('年次家計レビュー')).toBeInTheDocument()
  })

  it('re-queries the ledger when switching to cash basis', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    expect(await screen.findByText('生協')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '資金移動' }))

    expect(await screen.findByText('Rakuten Card')).toBeInTheDocument()
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ accountingBasis: 'CASH', householdId: 'family' })))
    expect(screen.getByText('現金流出 ¥204,987')).toBeInTheDocument()
  })

  it('switches households and persists the active local selection', async () => {
    accountGroupState.groups = [{
      id: 'daily', householdId: 'family', name: '生活費', groupKind: 'DAILY_SPENDING', sortOrder: 0,
      accountIds: ['family-bank'], createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z',
    }]
    desktop.listHouseholds.mockResolvedValue([
      { id: 'family', name: '田中家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' },
      { id: 'parents', name: '両親家', baseCurrency: 'JPY', createdAt: '2026-07-02T00:00:00Z' },
    ])
    render(<App />)
    await screen.findByText('生協')
    fireEvent.change(await screen.findByLabelText('口座スコープ'), { target: { value: 'daily' } })
    expect(localStorage.getItem('kakeflow.accountScope')).toContain('daily')

    fireEvent.change(screen.getByLabelText('世帯を切り替える'), { target: { value: 'parents' } })

    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'parents' })))
    expect(localStorage.getItem('kakeflow.activeHouseholdId')).toBe('parents')
    expect(localStorage.getItem('kakeflow.accountScope')).toBeNull()
    expect(screen.getByLabelText('口座スコープ')).toHaveValue('')
    expect(await screen.findByRole('heading', { name: '両親家の家計' })).toBeInTheDocument()
  })

  it('uses one persisted month for dashboard and ledger queries', async () => {
    render(<App />)
    await screen.findByText('生協')

    fireEvent.change(screen.getByLabelText('対象月'), { target: { value: '2026-06' } })

    await waitFor(() => expect(desktop.queryDashboard).toHaveBeenCalledWith(expect.objectContaining({ month: '2026-06' })))
    expect(localStorage.getItem('kakeflow.selectedMonth')).toBe('2026-06')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ fromDate: '2026-06-01', toDate: '2026-06-30' })))
  })

  it('paginates through more than one ledger page', async () => {
    desktop.queryTransactions.mockImplementation(async ({ page, pageSize }: { page: number; pageSize: number }) => ({
      items: [{ id: `transaction-${page}`, occurredOn: '2026-07-10', postedOn: null, transactionType: 'EXPENSE', payee: `店舗${page}`, description: null, amountJpy: 1000, status: 'POSTED', calculationTarget: true, attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null }],
      page, pageSize, totalItems: 26, totalPages: 2,
    }))
    render(<App />)
    await screen.findByText('店舗1')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))

    fireEvent.click(await screen.findByRole('button', { name: '次へ' }))

    expect(await screen.findByText('店舗2')).toBeInTheDocument()
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ page: 2, pageSize: 25 })))
  })

  it('reads the month and the amount out of a typed search', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    expect(screen.getAllByRole('search')).toHaveLength(1)

    const field = screen.getByLabelText('台帳を検索')
    fireEvent.change(field, { target: { value: '八百屋 2025年3月 5000円以上' } })
    fireEvent.submit(field)
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ search: '八百屋', fromDate: '2025-03-01', toDate: '2025-03-31', pageSize: 100 })))
    expect(field).toHaveValue('八百屋')

    fireEvent.click(await screen.findByRole('button', { name: /¥5,000 –/ }))
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenLastCalledWith(expect.objectContaining({ search: '八百屋', pageSize: 25 })))
  })

  it('searches the persisted ledger and posts a balanced manual transaction', async () => {
    desktop.listHouseholdMembers.mockResolvedValue([
      { id: 'taro', householdId: 'family', displayName: '太郎', relationshipLabel: '父', status: 'ACTIVE', sortOrder: 0, createdAt: '2026-07-01', updatedAt: '2026-07-01' },
      { id: 'hanako', householdId: 'family', displayName: '花子', relationshipLabel: '母', status: 'ACTIVE', sortOrder: 1, createdAt: '2026-07-01', updatedAt: '2026-07-01' },
    ])
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))

    fireEvent.change(screen.getByPlaceholderText('店舗、カテゴリー、口座を検索'), { target: { value: '八百屋' } })
    await waitFor(() => expect(desktop.queryTransactions).toHaveBeenCalledWith(expect.objectContaining({ search: '八百屋', page: 1 })))

    fireEvent.click(screen.getByRole('button', { name: '＋ 手入力取引' }))
    fireEvent.change(screen.getByLabelText('手動取引の支払先'), { target: { value: '八百屋' } })
    fireEvent.change(screen.getByLabelText('手動取引の金額'), { target: { value: '1500' } })
    fireEvent.change(screen.getByLabelText('手動取引の借方口座'), { target: { value: 'family-other-expense' } })
    fireEvent.change(screen.getByLabelText('手動取引の貸方口座'), { target: { value: 'family-bank' } })
    fireEvent.change(screen.getByLabelText('手動取引の家族内の帰属'), { target: { value: 'taro' } })
    fireEvent.change(screen.getByLabelText('手動取引の表示区分'), { target: { value: 'hanako' } })
    fireEvent.click(screen.getByRole('button', { name: '転記' }))

    await waitFor(() => expect(desktop.createManualTransaction).toHaveBeenCalledWith(expect.objectContaining({
      householdId: 'family', transactionType: 'EXPENSE', payee: '八百屋',
      attributionKind: 'MEMBER', attributedMemberId: 'taro', audienceVisibility: 'PERSONAL', audienceMemberId: 'hanako',
      entries: expect.arrayContaining([
        expect.objectContaining({ accountId: 'family-other-expense', side: 'DEBIT', amountJpy: 1500 }),
        expect.objectContaining({ accountId: 'family-bank', side: 'CREDIT', amountJpy: 1500 }),
      ]),
    })))
    expect(desktop.createManualTransaction.mock.calls.at(-1)?.[0]).not.toHaveProperty('calculationTarget')
    expect((await screen.findAllByText('手動取引を台帳に記録しました。')).length).toBeGreaterThanOrEqual(1)
  })

  it('marks excluded ledger rows without removing them from the ledger', async () => {
    desktop.queryTransactions.mockResolvedValue({
      items: [{ id: 'excluded', occurredOn: '2026-07-10', postedOn: null, transactionType: 'EXPENSE', payee: '除外店舗', description: null, amountJpy: 800, status: 'POSTED', calculationTarget: false, attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null }],
      page: 1, pageSize: 25, totalItems: 1, totalPages: 1,
    })
    render(<App />)
    await screen.findByRole('heading', { name: '田中家の家計' })
    fireEvent.click(screen.getByRole('button', { name: '取引' }))

    const row = (await screen.findByText('除外店舗')).closest('button')!
    expect(within(row).getByText('集計対象外')).toBeInTheDocument()
  })

  it('traps transaction-detail focus, closes with Escape, and restores the originating row', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    const trigger = (await screen.findByText('生協')).closest('button')!
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = await screen.findByRole('dialog', { name: '生協' })
    const heading = within(dialog).getByRole('heading', { name: '生協' })
    const close = within(dialog).getByRole('button', { name: '取引詳細を閉じる' })
    const save = within(dialog).getByRole('button', { name: '変更を保存' })
    // Focus moves in a passive effect, which can run just after the dialog appears in the DOM.
    await waitFor(() => expect(heading).toHaveFocus())

    fireEvent.keyDown(heading, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(save).toHaveFocus()
    fireEvent.keyDown(save, { key: 'Tab' })
    expect(close).toHaveFocus()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '生協' })).not.toBeInTheDocument())
    // The originating row gets focus back in the unmount cleanup, which can also trail the DOM removal.
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('keeps the transaction-detail modal open while a save is pending', async () => {
    let finishSave!: () => void
    desktop.updateTransaction.mockReturnValue(new Promise((resolve) => { finishSave = () => resolve(undefined) }))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    const trigger = (await screen.findByText('生協')).closest('button')!
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: '生協' })

    fireEvent.click(within(dialog).getByRole('button', { name: '変更を保存' }))
    await waitFor(() => expect(desktop.updateTransaction).toHaveBeenCalled())
    expect(within(dialog).getByRole('button', { name: '保存中…' })).toBeDisabled()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: '生協' })).toBeInTheDocument()

    await act(async () => finishSave())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '生協' })).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('drills into source evidence and saves balanced transaction corrections', async () => {
    desktop.listHouseholdMembers.mockResolvedValue([
      { id: 'taro', householdId: 'family', displayName: '太郎', relationshipLabel: '父', status: 'ACTIVE', sortOrder: 0, createdAt: '2026-07-01', updatedAt: '2026-07-01' },
      { id: 'retired', householdId: 'family', displayName: '次郎', relationshipLabel: null, status: 'ARCHIVED', sortOrder: 1, createdAt: '2026-07-01', updatedAt: '2026-07-02' },
    ])
    desktop.getTransactionDetail.mockResolvedValue({ ...(await desktop.getTransactionDetail()), attributionKind: 'MEMBER', attributedMemberId: 'retired', attributedMemberName: '次郎', audienceVisibility: 'PERSONAL', audienceMemberId: 'retired', audienceMemberName: '次郎' })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    const merchant = await screen.findByText('生協')
    fireEvent.click(merchant.closest('button')!)

    expect(await screen.findByText('card.csv')).toBeInTheDocument()
    expect(within(screen.getByLabelText('取引の家族内の帰属')).getByRole('option', { name: '次郎（アーカイブ済み）' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '個人・次郎（アーカイブ済み）' })).toBeInTheDocument()
    expect(screen.getByText(/行 2/)).toBeInTheDocument()
    const statementFields = await screen.findByRole('region', { name: 'カード明細情報' })
    expect(within(statementFields).getByText('原本の列名と値')).toBeInTheDocument()
    expect(within(statementFields).getByText('7月支払金額')).toBeInTheDocument()
    expect(within(statementFields).getByText('8月繰越残高')).toBeInTheDocument()
    expect(within(statementFields).getByText('新規サイン')).toBeInTheDocument()
    expect(within(statementFields).getByText('*')).toBeInTheDocument()
    const calculationTarget = screen.getByRole('checkbox', { name: /家計の集計に含める/ })
    expect(calculationTarget).toBeChecked()
    expect(screen.getByText(/台帳の仕訳は削除されず、口座・カード残高も変わりません/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /card.csv.*原本行を表示/ }))
    expect(await screen.findByText(/"merchant": "生協"/)).toBeInTheDocument()
    expect(desktop.listTransactionSourceRecords).toHaveBeenCalledWith('family', 'purchase')
    fireEvent.change(screen.getByLabelText('card.csvの原本表示区分'), { target: { value: 'taro' } })
    fireEvent.click(screen.getByRole('button', { name: 'card.csvの原本区分を保存' }))
    await waitFor(() => expect(desktop.updateSourceDocumentAudience).toHaveBeenCalledWith({ householdId: 'family', sourceDocumentId: 'document', audienceVisibility: 'PERSONAL', audienceMemberId: 'taro' }))
    expect(await screen.findByText(/リンク先取引の帰属・表示区分は変更していません/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('取引の家族内の帰属'), { target: { value: 'taro' } })
    fireEvent.change(screen.getByLabelText('取引の表示区分'), { target: { value: 'SHARED' } })
    fireEvent.change(screen.getByDisplayValue('食料品'), { target: { value: '週末の食料品' } })
    fireEvent.click(calculationTarget)
    fireEvent.click(screen.getByRole('button', { name: '変更を保存' }))

    await waitFor(() => expect(desktop.updateTransaction).toHaveBeenCalledWith(expect.objectContaining({
      householdId: 'family', transactionId: 'purchase', description: '週末の食料品',
      calculationTarget: false,
      attributionKind: 'MEMBER', attributedMemberId: 'taro', audienceVisibility: 'SHARED', audienceMemberId: null,
      entries: expect.arrayContaining([expect.objectContaining({ accountId: 'family-other-expense', side: 'DEBIT', amountJpy: 120000 }), expect.objectContaining({ accountId: 'family-card', side: 'CREDIT', amountJpy: 120000 })]),
    })))
    expect(await screen.findByText('取引と仕訳を更新しました。')).toBeInTheDocument()
  })

  it('hydrates a durable folder item in the background without exposing its absolute path or posting it', async () => {
    desktop.listWatchedFolders.mockResolvedValue([{ id: 'folder', householdId: 'family', label: '家計簿 Inbox', displayName: 'KakeFlow', sourceType: 'LOCAL_FOLDER', provider: 'LOCAL', isEnabled: true, createdAt: '2026-07-12T00:00:00Z' }])
    desktop.scanWatchedFolder.mockResolvedValue({ watchedFolderId: 'folder', files: [{ relativePath: 'PayPay/history.csv', fileName: 'history.csv', mediaType: 'text/csv', byteSize: 3, modifiedUnixMs: 1000 }] })
    desktop.readWatchedFile.mockResolvedValue({ relativePath: 'PayPay/history.csv', fileName: 'history.csv', mediaType: 'text/csv', byteSize: 3, modifiedUnixMs: 1000, fileBytes: [97, 44, 98] })
    const discovered = { id: 'inbox-1', householdId: 'family', watchedFolderId: 'folder', watchedFolderLabel: '家計簿 Inbox', sourceType: 'LOCAL_FOLDER', provider: 'LOCAL', relativePath: 'PayPay/history.csv', fileName: 'history.csv', mediaType: 'text/csv', byteSize: 3, modifiedUnixMs: 1000, fingerprint: 'fingerprint', state: 'DISCOVERED', attemptCount: 0, importRunId: null, lastErrorCode: null, discoveredAt: '2026-07-12T00:00:00Z', updatedAt: '2026-07-12T00:00:00Z' }
    desktop.listWatchedFileInbox.mockResolvedValue([discovered])
    desktop.countWatchedFileInbox.mockResolvedValue({ discovered: 1, processing: 0, ready: 0, needsMapping: 0, staged: 0, failed: 0, ignored: 0, removed: 0, actionable: 1, total: 1 })
    desktop.claimWatchedFileInboxItems.mockResolvedValue({ leaseToken: 'lease', leaseExpiresAt: '2026-07-12T00:05:00Z', items: [{ ...discovered, state: 'PROCESSING', attemptCount: 1 }] })
    desktop.markWatchedFileInboxNeedsMapping.mockResolvedValue({ ...discovered, state: 'NEEDS_MAPPING', attemptCount: 1 })
    render(<App />)
    await screen.findByText('生協')
    await waitFor(() => expect(desktop.readWatchedFile).toHaveBeenCalledWith('family', 'folder', 'PayPay/history.csv'))
    await waitFor(() => expect(desktop.markWatchedFileInboxNeedsMapping).toHaveBeenCalledWith('family', 'inbox-1', 'lease'))
    expect(desktop.startImport).not.toHaveBeenCalled()
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'インポート（1件の確認対象）' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    expect(await screen.findByText('history.csv')).toBeInTheDocument()
    expect(screen.queryByText(/Users|Documents|C:\\/)).not.toBeInTheDocument()
  })

  it('hydrates a watched EML with immutable source bytes and attachment lineage without auto-posting', async () => {
    const csv = '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分\n2026/07/27,ラクテンカードサービス,,204987,,100000,,,出'
    const boundary = 'watched-email-boundary'
    const source = [
      'From: bank@example.test', 'To: family@example.test', 'Subject: statement', 'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`,
      'Content-Type: text/csv; name="bank.csv"', 'Content-Disposition: attachment; filename="bank.csv"',
      'Content-Transfer-Encoding: base64', '', Buffer.from(csv).toString('base64'), `--${boundary}--`, '',
    ].join('\r\n')
    const bytes = Array.from(new TextEncoder().encode(source))
    const discovered = {
      id: 'email-inbox-1', householdId: 'family', watchedFolderId: 'folder', watchedFolderLabel: 'Mail Drop',
      sourceType: 'LOCAL_FOLDER', provider: 'LOCAL', relativePath: 'Mail/statement.eml', fileName: 'statement.eml',
      mediaType: 'message/rfc822', byteSize: bytes.length, modifiedUnixMs: 1000, fingerprint: 'email-fingerprint',
      state: 'DISCOVERED', attemptCount: 0, importRunId: null, lastErrorCode: null,
      discoveredAt: '2026-07-15T00:00:00Z', updatedAt: '2026-07-15T00:00:00Z',
    } as const
    desktop.listWatchedFileInbox.mockResolvedValue([discovered])
    desktop.countWatchedFileInbox.mockResolvedValue({ discovered: 1, processing: 0, ready: 0, needsMapping: 0, staged: 0, failed: 0, ignored: 0, removed: 0, actionable: 1, total: 1 })
    desktop.claimWatchedFileInboxItems.mockImplementation(async () => ({
      leaseToken: 'email-lease', leaseExpiresAt: '2026-07-15T00:05:00Z',
      items: [{ ...discovered, state: 'PROCESSING' as const, attemptCount: 1 }],
    }))
    desktop.readWatchedFile.mockResolvedValue({
      relativePath: discovered.relativePath, fileName: discovered.fileName, mediaType: discovered.mediaType,
      byteSize: discovered.byteSize, modifiedUnixMs: discovered.modifiedUnixMs, fileBytes: bytes,
    })
    desktop.markWatchedFileInboxReady.mockResolvedValue({ ...discovered, state: 'READY', attemptCount: 1 })
    desktop.previewImport.mockResolvedValue({
      summary: { runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
      source: { sourceType: 'LOCAL_FOLDER', originalFilename: 'statement.eml', mediaType: 'message/rfc822', byteSize: bytes.length, sha256: 'hash', audienceVisibility: 'SHARED', audienceMemberId: null },
      expectedConnectorBinding: null,
      candidates: [{ id: 'candidate-1', accountId: 'family-bank', occurredOn: '2026-07-27', postedOn: null, amountJpy: 204987, direction: 'OUT', descriptionRaw: 'ラクテンカードサービス', merchantRaw: 'ラクテンカードサービス', externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] }],
    })

    render(<App />)
    await screen.findByText('生協')
    await waitFor(() => expect(desktop.markWatchedFileInboxReady).toHaveBeenCalledWith('family', 'email-inbox-1', 'email-lease'))
    expect(desktop.startImport).not.toHaveBeenCalled()
    expect(desktop.commitImport).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'インポート（1件の確認対象）' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    expect((await screen.findAllByText('statement.eml')).length).toBeGreaterThan(0)
    expect(screen.getByText(/添付 bank.csv/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('statement.emlの取込先銀行口座'), { target: { value: 'family-bank' } })
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledTimes(1))
    const [request, storedBytes] = desktop.startImport.mock.calls[0]
    expect(request).toMatchObject({ sourceType: 'LOCAL_FOLDER', originalFilename: 'statement.eml', mediaType: 'message/rfc822' })
    expect(Array.from(storedBytes as Uint8Array)).toEqual(bytes)
    expect(JSON.parse(request.records[0].payloadJson)).toMatchObject({ sourcePart: 'bank.csv', sourceRow: 2 })
    expect(desktop.commitImport).not.toHaveBeenCalled()
  })

  it('keeps an unavailable iCloud file retryable with its durable failure code', async () => {
    const discovered = { id: 'icloud-inbox-1', householdId: 'family', watchedFolderId: 'icloud-folder', watchedFolderLabel: 'iCloud Drive Inbox', sourceType: 'ICLOUD_PICKER', provider: 'ICLOUD', relativePath: 'Receipts/placeholder.jpg', fileName: 'placeholder.jpg', mediaType: 'image/jpeg', byteSize: 42, modifiedUnixMs: 1000, fingerprint: 'fingerprint', state: 'DISCOVERED', attemptCount: 0, importRunId: null, lastErrorCode: null, discoveredAt: '2026-07-15T00:00:00Z', updatedAt: '2026-07-15T00:00:00Z' }
    desktop.listWatchedFileInbox.mockResolvedValue([discovered])
    desktop.countWatchedFileInbox.mockResolvedValue({ discovered: 1, processing: 0, ready: 0, needsMapping: 0, staged: 0, failed: 0, ignored: 0, removed: 0, actionable: 1, total: 1 })
    desktop.claimWatchedFileInboxItems.mockResolvedValue({ leaseToken: 'lease', leaseExpiresAt: '2026-07-15T00:05:00Z', items: [{ ...discovered, state: 'PROCESSING', attemptCount: 1 }] })
    desktop.readWatchedFile.mockRejectedValue(new PlatformIpcError('CLOUD_FILE_UNAVAILABLE', 'watched_folder_file_read'))
    desktop.markWatchedFileInboxFailed.mockResolvedValue({ ...discovered, state: 'FAILED', attemptCount: 1, lastErrorCode: 'CLOUD_FILE_UNAVAILABLE' })

    render(<App />)
    await screen.findByText('生協')

    await waitFor(() => expect(desktop.markWatchedFileInboxFailed).toHaveBeenCalledWith('family', 'icloud-inbox-1', 'lease', 'CLOUD_FILE_UNAVAILABLE'))
    expect(desktop.startImport).not.toHaveBeenCalled()
    expect(desktop.commitImport).not.toHaveBeenCalled()
  })

  it('connects a locally synced iCloud Drive folder with progress and provider provenance', async () => {
    const selected = { id: 'icloud-folder', householdId: 'family', label: 'iCloud Drive Inbox', displayName: '家計簿', sourceType: 'ICLOUD_PICKER', provider: 'ICLOUD', isEnabled: true, createdAt: '2026-07-15T00:00:00Z' }
    let resolveSelection!: (folder: typeof selected) => void
    desktop.selectIcloudFolder.mockReturnValue(new Promise((resolve) => { resolveSelection = resolve }))
    desktop.scanWatchedFolder.mockResolvedValue({ watchedFolderId: 'icloud-folder', files: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('コネクタ'))
    const connect = await screen.findByRole('button', { name: 'iCloud Drive を接続' })
    fireEvent.click(connect)
    expect(await screen.findByRole('button', { name: 'iCloud Drive を接続中…' })).toBeDisabled()
    resolveSelection(selected)
    await waitFor(() => expect(desktop.selectIcloudFolder).toHaveBeenCalledWith('family', 'iCloud Drive Inbox'))
    await waitFor(() => expect(desktop.scanWatchedFolder).toHaveBeenCalledWith('family', 'icloud-folder'))
    expect(await screen.findByText(/永続 Inbox に接続しました/)).toBeInTheDocument()
    expect(screen.getByText(/iCloud Drive ・ 家計簿/)).toBeInTheDocument()
    expect(screen.getByText(/Apple API への直接接続ではありません/)).toBeInTheDocument()
    expect(screen.queryByText(/Mobile Documents|Users|Documents|C:\\/)).not.toBeInTheDocument()
  })

  it('reports iCloud Drive picker cancellation without registering or scanning a folder', async () => {
    desktop.selectIcloudFolder.mockResolvedValue(null)
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('コネクタ'))
    fireEvent.click(await screen.findByRole('button', { name: 'iCloud Drive を接続' }))
    expect(await screen.findByText('iCloud Drive フォルダーの接続をキャンセルしました。')).toBeInTheDocument()
    expect(desktop.scanWatchedFolder).not.toHaveBeenCalled()
  })

  it('shows actionable macOS and Windows guidance when iCloud Drive connection fails', async () => {
    desktop.selectIcloudFolder.mockRejectedValue(new Error('private native path'))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByText('コネクタ'))
    fireEvent.click(await screen.findByRole('button', { name: 'iCloud Drive を接続' }))
    expect(await screen.findByText(/macOS または Windows の iCloud Drive がローカルに同期済みか確認/)).toBeInTheDocument()
    expect(screen.queryByText('private native path')).not.toBeInTheDocument()
  })

  it('recovers a manually staged review after restart and commits it exactly once', async () => {
    const pending = { householdId: 'family', runs: [{ runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', adapterId: 'japanese-bank-ledger-v1', adapterVersion: '1', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 }] }
    desktop.listPendingReviews.mockResolvedValueOnce(pending).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByText('復元済み')).toBeInTheDocument()
    expect(screen.getByText(/再起動後に復元/)).toBeInTheDocument()
    expect(desktop.previewImport).toHaveBeenCalledWith('run-1')
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'STOREを承認' }))
    const commitButton = screen.getByRole('button', { name: '承認済みを台帳へ反映' })
    fireEvent.click(commitButton)
    fireEvent.click(commitButton)

    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByText('復元済み')).not.toBeInTheDocument())
    expect(await screen.findByText('1件の取引を台帳へ反映しました。')).toBeInTheDocument()
  })

  function manyReviews(perFile: number) {
    const runs = ['one', 'two'].map((suffix) => ({ runId: `run-${suffix}`, documentId: `document-${suffix}`, status: 'REVIEW_REQUIRED', adapterId: 'japanese-bank-ledger-v1', adapterVersion: '1', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: `${suffix}.csv`, mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: perFile, candidateCount: perFile }))
    desktop.listPendingReviews.mockResolvedValueOnce({ householdId: 'family', runs }).mockResolvedValue({ householdId: 'family', runs: [] })
    const base = desktop.previewImport.getMockImplementation()!
    desktop.previewImport.mockImplementation(async (runId: string) => {
      const loaded = await base(runId) as ImportPreviewDto
      return { ...loaded, summary: { ...loaded.summary, runId }, source: { ...loaded.source, originalFilename: `${runId.slice(4)}.csv` },
        candidates: Array.from({ length: perFile }, (_, index) => ({ ...loaded.candidates[0], id: `${runId}-${index}`, merchantRaw: `${runId} ${index}` })) }
    })
  }

  it('folds large reviews, and approves and posts every file from one toolbar', async () => {
    manyReviews(60)
    desktop.commitImport.mockImplementation(async (runId: string, decisions: readonly unknown[]) => ({ runId, postedCount: decisions.length }))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const toolbar = await screen.findByRole('region', { name: 'まとめて確認' })
    expect(screen.queryByRole('checkbox', { name: 'run-one 0を承認' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'one.csv — 明細を開く' }))
    expect(screen.getByRole('checkbox', { name: 'run-one 49を承認' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'run-one 50を承認' })).not.toBeInTheDocument()

    expect(within(toolbar).getByRole('button', { name: /承認済みファイルを台帳へ反映/ })).toBeDisabled()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'すべてのファイルを承認' }))
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(within(toolbar).getByRole('button', { name: '承認済みファイルを台帳へ反映 (2)' }))
    expect(await screen.findByText('120件の取引を台帳へ反映しました。')).toBeInTheDocument()
    expect(desktop.commitImport.mock.calls.map(([runId, decisions]) => [runId, decisions.length])).toEqual([['run-one', 60], ['run-two', 60]])
  })

  it('stops posting at the first file that fails', async () => {
    manyReviews(60)
    desktop.commitImport.mockRejectedValue(new Error('stale'))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const toolbar = await screen.findByRole('region', { name: 'まとめて確認' })
    fireEvent.click(within(toolbar).getByRole('button', { name: 'すべてのファイルを承認' }))
    fireEvent.click(within(toolbar).getByRole('button', { name: '承認済みファイルを台帳へ反映 (2)' }))
    expect(await screen.findByText('一部のファイルを反映できませんでした。残りは確認待ちのままです。')).toBeInTheDocument()
    expect(desktop.commitImport).toHaveBeenCalledTimes(1)
  })

  it('recovers receipt item evidence and commits an exact three-entry split', async () => {
    const receiptReview = {
      merchant: '生協', occurredOn: '2026-07-12', totalAmountJpy: 1200,
      items: [
        { description: '牛乳', quantity: 2, amountJpy: 400, taxRatePercent: 8, confidenceBps: 9400, provenance: { lineNumber: 3, regionIndexes: [0], method: 'TEXT_PATTERN' } },
        { description: '洗剤', quantity: 1, amountJpy: 800, taxRatePercent: 10, confidenceBps: 9200, provenance: { lineNumber: 4, regionIndexes: [1], method: 'TEXT_PATTERN' } },
      ],
      taxes: [{ ratePercent: 8, taxAmountJpy: 30, taxableAmountJpy: 370, confidenceBps: 9000, provenance: { lineNumber: 5, regionIndexes: [2], method: 'TEXT_PATTERN' } }],
      couponAmountJpy: null, pointsUsedJpy: null, couponEvidence: [], pointsUsedEvidence: [], subtotalJpy: 1200, changeJpy: null, paymentMethod: 'カード', taxMode: 'INCLUDED',
      reconciliation: { status: 'EXACT', itemTotalJpy: 1200, totalAmountJpy: 1200, deltaJpy: 0 }, provenance: { sourceRecordId: 'record', sourceRowNumber: 1, documentPageNumber: 1 },
    }
    desktop.listPendingReviews.mockResolvedValueOnce({ householdId: 'family', runs: [{ runId: 'receipt-run', documentId: 'receipt-document', status: 'REVIEW_REQUIRED', adapterId: 'receipt-image-ocr-v2', adapterVersion: '2', startedAt: '2026-07-13T00:00:00Z', sourceType: 'CAMERA_SCAN', originalFilename: 'receipt.png', mediaType: 'image/png', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW' }] }).mockResolvedValue({ householdId: 'family', runs: [] })
    desktop.previewImport.mockResolvedValueOnce({
      summary: { runId: 'receipt-run', documentId: 'receipt-document', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
      source: { sourceType: 'CAMERA_SCAN', originalFilename: 'receipt.png', mediaType: 'image/png', byteSize: 42, sha256: 'receipt-hash', audienceVisibility: 'SHARED', audienceMemberId: null },
      expectedConnectorBinding: null,
      candidates: [{ id: 'receipt-candidate', accountId: 'family-card', occurredOn: '2026-07-12', postedOn: null, amountJpy: 1200, direction: 'OUT', descriptionRaw: '生協', merchantRaw: '生協', externalTransactionId: null, externalSource: null, externalFactHash: null, calculationTarget: true, suggestedTransactionType: null, institutionRaw: null, categoryMajorRaw: null, categoryMinorRaw: null, memoRaw: null, extractionConfidenceBps: 9300, normalizationConfidenceBps: 9300, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [], receiptReview }],
    })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    fireEvent.click(await screen.findByRole('button', { name: '品目から分割' }))
    fireEvent.click(screen.getByRole('checkbox', { name: '生協を承認' }))
    fireEvent.click(screen.getByRole('button', { name: '承認済みを台帳へ反映' }))

    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledWith('receipt-run', [expect.objectContaining({
      candidateId: 'receipt-candidate', transactionType: 'CARD_PURCHASE', entries: [
        expect.objectContaining({ side: 'DEBIT', amountJpy: 400 }),
        expect.objectContaining({ side: 'DEBIT', amountJpy: 800 }),
        expect.objectContaining({ side: 'CREDIT', accountId: 'family-card', amountJpy: 1200 }),
      ],
    })], null))
  })

  it('keeps a delta receipt manual and blocks commit while its edited journal is invalid', async () => {
    desktop.listPendingReviews.mockResolvedValueOnce({ householdId: 'family', runs: [{ runId: 'delta-run', documentId: 'delta-document', status: 'REVIEW_REQUIRED', adapterId: 'receipt-text-v2', adapterVersion: '2', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'delta.txt', mediaType: 'text/plain', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW' }] }).mockResolvedValue({ householdId: 'family', runs: [] })
    desktop.previewImport.mockResolvedValueOnce({
      summary: { runId: 'delta-run', documentId: 'delta-document', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'delta.txt', mediaType: 'text/plain', byteSize: 42, sha256: 'delta-hash', audienceVisibility: 'SHARED', audienceMemberId: null },
      expectedConnectorBinding: null,
      candidates: [{ id: 'delta-candidate', accountId: 'family-card', occurredOn: '2026-07-12', postedOn: null, amountJpy: 1200, direction: 'OUT', descriptionRaw: 'STORE', merchantRaw: 'STORE', externalTransactionId: null, externalSource: null, externalFactHash: null, calculationTarget: true, suggestedTransactionType: null, institutionRaw: null, categoryMajorRaw: null, categoryMinorRaw: null, memoRaw: null, extractionConfidenceBps: 9000, normalizationConfidenceBps: 9000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [], receiptReview: { merchant: 'STORE', occurredOn: '2026-07-12', totalAmountJpy: 1200, items: [{ description: '読取品目', quantity: 1, amountJpy: 1100, taxRatePercent: null, confidenceBps: 8000, provenance: { lineNumber: 2, regionIndexes: [], method: 'TEXT_PATTERN' } }], taxes: [], couponAmountJpy: null, pointsUsedJpy: null, couponEvidence: [], pointsUsedEvidence: [], subtotalJpy: null, changeJpy: null, paymentMethod: null, taxMode: null, reconciliation: { status: 'DELTA', itemTotalJpy: 1100, totalAmountJpy: 1200, deltaJpy: -100 }, provenance: { sourceRecordId: 'record', sourceRowNumber: 1, documentPageNumber: null } } }],
    })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByText(/差があるため自動配分しません/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '品目から分割' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '仕訳行を追加' }))
    expect(screen.getByRole('checkbox', { name: 'STOREを承認' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '承認済みを台帳へ反映' })).toBeDisabled()
    expect(desktop.commitImport).not.toHaveBeenCalled()
  })

  it('recovers and finalizes a zero-candidate source run without inventing a transaction', async () => {
    desktop.listPendingReviews.mockResolvedValueOnce({ householdId: 'family', runs: [{ runId: 'run-zero', documentId: 'document-zero', status: 'REVIEW_REQUIRED', adapterId: 'securities-asset-snapshot-v1', adapterVersion: '1', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'assetbalance.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 3, candidateCount: 0, completionState: 'SOURCE_READY' }] }).mockResolvedValue({ householdId: 'family', runs: [] })
    desktop.previewImport.mockResolvedValueOnce({
      summary: { runId: 'run-zero', documentId: 'document-zero', status: 'REVIEW_REQUIRED', recordCount: 3, candidateCount: 0, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'assetbalance.csv', mediaType: 'text/csv', byteSize: 42, sha256: 'hash-zero', audienceVisibility: 'SHARED', audienceMemberId: null },
      expectedConnectorBinding: null,
      candidates: [],
    })
    desktop.commitImport.mockResolvedValueOnce({ runId: 'run-zero', postedCount: 0 })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByText('台帳候補のない原本処理です。内容を確認して完了するか、取り消してください。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '原本処理を完了' }))
    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledWith('run-zero', [], null))
    expect(await screen.findByText('取引を追加せず原本処理を完了しました。')).toBeInTheDocument()
  })

  it('never finalizes an interrupted investment import before its domain data is stored', async () => {
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: [{ runId: 'run-resume', documentId: 'document-resume', status: 'REVIEW_REQUIRED', adapterId: 'securities-asset-snapshot-v1', adapterVersion: '1', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'assetbalance-interrupted.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 3, candidateCount: 0, completionState: 'SOURCE_RESUME_REQUIRED' }] })
    desktop.previewImport.mockResolvedValueOnce({
      summary: { runId: 'run-resume', documentId: 'document-resume', status: 'REVIEW_REQUIRED', recordCount: 3, candidateCount: 0, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'assetbalance-interrupted.csv', mediaType: 'text/csv', byteSize: 42, sha256: 'hash-resume', audienceVisibility: 'SHARED', audienceMemberId: null },
      expectedConnectorBinding: null,
      candidates: [],
    })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('専用データの保存が完了する前に中断されました')
    expect(screen.queryByRole('button', { name: '原本処理を完了' })).not.toBeInTheDocument()
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '取り消して再取込' }))
    await waitFor(() => expect(desktop.rollbackImport).toHaveBeenCalledWith('run-resume'))
    expect(desktop.commitImport).not.toHaveBeenCalled()
  })

  it('keeps successful previews when another pending run fails to preview', async () => {
    const runs = [
      { runId: 'run-good', documentId: 'document-good', status: 'REVIEW_REQUIRED', adapterId: 'japanese-bank-ledger-v1', adapterVersion: '1', startedAt: '2026-07-13T00:01:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'good.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 },
      { runId: 'run-raced', documentId: 'document-raced', status: 'REVIEW_REQUIRED', adapterId: null, adapterVersion: null, startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'raced.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 },
    ]
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs })
    desktop.previewImport.mockImplementation(async (runId: string) => {
      if (runId === 'run-raced') throw new Error('already posted')
      return {
        summary: { runId: 'run-good', documentId: 'document-good', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
        source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'good.csv', mediaType: 'text/csv', byteSize: 42, sha256: 'hash-good', audienceVisibility: 'SHARED', audienceMemberId: null },
        candidates: [{ id: 'candidate-good', accountId: 'family-bank', occurredOn: '2026-07-12', postedOn: null, amountJpy: 1200, direction: 'OUT', descriptionRaw: 'GOOD', merchantRaw: 'GOOD', externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] }],
      }
    })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByText('good.csv')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('1件の確認待ちを復元できませんでした')
    expect(screen.queryByText('raced.csv')).not.toBeInTheDocument()
  })

  it('keeps a recovered run removable when its source account no longer exists', async () => {
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: [{ runId: 'run-missing', documentId: 'document-missing', status: 'REVIEW_REQUIRED', adapterId: 'japanese-bank-ledger-v1', adapterVersion: '1', startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'archived-account.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 }] })
    desktop.previewImport.mockResolvedValueOnce({
      summary: { runId: 'run-missing', documentId: 'document-missing', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'archived-account.csv', mediaType: 'text/csv', byteSize: 42, sha256: 'hash-missing', audienceVisibility: 'SHARED', audienceMemberId: null },
      candidates: [{ id: 'candidate-missing', accountId: 'archived-bank', occurredOn: '2026-07-12', postedOn: null, amountJpy: 1200, direction: 'OUT', descriptionRaw: 'STORE', merchantRaw: 'STORE', externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] }],
    })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('取込先または相手勘定が見つかりません')
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '取り消す' }))
    await waitFor(() => expect(desktop.rollbackImport).toHaveBeenCalledWith('run-missing'))
  })

  it('rolls back a recovered manual review without posting it', async () => {
    desktop.listPendingReviews.mockResolvedValueOnce({ householdId: 'family', runs: [{ runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', adapterId: null, adapterVersion: null, startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 }] }).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    expect(await screen.findByText('復元済み')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取り消す' }))

    await waitFor(() => expect(desktop.rollbackImport).toHaveBeenCalledWith('run-1'))
    expect(desktop.commitImport).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText('復元済み')).not.toBeInTheDocument())
  })

  it('keeps a recovered review on list failure and retries without a false empty state', async () => {
    const pending = { householdId: 'family', runs: [{ runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', adapterId: null, adapterVersion: null, startedAt: '2026-07-13T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: null, recordCount: 1, candidateCount: 1 }] }
    desktop.listPendingReviews.mockResolvedValueOnce(pending).mockRejectedValueOnce(new Error('temporary')).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    expect(await screen.findByText('復元済み')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '確認待ちを更新' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('確認待ちのインポートを復元できませんでした')
    expect(screen.getByText('復元済み')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '再試行' }))
    await waitFor(() => expect(desktop.listPendingReviews).toHaveBeenCalledTimes(3))
  })

  it('rehydrates a staged folder review whenever Import Inbox remounts and never auto-posts it', async () => {
    const stagedItem = { id: 'inbox-staged', householdId: 'family', watchedFolderId: 'folder', watchedFolderLabel: '家計簿 Inbox', sourceType: 'LOCAL_FOLDER', provider: 'LOCAL', relativePath: 'bank.csv', fileName: 'bank.csv', mediaType: 'text/csv', byteSize: 42, modifiedUnixMs: 1000, fingerprint: 'fingerprint', state: 'STAGED', attemptCount: 2, importRunId: 'run-1', lastErrorCode: null, discoveredAt: '2026-07-12T00:00:00Z', updatedAt: '2026-07-12T00:02:00Z' }
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: [{ runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', adapterId: 'japanese-bank-ledger-v1', adapterVersion: '1', startedAt: '2026-07-12T00:01:00Z', sourceType: 'LOCAL_FOLDER', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 42, sourceModifiedAt: '2026-07-12T00:00:01Z', recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW' }] })
    desktop.listWatchedFileInbox.mockResolvedValue([stagedItem])
    desktop.countWatchedFileInbox.mockResolvedValue({ discovered: 0, processing: 0, ready: 0, needsMapping: 0, staged: 1, failed: 0, ignored: 0, removed: 0, actionable: 0, total: 1 })
    desktop.retryWatchedFileInboxItem.mockResolvedValue(undefined)
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    expect(await screen.findByRole('button', { name: '承認済みを台帳へ反映' })).toBeDisabled()
    expect(screen.getAllByRole('button', { name: '承認済みを台帳へ反映' })).toHaveLength(1)
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'ホーム' }))
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    expect(await screen.findByRole('button', { name: '承認済みを台帳へ反映' })).toBeDisabled()
    expect(screen.getAllByRole('button', { name: '承認済みを台帳へ反映' })).toHaveLength(1)
    await waitFor(() => expect(desktop.previewImport.mock.calls.filter(([runId]) => runId === 'run-1').length).toBeGreaterThanOrEqual(2))
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '取り消す' }))
    await waitFor(() => expect(desktop.rollbackImport).toHaveBeenCalledWith('run-1'))
    await waitFor(() => expect(desktop.retryWatchedFileInboxItem).toHaveBeenCalledWith('family', 'inbox-staged'))
  })

  it('keeps auto-preview off while still exposing an app-wide actionable Inbox badge', async () => {
    localStorage.setItem('kakeflow.folder-auto-scan', 'off')
    const discovered = { id: 'inbox-off', householdId: 'family', watchedFolderId: 'folder', watchedFolderLabel: 'Inbox', sourceType: 'LOCAL_FOLDER', provider: 'LOCAL', relativePath: 'bank.csv', fileName: 'bank.csv', mediaType: 'text/csv', byteSize: 42, modifiedUnixMs: 1000, fingerprint: 'fingerprint', state: 'DISCOVERED', attemptCount: 0, importRunId: null, lastErrorCode: null, discoveredAt: '2026-07-12T00:00:00Z', updatedAt: '2026-07-12T00:00:00Z' }
    desktop.listWatchedFileInbox.mockResolvedValue([discovered])
    desktop.countWatchedFileInbox.mockResolvedValue({ discovered: 1, processing: 0, ready: 0, needsMapping: 0, staged: 0, failed: 0, ignored: 0, removed: 0, actionable: 1, total: 1 })
    render(<App />)
    await screen.findByText('生協')
    expect(await screen.findByRole('button', { name: 'インポート（1件の確認対象）' })).toBeInTheDocument()
    expect(desktop.claimWatchedFileInboxItems).not.toHaveBeenCalled()
    expect(desktop.readWatchedFile).not.toHaveBeenCalled()
  })

  it('never marks a canonical import failed when only the STAGED acknowledgement fails', async () => {
    localStorage.setItem('kakeflow.folder-auto-scan', 'off')
    const csv = '日付,摘要,支払い金額,預かり金額,差引残高\n2026/07/12,STORE,1200,,10000'
    const bytes = [...new TextEncoder().encode(csv)]
    const ready = { id: 'inbox-ready', householdId: 'family', watchedFolderId: 'folder', watchedFolderLabel: 'Inbox', sourceType: 'LOCAL_FOLDER', provider: 'LOCAL', relativePath: 'bank.csv', fileName: 'bank.csv', mediaType: 'text/csv', byteSize: bytes.length, modifiedUnixMs: 1000, fingerprint: 'fingerprint', state: 'READY', attemptCount: 1, importRunId: null, lastErrorCode: null, discoveredAt: '2026-07-12T00:00:00Z', updatedAt: '2026-07-12T00:01:00Z' }
    desktop.listWatchedFileInbox.mockResolvedValue([ready])
    desktop.countWatchedFileInbox.mockResolvedValue({ discovered: 0, processing: 0, ready: 1, needsMapping: 0, staged: 0, failed: 0, ignored: 0, removed: 0, actionable: 1, total: 1 })
    desktop.claimWatchedFileInboxItems.mockImplementation(async () => ({ leaseToken: 'lease', leaseExpiresAt: '2026-07-12T00:05:00Z', items: [{ ...ready, state: 'PROCESSING', attemptCount: 2 }] }))
    desktop.readWatchedFile.mockResolvedValue({ relativePath: ready.relativePath, fileName: ready.fileName, mediaType: ready.mediaType, byteSize: ready.byteSize, modifiedUnixMs: ready.modifiedUnixMs, fileBytes: bytes })
    desktop.markWatchedFileInboxReady.mockResolvedValue(ready)
    desktop.markWatchedFileInboxStaged.mockRejectedValue(new Error('ack failed'))
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(await screen.findByRole('button', { name: 'インポート（1件の確認対象）' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'コネクタ' }))
    fireEvent.click(await screen.findByRole('button', { name: '更新' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'ローカル' }))
    fireEvent.change(await screen.findByLabelText('bank.csvの取込先銀行口座'), { target: { value: 'family-bank' } })
    fireEvent.click(await screen.findByRole('button', { name: '取込開始' }))
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalled())
    await waitFor(() => expect(desktop.markWatchedFileInboxStaged).toHaveBeenCalledWith('family', 'inbox-ready', 'lease', 'run-1'))
    expect(desktop.markWatchedFileInboxFailed).not.toHaveBeenCalled()
  })

  it('shows cumulative card payments and explicitly confirms one eligible payment', async () => {
    const partial = {
      id: 'statement-1', cardAccountId: 'family-rakuten-card', cardName: 'Rakuten Card', maskedIdentifier: '•••• 8106',
      periodStart: '2026-06-01', periodEnd: '2026-06-30', paymentDueOn: null,
      statementAmountJpy: 204_987, detailAmountJpy: 204_987, lineCount: 15,
      paymentId: 'payment-1', bankTransactionId: 'bank-payment-1', paymentAmountJpy: 100_000,
      paymentOn: '2026-07-20', matchScoreBps: 9000, reconciliationStatus: 'PARTIALLY_RECONCILED',
      paidAmountJpy: 100_000, outstandingAmountJpy: 104_987, overpaidAmountJpy: 0,
      payments: [{ paymentId: 'payment-1', bankTransactionId: 'bank-payment-1', paymentAmountJpy: 100_000, paymentOn: '2026-07-20', matchScoreBps: 9000 }],
      eligiblePayments: [{ paymentId: 'payment-2', bankTransactionId: 'bank-payment-2', paymentAmountJpy: 104_987, paymentOn: '2026-07-27', matchScoreBps: null }],
    } as const
    desktop.listCardSettlements.mockResolvedValue([
      partial,
      { ...partial, id: 'statement-full', cardName: 'Full Card', statementAmountJpy: 50_000, detailAmountJpy: 50_000, paymentId: 'full-payment', bankTransactionId: 'full-bank', paymentAmountJpy: 50_000, matchScoreBps: 10000, reconciliationStatus: 'FULLY_RECONCILED', paidAmountJpy: 50_000, outstandingAmountJpy: 0, payments: [{ paymentId: 'full-payment', bankTransactionId: 'full-bank', paymentAmountJpy: 50_000, paymentOn: '2026-07-20', matchScoreBps: 10000 }], eligiblePayments: [] },
      { ...partial, id: 'statement-overpaid', cardName: 'Overpaid Card', statementAmountJpy: 40_000, detailAmountJpy: 40_000, paymentId: 'over-payment', bankTransactionId: 'over-bank', paymentAmountJpy: 45_000, reconciliationStatus: 'OVERPAID', paidAmountJpy: 45_000, outstandingAmountJpy: 0, overpaidAmountJpy: 5_000, payments: [{ paymentId: 'over-payment', bankTransactionId: 'over-bank', paymentAmountJpy: 45_000, paymentOn: '2026-07-20', matchScoreBps: null }], eligiblePayments: [] },
    ])
    render(<App />)
    await screen.findByText('生協')
    openFeature('カード照合')

    expect(await screen.findByText('◐ 一部支払済み')).toBeInTheDocument()
    const rakutenCard = screen.getByRole('heading', { name: 'Rakuten Card' }).closest('article')!
    expect(within(rakutenCard).getByText('•••• 8106')).toBeVisible()
    expect(screen.getByText('✓ 全額照合')).toBeInTheDocument()
    expect(screen.getByText('⚠ 過払い')).toHaveClass('overpaid')
    expect(screen.getAllByText('¥100,000').length).toBeGreaterThan(0)
    expect(screen.getAllByText('¥104,987').length).toBeGreaterThan(0)
    expect(screen.getByText(/一致度未算出/)).toBeInTheDocument()
    expect(screen.getAllByText('確認済み').length).toBe(3)
    const firstUnlink = screen.getAllByRole('button', { name: '紐付けを解除' })[0]
    fireEvent.click(firstUnlink)
    expect(desktop.unlinkCardPaymentLink).not.toHaveBeenCalled()
    expect(await screen.findByText('解除すると請求の照合合計を再計算します。もう一度押して確定してください。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '解除を確定' }))
    await waitFor(() => expect(desktop.unlinkCardPaymentLink).toHaveBeenCalledWith('family', 'statement-1', 'payment-1'))
    expect(await screen.findByText('誤って紐付けた口座引落を解除しました。銀行取引と仕訳は変更していません。')).toBeInTheDocument()
    expect(desktop.confirmCardPaymentLink).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'この引落を確認して紐付け' }))

    await waitFor(() => expect(desktop.confirmCardPaymentLink).toHaveBeenCalledWith('family', 'statement-1', 'payment-2'))
    expect(desktop.confirmCardMatch).not.toHaveBeenCalled()
    expect(await screen.findByText('選択した口座引落を請求に紐付けました。仕訳や支払いは変更していません。')).toBeInTheDocument()
  })

  it('saves an explicit card-to-bank mapping and shows projected coverage and unmapped warnings', async () => {
    desktop.queryCardSettlementBalanceCoverage.mockResolvedValue({
      asOf: '2026-07-13', historyFrom: '2025-07-13', horizonThrough: '2026-08-27', horizonDays: 45,
      banks: [{
        bankAccountId: 'family-bank', bankAccountName: '銀行', balanceAsOfJpy: 100_000, projectedEndingBalanceJpy: -20_000, maxShortfallJpy: 20_000,
        statements: [{ statementId: 'due-1', cardAccountId: 'family-card', cardAccountName: 'カード', paymentDueOn: '2026-07-27', statementAmountJpy: 120_000, paidAmountJpy: 0, outstandingAmountJpy: 120_000, projectedBankBalanceJpy: -20_000, shortfallJpy: 20_000, status: 'SHORTFALL' }],
      }],
      unmappedStatements: [{ statementId: 'unmapped-1', cardAccountId: 'other-card', cardAccountName: '未設定カード', paymentDueOn: '2026-08-10', statementAmountJpy: 30_000, paidAmountJpy: 0, outstandingAmountJpy: 30_000, status: 'UNMAPPED' }],
      missingDueStatements: [{ statementId: 'missing-date-1', cardAccountId: 'family-card', cardAccountName: '期日未登録カード', statementAmountJpy: 20_000, paidAmountJpy: 0, outstandingAmountJpy: 20_000, mappingConfigured: true }],
    })
    render(<App />)
    await screen.findByText('生協')
    openFeature('カード照合')

    expect(await screen.findByRole('heading', { name: 'カード引落・支払余力' })).toBeInTheDocument()
    expect(screen.getByText(/明示した設定だけを使用し、取引名から推測しません/)).toBeInTheDocument()
    expect(screen.getByText(/「集計対象外」を含むすべての確定済み仕訳/)).toBeInTheDocument()
    expect(screen.getByText('現在残高 ¥100,000')).toBeInTheDocument()
    expect(screen.getAllByText('−¥20,000')).toHaveLength(2)
    expect(screen.getByText('残高不足')).toBeInTheDocument()
    expect(screen.getByText('未設定カード')).toBeInTheDocument()
    expect(screen.getByText(/支払余力の計算にも含めません/)).toBeInTheDocument()
    expect(screen.getByText('期日未登録カード')).toBeInTheDocument()
    expect(screen.getByText(/支払期日がないため予測から除外/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('カードの引落銀行口座'), { target: { value: 'family-bank' } })
    fireEvent.click(within(screen.getByLabelText('カード引落口座設定')).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(desktop.upsertCardSettlementBankMapping).toHaveBeenCalledWith({ householdId: 'family', cardAccountId: 'family-card', bankAccountId: 'family-bank' }))
    expect(await screen.findByText('明示したカード引落口座を保存しました。')).toBeInTheDocument()
    expect(desktop.queryCardSettlementBalanceCoverage).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', horizonDays: 45 }))

    const dueDate = screen.getByLabelText('期日未登録カードの未登録支払期日')
    fireEvent.change(dueDate, { target: { value: '2026-07-28' } })
    desktop.updateCardStatementDueDate.mockRejectedValueOnce(new Error('invalid'))
    fireEvent.click(within(dueDate.closest('label')!).getByRole('button', { name: '保存' }))
    expect(await screen.findByText(/明細期間以降の正しい日付/)).toBeInTheDocument()
    expect(dueDate).toHaveValue('2026-07-28')

    const retryDueDate = screen.getByLabelText('期日未登録カードの未登録支払期日')
    const retry = within(retryDueDate.closest('label')!).getByRole('button', { name: '保存' })
    await waitFor(() => expect(retry).toBeEnabled())
    fireEvent.click(retry)
    await waitFor(() => expect(desktop.updateCardStatementDueDate).toHaveBeenLastCalledWith({ householdId: 'family', statementId: 'missing-date-1', paymentDueOn: '2026-07-28' }))
    expect(await screen.findByText(/ユーザー確認済みの支払期日を保存/)).toBeInTheDocument()
  })

  it('shows Money Forward total-assets history without treating it as net worth', async () => {
    render(<App />)
    await screen.findByText('生協')
    openFeature('資産・投資')
    fireEvent.click(await screen.findByRole('tab', { name: '推移・評価' }))

    expect(await screen.findByRole('heading', { name: '総資産履歴（Money Forward）' })).toBeInTheDocument()
    expect(screen.getByText('資産のみ・純資産ではありません')).toBeInTheDocument()
    expect(screen.getByText(/台帳、収支、口座残高、現在の純資産には加算しません/)).toBeInTheDocument()
    expect(screen.getByText('+¥200,000')).toBeInTheDocument()
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('aggregate_asset_history_list', { request: { householdId: 'family', limit: 240 } }))
  })

  it('exports the selected annual investment performance scope without global household filters', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    const brokerageEvent = {
      id: 'buy-1', accountId: 'broker', accountName: '証券口座', sourceDocumentId: 'broker-doc', sourceRow: 2,
      eventType: 'BUY', tradeDate: '2026-01-05', settlementDate: '2026-01-07', instrumentCode: '7203', instrumentName: 'トヨタ自動車', accountType: '特定', currency: 'JPY',
      quantity: 10, unitPrice: 10_000, grossAmount: 100_000, feeAmount: 0, taxAmount: 0, settlementAmount: 100_000,
      reconciliationStatus: 'BALANCED', reconciliationDifference: 0, affectsHouseholdExpense: false, rawTransactionType: '買付',
      corporateActionRatio: null, targetInstrumentCode: null, targetInstrumentName: null, targetCurrency: null, costBasisAllocationRatio: null,
      subscriptionAmount: null, cashInLieuAmount: null, cashInLieuQuantity: null, mergerCashAmount: null, mergerCashCurrency: null,
      mergerStockCostBasisRatio: null, sourceToTargetFxRate: null, sourceToCashFxRate: null,
      legs: [{ id: 'cash-1', lineNumber: 1, kind: 'CASH', signedAmount: -100_000, currency: 'JPY', description: 'Cash' }],
    }
    const performance = {
      dateFrom: '2025-01-01', dateTo: '2025-12-31', costBasisMethod: 'FIFO',
      totalsByCurrency: [{ currency: 'JPY', buyGross: 100_000, sellGross: 140_000, realizedPnl: 40_000, dividendGross: 0, fees: 0, taxes: 0 }],
      realizedAllocations: [], uncoveredSales: [], skippedEventIds: [], corporateActionEventIds: [], corporateActionAllocations: [],
    }
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'brokerage_history_query') return { events: [brokerageEvent], totalsByCurrency: [{ currency: 'JPY', buyGross: 100_000, sellGross: 0, dividendGross: 0, fees: 0, taxes: 0, deposits: 0, withdrawals: 0, netCashMovement: -100_000 }] }
      if (command === 'investment_holdings_query') return { asOf: '2026-07-31', costBasisMethod: 'FIFO', positions: [], openLots: [], realizedAllocations: [], uncoveredSales: [], skippedEventIds: [], corporateActionEventIds: [], corporateActionAllocations: [] }
      if (command === 'investment_performance_query') return performance
      if (command === 'investment_performance_csv_save') return { fileName: 'kakeflow-investment-performance-2025.csv', rowCount: 24, byteSize: 6_000 }
      if (command === 'investment_performance_xlsx_save') return { fileName: 'kakeflow-investment-performance-2025.xlsx', rowCount: 24, byteSize: 8_000, sheetCount: 4 }
      if (command === 'investment_performance_pdf_save') return { fileName: 'kakeflow-investment-performance-2025.pdf', pageCount: 6, byteSize: 18_000, rendererVersion: 1 }
      return fallback(command, args)
    })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.change(screen.getByLabelText('家族集計範囲'), { target: { value: 'MEMBER:taro' } })
    openFeature('資産・投資')
    fireEvent.click(await screen.findByRole('tab', { name: '実現損益（FIFO）' }))
    expect(await screen.findByRole('heading', { name: '年間投資実績・税金' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('投資実績の対象年'), { target: { value: '2025' } })
    fireEvent.click(await screen.findByRole('button', { name: '年間投資CSVを保存' }))

    const request = { householdId: 'family', dateFrom: '2025-01-01', dateTo: '2025-12-31' }
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('investment_performance_csv_save', { request }))
    expect(await screen.findByText('kakeflow-investment-performance-2025.csv（24行）を保存しました。')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: '年間投資Excelを保存' }))

    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('investment_performance_xlsx_save', { request }))
    expect(request).not.toHaveProperty('accountGroupId')
    expect(request).not.toHaveProperty('attributionScope')
    expect(request).not.toHaveProperty('asOf')
    expect(request).not.toHaveProperty('fxAsOf')
    expect(request).not.toHaveProperty('reportingCurrency')
    expect(await screen.findByText('kakeflow-investment-performance-2025.xlsx（24行）を保存しました。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '年間投資PDFを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('investment_performance_pdf_save', { request }))
    const pdfRequest = nativeInvoke.mock.calls.find(([command]) => command === 'investment_performance_pdf_save')?.[1]?.request
    const xlsxRequest = nativeInvoke.mock.calls.find(([command]) => command === 'investment_performance_xlsx_save')?.[1]?.request
    const csvRequest = nativeInvoke.mock.calls.find(([command]) => command === 'investment_performance_csv_save')?.[1]?.request
    expect(csvRequest).toEqual(xlsxRequest)
    expect(pdfRequest).toEqual(xlsxRequest)
    expect(await screen.findByText('kakeflow-investment-performance-2025.pdf（6ページ）を保存しました。')).toBeInTheDocument()
    expect(screen.getByText('実現損益 ¥40,000')).toBeInTheDocument()
  })

  it('exports the explicitly selected portfolio snapshot and preserves selection on cancel or failure', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    const summaries = [
      { id: 'snapshot-jul', accountId: 'broker', accountName: '証券口座', sourceDocumentId: 'doc-jul', asOf: '2026-07-31T15:00:00+09:00', marketValueJpy: 520_000, cashValueJpy: 100_000, unrealizedPnlJpy: 30_000, realizedPnlJpy: null, positionCount: 1, fxRateCount: 1 },
      { id: 'snapshot-jun', accountId: 'broker', accountName: '証券口座', sourceDocumentId: 'doc-jun', asOf: '2026-06-30T15:00:00+09:00', marketValueJpy: 500_000, cashValueJpy: 90_000, unrealizedPnlJpy: 25_000, realizedPnlJpy: null, positionCount: 1, fxRateCount: 1 },
    ]
    let saveOutcome: 'SUCCESS' | 'CANCEL' | 'ERROR' | 'PENDING' = 'SUCCESS'
    let finishPdf: ((value: { fileName: string; pageCount: number; byteSize: number }) => void) | undefined
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'portfolio_snapshots_list') return summaries
      if (command === 'portfolio_snapshot_get') {
        const selected = summaries.find((item) => item.id === args?.snapshotId) ?? summaries[0]
        return { ...selected, assetClasses: [], positions: [], fxRates: [] }
      }
      if (command === 'portfolio_snapshot_xlsx_save') {
        if (saveOutcome === 'CANCEL') return null
        if (saveOutcome === 'ERROR') throw new Error('save failed')
        const snapshotId = (args?.request as { snapshotId: string }).snapshotId
        return { fileName: `kakeflow-${snapshotId}.xlsx`, rowCount: 12, byteSize: 6_000, sheetCount: 4 }
      }
      if (command === 'portfolio_snapshot_csv_save') {
        if (saveOutcome === 'CANCEL') return null
        if (saveOutcome === 'ERROR') throw new Error('save failed')
        const snapshotId = (args?.request as { snapshotId: string }).snapshotId
        return { fileName: `kakeflow-${snapshotId}.csv`, rowCount: 4, byteSize: 2_000 }
      }
      if (command === 'portfolio_snapshot_pdf_save') {
        if (saveOutcome === 'CANCEL') return null
        if (saveOutcome === 'ERROR') throw new Error('save failed')
        const snapshotId = (args?.request as { snapshotId: string }).snapshotId
        if (saveOutcome === 'PENDING') return new Promise((resolve) => { finishPdf = resolve })
        return { fileName: `kakeflow-${snapshotId}.pdf`, pageCount: 5, byteSize: 14_000, rendererVersion: 1 }
      }
      return fallback(command, args)
    })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.change(screen.getByLabelText('家族集計範囲'), { target: { value: 'MEMBER:taro' } })
    openFeature('資産・投資')
    fireEvent.change(await screen.findByLabelText('資産スナップショット'), { target: { value: 'snapshot-jul' } })
    const exportButton = await screen.findByRole('button', { name: '選択中の残高Excelを保存' })

    fireEvent.click(exportButton)
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('portfolio_snapshot_xlsx_save', { request: { householdId: 'family', snapshotId: 'snapshot-jul' } }))
    expect(await screen.findByText('kakeflow-snapshot-jul.xlsx（12行）を保存しました。')).toBeInTheDocument()

    const juneSnapshot = screen.getByRole('button', { name: /2026-06-30.*証券口座.*¥500,000/ })
    fireEvent.click(juneSnapshot)
    await waitFor(() => expect(juneSnapshot).toHaveClass('active'))
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高Excelを保存' }))
    const selectedRequest = { householdId: 'family', snapshotId: 'snapshot-jun' }
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('portfolio_snapshot_xlsx_save', { request: selectedRequest }))
    expect(selectedRequest).not.toHaveProperty('accountGroupId')
    expect(selectedRequest).not.toHaveProperty('attributionScope')
    expect(selectedRequest).not.toHaveProperty('asOf')
    expect(await screen.findByText('kakeflow-snapshot-jun.xlsx（12行）を保存しました。')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '選択中の残高CSVを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('portfolio_snapshot_csv_save', { request: selectedRequest }))
    const csvRequest = nativeInvoke.mock.calls.find(([command]) => command === 'portfolio_snapshot_csv_save')?.[1]?.request
    expect(csvRequest).toEqual(selectedRequest)
    expect(await screen.findByText('kakeflow-snapshot-jun.csv（4行）を保存しました。')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '選択中の残高PDFを保存' }))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('portfolio_snapshot_pdf_save', { request: selectedRequest }))
    const pdfRequest = nativeInvoke.mock.calls.find(([command]) => command === 'portfolio_snapshot_pdf_save')?.[1]?.request
    const xlsxRequest = nativeInvoke.mock.calls.filter(([command]) => command === 'portfolio_snapshot_xlsx_save').at(-1)?.[1]?.request
    expect(pdfRequest).toEqual(xlsxRequest)
    expect(await screen.findByText('kakeflow-snapshot-jun.pdf（5ページ）を保存しました。')).toBeInTheDocument()

    saveOutcome = 'PENDING'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高PDFを保存' }))
    expect(screen.getByRole('button', { name: 'PDFを作成中…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '選択中の残高CSVを保存' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '選択中の残高Excelを保存' })).toBeDisabled()
    finishPdf?.({ fileName: 'kakeflow-snapshot-jun.pdf', pageCount: 5, byteSize: 14_000 })
    await waitFor(() => expect(screen.getByRole('button', { name: '選択中の残高PDFを保存' })).toBeEnabled())

    saveOutcome = 'CANCEL'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高CSVを保存' }))
    expect(await screen.findByText('資産スナップショットCSVエクスポートをキャンセルしました。')).toBeInTheDocument()
    expect(juneSnapshot).toHaveClass('active')

    saveOutcome = 'ERROR'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高CSVを保存' }))
    expect(await screen.findByText('資産スナップショットCSVを書き出せませんでした。選択中のスナップショットを確認してください。')).toBeInTheDocument()
    expect(juneSnapshot).toHaveClass('active')

    saveOutcome = 'CANCEL'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高Excelを保存' }))
    expect(await screen.findByText('資産スナップショットExcelエクスポートをキャンセルしました。')).toBeInTheDocument()
    expect(juneSnapshot).toHaveClass('active')

    saveOutcome = 'ERROR'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高Excelを保存' }))
    expect(await screen.findByText('資産スナップショットExcelを書き出せませんでした。選択中のスナップショットを確認してください。')).toBeInTheDocument()
    expect(juneSnapshot).toHaveClass('active')

    saveOutcome = 'CANCEL'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高PDFを保存' }))
    expect(await screen.findByText('資産スナップショットPDFエクスポートをキャンセルしました。')).toBeInTheDocument()
    expect(juneSnapshot).toHaveClass('active')

    saveOutcome = 'ERROR'
    fireEvent.click(screen.getByRole('button', { name: '選択中の残高PDFを保存' }))
    expect(await screen.findByText('資産スナップショットPDFを書き出せませんでした。選択中のスナップショットを確認してください。')).toBeInTheDocument()
    expect(juneSnapshot).toHaveClass('active')
  })

  it('delegates restore selection and destructive confirmation to the native backend', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    fireEvent.change(screen.getByLabelText('復元用パスフレーズ'), { target: { value: 'correct horse battery' } })
    fireEvent.change(screen.getByLabelText('復元用パスフレーズを確認'), { target: { value: 'correct horse battery' } })
    fireEvent.click(screen.getByRole('button', { name: 'バックアップを選択して復元' }))

    await waitFor(() => expect(desktop.stageBackupRestore).toHaveBeenCalledWith('correct horse battery'))
    expect(desktop.restartForRestore).toHaveBeenCalledOnce()
    expect(dialog.open).not.toHaveBeenCalled()
    expect(container.querySelector('.restore-panel input[type="checkbox"]')).not.toBeInTheDocument()
  })

  it('mounts the desktop relay beside the local sync settings', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    expect(await screen.findByRole('heading', { name: 'デスクトップ リレー' })).toBeInTheDocument()
    expect(screen.getByText(/接続、送信、受信だけでは台帳を変更しません/)).toBeInTheDocument()
    expect(desktop.getDesktopRelayStatus).toHaveBeenCalledWith('family')
  })

  it('mounts Google Drive settings for the active desktop household', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    expect(await screen.findByRole('heading', { name: 'Google Drive' })).toBeInTheDocument()
    expect(screen.getByText(/Google Drive のファイルは自動で台帳へ記帳されません/)).toBeInTheDocument()
    expect(desktop.getGoogleDriveAvailability).toHaveBeenCalledOnce()
    expect(desktop.listGoogleDriveConnections).toHaveBeenCalledWith('family')
  })

  it('loads every connector summary page into the Settings control center', async () => {
    const cursor = { connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary' }
    desktop.listConnectorSummaries
      .mockResolvedValueOnce({ schemaVersion: 1, items: [connectorSummary()], nextCursor: cursor })
      .mockResolvedValueOnce({ schemaVersion: 1, items: [connectorSummary({ connectorKind: 'GMAIL', connectionKey: 'gmail-primary', displayLabel: 'Receipt mail', configurationDestination: 'GMAIL_SETTINGS' })], nextCursor: null })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    expect(await screen.findByRole('article', { name: 'Household statements' })).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Receipt mail' })).toBeInTheDocument()
    expect(desktop.listConnectorSummaries.mock.calls).toEqual([
      ['family', undefined, 100],
      ['family', cursor, 100],
    ])
  })

  it('recovers and resumes polling the durable active refresh batch after Settings remount', async () => {
    const projected = connectorSummary({ capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW', 'RETRY'] })
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [projected], nextCursor: null })
    desktop.getActiveConnectorRefreshBatch.mockResolvedValue(refreshBatch())
    desktop.getConnectorRefreshBatch
      .mockRejectedValueOnce(new Error('transient IPC failure'))
      .mockResolvedValueOnce(refreshBatch())
      .mockResolvedValueOnce(refreshBatch({
        status: 'COMPLETE', terminalCount: 1, succeededCount: 1, changedCount: 1,
        updatedAt: '2026-08-25T00:00:01Z', completedAt: '2026-08-25T00:00:01Z',
        items: [{ connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', status: 'SUCCEEDED', changedCount: 1, lastErrorCode: null, updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' }],
      }))

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    await waitFor(() => expect(desktop.getActiveConnectorRefreshBatch).toHaveBeenCalledWith('family'))
    const progress = await screen.findByRole('status', { name: 'コネクタ更新の進行状況' })
    expect(progress).toHaveTextContent('0 / 1')
    const refresh = within(await screen.findByRole('article', { name: 'Household statements' })).getByRole('button', { name: '更新' })
    expect(refresh).toBeDisabled()
    fireEvent.click(refresh)
    expect(desktop.startConnectorRefresh).not.toHaveBeenCalled()

    await waitFor(() => expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledTimes(3), { timeout: 2_000 })
    expect(progress).toHaveTextContent('すべての更新が完了しました。')
    expect(desktop.listConnectorSummaries.mock.calls.filter(([householdId]) => householdId === 'family').length).toBeGreaterThanOrEqual(2)
  })

  it('rejects repeated connector cursors without leaking cursor detail', async () => {
    const repeated = { connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary' }
    desktop.listConnectorSummaries
      .mockResolvedValueOnce({ schemaVersion: 1, items: [connectorSummary()], nextCursor: repeated })
      .mockResolvedValueOnce({ schemaVersion: 1, items: [], nextCursor: repeated })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    expect(await screen.findByText('コネクタの状態を読み込めませんでした。')).toHaveAttribute('role', 'alert')
    expect(desktop.listConnectorSummaries).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('drive-primary')).not.toBeInTheDocument()
  })

  it('polls an individual refresh every 500 ms only while ACTIVE, reloads terminal state, and keeps item failures local', async () => {
    const projected = connectorSummary({ capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW', 'SCHEDULE', 'RETRY'] })
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [projected], nextCursor: null })
    desktop.startConnectorRefresh.mockResolvedValue({
      batchId: 'batch-1', householdId: 'family', status: 'ACTIVE', totalCount: 1, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch
      .mockResolvedValueOnce(refreshBatch())
      .mockResolvedValueOnce(refreshBatch({
        status: 'FAILED', terminalCount: 1, failedCount: 1, updatedAt: '2026-08-25T00:00:01Z', completedAt: '2026-08-25T00:00:01Z',
        items: [{ connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', status: 'FAILED_RETRYABLE', changedCount: 0, lastErrorCode: 'RATE_LIMITED', updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' }],
      }))

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Household statements' })
    const refresh = within(card).getByRole('button', { name: '更新' })
    fireEvent.click(refresh)

    await waitFor(() => expect(desktop.startConnectorRefresh).toHaveBeenCalledWith('family', 'GOOGLE_DRIVE', 'drive-primary'))
    await waitFor(() => expect(screen.getByRole('status', { name: 'コネクタ更新の進行状況' })).toHaveTextContent('0 / 1'))
    expect(refresh).toBeDisabled()
    await waitFor(() => expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledTimes(2), { timeout: 1_500 })
    expect(screen.getByRole('status', { name: 'コネクタ更新の進行状況' })).toHaveTextContent('再試行できます')
    expect(screen.queryByText('コネクタの更新を開始できませんでした。')).not.toBeInTheDocument()
    expect(desktop.listConnectorSummaries.mock.calls.filter(([householdId]) => householdId === 'family').length).toBeGreaterThanOrEqual(2)
    await waitFor(() => expect(refresh).toHaveFocus())
  })

  it('blocks a second connector start while ACTIVE and continues the original poll through terminal reload', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [
      connectorSummary({ capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW', 'RETRY'] }),
      connectorSummary({ connectorKind: 'GMAIL', connectionKey: 'gmail-primary', displayLabel: 'Receipt mail', capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW', 'RETRY'], configurationDestination: 'GMAIL_SETTINGS' }),
    ], nextCursor: null })
    desktop.startConnectorRefresh.mockResolvedValue({
      batchId: 'batch-1', householdId: 'family', status: 'ACTIVE', totalCount: 1, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch
      .mockResolvedValueOnce(refreshBatch())
      .mockResolvedValueOnce(refreshBatch({
        status: 'COMPLETE', terminalCount: 1, succeededCount: 1, changedCount: 1, updatedAt: '2026-08-25T00:00:01Z', completedAt: '2026-08-25T00:00:01Z',
        items: [{ connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', status: 'SUCCEEDED', changedCount: 1, lastErrorCode: null, updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' }],
      }))

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const drive = await screen.findByRole('article', { name: 'Household statements' })
    fireEvent.click(within(drive).getByRole('button', { name: '更新' }))
    await waitFor(() => expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledOnce())

    const gmailRefresh = within(screen.getByRole('article', { name: 'Receipt mail' })).getByRole('button', { name: '更新' })
    expect(gmailRefresh).toBeDisabled()
    fireEvent.click(gmailRefresh)
    expect(desktop.startConnectorRefresh).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledTimes(2), { timeout: 1_500 })
    expect(screen.getByRole('status', { name: 'コネクタ更新の進行状況' })).toHaveTextContent('すべての更新が完了しました。')
    expect(desktop.listConnectorSummaries.mock.calls.filter(([householdId]) => householdId === 'family').length).toBeGreaterThanOrEqual(2)
  })

  it('starts Refresh all and stops immediately when the first progress result is terminal', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary()], nextCursor: null })
    desktop.startConnectorRefreshAll.mockResolvedValue({
      batchId: 'batch-1', householdId: 'family', status: 'ACTIVE', totalCount: 1, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch.mockResolvedValue(refreshBatch({
      status: 'COMPLETE', terminalCount: 1, succeededCount: 1, changedCount: 2, updatedAt: '2026-08-25T00:00:01Z', completedAt: '2026-08-25T00:00:01Z',
      items: [{ connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', status: 'SUCCEEDED', changedCount: 2, lastErrorCode: null, updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' }],
    }))

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const refreshAll = await screen.findByRole('button', { name: 'すべて更新' })
    fireEvent.click(refreshAll)

    await waitFor(() => expect(desktop.startConnectorRefreshAll).toHaveBeenCalledWith('family'))
    await waitFor(() => expect(screen.getByRole('status', { name: 'コネクタ更新の進行状況' })).toHaveTextContent('すべての更新が完了しました。'))
    expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(refreshAll).toHaveFocus())
  })

  it('proves the synthetic native source-to-provenance journey across refresh failure, remapping, approval, and balanced posting', async () => {
    const accounts = [
      { id: 'synthetic-cash', name: 'Synthetic cash', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'synthetic-other-cash', name: 'Synthetic other cash', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'synthetic-household-other-expense', name: 'Synthetic expense', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'synthetic-household-income', name: 'Synthetic income', accountKind: 'INCOME', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
    ]
    desktop.listHouseholds.mockResolvedValue([{ id: 'synthetic-household', name: 'Synthetic household', baseCurrency: 'JPY', createdAt: '2026-08-25T00:00:00Z' }])
    desktop.listHouseholdMembers.mockResolvedValue([])
    desktop.listAccounts.mockResolvedValue(accounts)
    desktop.listConnectorSummaries.mockResolvedValue({
      schemaVersion: 1,
      items: [
        connectorSummary({
          connectionKey: 'source-alpha', displayLabel: 'Synthetic source alpha',
          capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW', 'RETRY'], pendingReviewCount: 1,
        }),
        connectorSummary({
          connectorKind: 'GMAIL', connectionKey: 'source-beta', displayLabel: 'Synthetic source beta',
          capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW', 'RETRY'], pendingReviewCount: 0,
          configurationDestination: 'GMAIL_SETTINGS',
        }),
      ],
      nextCursor: null,
    })
    desktop.listConnectorBindings.mockResolvedValue([{
      householdId: 'synthetic-household', connectorKind: 'MANUAL_IMPORT', connectionKey: 'manual-import',
      allowedAccountIds: ['synthetic-cash'], parserProfileId: null, parserProfileVersion: null, version: 1,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
    }])
    desktop.startConnectorRefreshAll.mockResolvedValue({
      batchId: 'synthetic-batch', householdId: 'synthetic-household', status: 'ACTIVE', totalCount: 2, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch
      .mockResolvedValueOnce({
        schemaVersion: 1, batchId: 'synthetic-batch', householdId: 'synthetic-household', status: 'ACTIVE',
        totalCount: 2, terminalCount: 1, succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 1, changedCount: 0,
        createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:01Z', completedAt: null,
        items: [
          { connectorKind: 'GOOGLE_DRIVE', connectionKey: 'source-alpha', status: 'FAILED_RETRYABLE', changedCount: 0, lastErrorCode: 'SOURCE_TEMPORARILY_UNAVAILABLE', updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' },
          { connectorKind: 'GMAIL', connectionKey: 'source-beta', status: 'RUNNING', changedCount: 0, lastErrorCode: null, updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:01Z', completedAt: null },
        ],
      })
      .mockResolvedValueOnce({
        schemaVersion: 1, batchId: 'synthetic-batch', householdId: 'synthetic-household', status: 'PARTIAL',
        totalCount: 2, terminalCount: 2, succeededCount: 1, noChangesCount: 0, skippedManualCount: 0, failedCount: 1, changedCount: 1,
        createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:02Z', completedAt: '2026-08-25T00:00:02Z',
        items: [
          { connectorKind: 'GOOGLE_DRIVE', connectionKey: 'source-alpha', status: 'FAILED_RETRYABLE', changedCount: 0, lastErrorCode: 'SOURCE_TEMPORARILY_UNAVAILABLE', updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' },
          { connectorKind: 'GMAIL', connectionKey: 'source-beta', status: 'SUCCEEDED', changedCount: 1, lastErrorCode: null, updatedAt: '2026-08-25T00:00:02Z', startedAt: '2026-08-25T00:00:01Z', completedAt: '2026-08-25T00:00:02Z' },
        ],
      })

    const mismatchedRun = {
      runId: 'synthetic-mismatch-run', documentId: 'synthetic-mismatch-document', status: 'REVIEW_REQUIRED',
      adapterId: 'personal-japanese-bank-ledger-v2', adapterVersion: '2', startedAt: '2026-08-25T00:00:00Z',
      sourceType: 'MANUAL_UPLOAD', originalFilename: 'synthetic-source.csv', mediaType: 'text/csv', byteSize: 42,
      sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW',
    }
    desktop.listPendingReviews
      .mockResolvedValueOnce({ householdId: 'synthetic-household', runs: [mismatchedRun] })
      .mockResolvedValue({ householdId: 'synthetic-household', runs: [] })
    let capturedImport: StartImportRequest | null = null
    let capturedCandidate: ImportPreviewDto['candidates'][number] | null = null
    let capturedDecision: PostingDecisionDto | null = null
    let committed = false
    desktop.previewImport.mockImplementation(async (runId: string) => {
      const sourceCandidate = runId === 'synthetic-mismatch-run' ? null : capturedImport?.candidates[0]
      const candidate = sourceCandidate ? {
        ...sourceCandidate,
        reviewStatus: 'READY' as const,
        evidenceCount: sourceCandidate.evidence.length,
        evidenceRoles: sourceCandidate.evidence.map(({ role }) => role),
        issues: [], receiptReview: null,
      } : {
        id: 'synthetic-mismatch-candidate', accountId: 'synthetic-other-cash',
        occurredOn: '2026-08-25', postedOn: null, amountJpy: 1200, direction: 'OUT' as const,
        descriptionRaw: 'SYNTHETIC ITEM', merchantRaw: 'Synthetic merchant', externalTransactionId: null,
        externalSource: null, externalFactHash: null, calculationTarget: true, suggestedTransactionType: null,
        institutionRaw: null, categoryMajorRaw: null, categoryMinorRaw: null, memoRaw: null,
        extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, attributionKind: 'HOUSEHOLD' as const,
        attributedMemberId: null, audienceVisibility: 'SHARED' as const, audienceMemberId: null,
        reviewStatus: 'READY' as const, evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [], receiptReview: null,
      }
      if (sourceCandidate) capturedCandidate = candidate
      const source = capturedImport && runId !== 'synthetic-mismatch-run' ? capturedImport : null
      return {
        summary: {
          runId,
          documentId: source?.documentId ?? 'synthetic-mismatch-document',
          status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false,
        },
        source: {
          sourceType: source?.sourceType ?? 'MANUAL_UPLOAD',
          originalFilename: source?.originalFilename ?? 'synthetic-source.csv',
          mediaType: source?.mediaType ?? 'text/csv', byteSize: source?.byteSize ?? 42,
          sha256: source?.sha256 ?? 'synthetic-source-hash', audienceVisibility: 'SHARED', audienceMemberId: null,
        },
        expectedConnectorBinding: { connectorKind: 'MANUAL_IMPORT' as const, connectionKey: 'manual-import', version: 1, generation: 1 },
        candidates: [candidate],
      }
    })
    desktop.startImport.mockImplementation(async (request: StartImportRequest) => {
      capturedImport = request
      return {
        runId: request.runId, documentId: request.documentId, status: 'REVIEW_REQUIRED',
        recordCount: request.records.length, candidateCount: request.candidates.length, reusedExisting: false,
      }
    })
    desktop.commitImport.mockImplementation(async (runId: string, decisions: readonly PostingDecisionDto[], expectedConnectorBinding) => {
      const decision = decisions[0]
      if (!capturedImport || !capturedCandidate || runId !== capturedImport.runId || decision?.candidateId !== capturedCandidate.id) {
        throw new Error('commit does not match the staged synthetic import')
      }
      if (expectedConnectorBinding?.connectorKind !== 'MANUAL_IMPORT' || expectedConnectorBinding.connectionKey !== 'manual-import' || expectedConnectorBinding.version !== 1 || expectedConnectorBinding.generation !== 1) {
        throw new Error('commit does not preserve the reviewed connector binding')
      }
      const debit = decision.entries.filter(({ side }) => side === 'DEBIT').reduce((sum, { amountJpy }) => sum + amountJpy, 0)
      const credit = decision.entries.filter(({ side }) => side === 'CREDIT').reduce((sum, { amountJpy }) => sum + amountJpy, 0)
      if (debit !== credit) throw new Error('synthetic decision is not balanced')
      capturedDecision = decision
      committed = true
      return { runId, postedCount: 1 }
    })
    desktop.queryTransactions.mockImplementation(async ({ pageSize }: { pageSize: number }) => ({
      items: committed && capturedCandidate && capturedDecision ? [{
        id: capturedDecision.transactionId,
        occurredOn: capturedCandidate.occurredOn, postedOn: capturedCandidate.postedOn,
        transactionType: capturedDecision.transactionType, payee: capturedDecision.payee,
        description: capturedDecision.description, amountJpy: capturedCandidate.amountJpy,
        status: 'POSTED', calculationTarget: capturedDecision.calculationTarget,
        attributionKind: capturedDecision.attributionKind, attributedMemberId: capturedDecision.attributedMemberId,
        attributedMemberName: null, audienceVisibility: capturedDecision.audienceVisibility,
        audienceMemberId: capturedDecision.audienceMemberId, audienceMemberName: null, labels: [], tags: [],
      }] : [],
      page: 1, pageSize, totalItems: committed ? 1 : 0, totalPages: committed ? 1 : 0,
    }))
    desktop.getTransactionDetail.mockImplementation(async (householdId: string, transactionId: string) => {
      if (!committed || !capturedImport || !capturedCandidate || !capturedDecision || householdId !== capturedImport.householdId || transactionId !== capturedDecision.transactionId) {
        throw new Error('transaction is not committed')
      }
      const sourceRecordId = capturedImport.candidates[0].evidence[0].sourceRecordId
      const sourceRecord = capturedImport.records.find(({ id }) => id === sourceRecordId)
      if (!sourceRecord) throw new Error('committed source provenance is missing')
      return {
        id: capturedDecision.transactionId, householdId, occurredOn: capturedCandidate.occurredOn,
        postedOn: capturedCandidate.postedOn, transactionType: capturedDecision.transactionType,
        payee: capturedDecision.payee, description: capturedDecision.description,
        calculationTarget: capturedDecision.calculationTarget, attributionKind: capturedDecision.attributionKind,
        attributedMemberId: capturedDecision.attributedMemberId, attributedMemberName: null,
        audienceVisibility: capturedDecision.audienceVisibility, audienceMemberId: capturedDecision.audienceMemberId,
        audienceMemberName: null, status: 'POSTED', createdAt: '2026-08-25T00:00:03Z',
        updatedAt: '2026-08-25T00:00:03Z', editable: true,
        entries: capturedDecision.entries.map((entry, index) => {
          const account = accounts.find(({ id }) => id === entry.accountId)
          if (!account) throw new Error(`committed account is missing: ${entry.accountId}`)
          return { ...entry, accountName: account.name, accountKind: account.accountKind, lineNumber: index + 1 }
        }),
        sourceEvidence: [{
          sourceRecordId, sourceDocumentId: capturedImport.documentId, sourceType: capturedImport.sourceType,
          originalFilename: capturedImport.originalFilename, mediaType: capturedImport.mediaType,
          rowNumber: sourceRecord.rowNumber, importedAt: '2026-08-25T00:00:03Z', evidenceRole: 'PRIMARY',
          audienceVisibility: capturedImport.audienceVisibility, audienceMemberId: capturedImport.audienceMemberId,
          audienceMemberName: null,
        }],
      }
    })
    const committedState = () => {
      if (!capturedImport || !capturedCandidate || !capturedDecision) throw new Error('synthetic commit state is incomplete')
      return { importRequest: capturedImport, candidate: capturedCandidate, decision: capturedDecision }
    }

    const { container } = render(<App />)
    const settings = await screen.findByRole('button', { name: '設定' })
    expect(screen.queryByText('Synthetic merchant')).not.toBeInTheDocument()
    expect(desktop.getTransactionDetail).not.toHaveBeenCalled()
    fireEvent.click(settings)
    const refreshAll = await screen.findByRole('button', { name: 'すべて更新' })
    expect(screen.getByRole('article', { name: 'Synthetic source alpha' })).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Synthetic source beta' })).toBeInTheDocument()
    fireEvent.click(refreshAll)

    const progress = await screen.findByRole('status', { name: 'コネクタ更新の進行状況' })
    await waitFor(() => expect(progress).toHaveTextContent('1 / 2'))
    expect(within(progress).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Synthetic source alpha再試行できます',
      'Synthetic source beta更新中',
    ])
    await waitFor(() => expect(progress).toHaveTextContent('一部の更新に対応が必要です。'), { timeout: 1_500 })
    expect(within(progress).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Synthetic source alpha再試行できます',
      'Synthetic source beta1件を検出',
    ])

    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const blockedCommit = await screen.findByRole('button', { name: '承認済みを台帳へ反映' })
    expect(screen.getByText('対応付けを再確認してください。口座または読み取りプロファイルが変更されています。')).toHaveAttribute('role', 'status')
    expect(blockedCommit).toBeDisabled()
    fireEvent.click(blockedCommit)
    expect(desktop.commitImport).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '取り消す' }))
    await waitFor(() => expect(desktop.rollbackImport).toHaveBeenCalledWith('synthetic-mismatch-run'))
    await waitFor(() => expect(screen.queryByText('対応付けが必要')).not.toBeInTheDocument())

    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    const file = new File(['日付,摘要,支払い金額,預かり金額,差引残高\n2026/08/25,SYNTHETIC ITEM,1200,,8800'], 'synthetic-source.csv', { type: 'text/csv' })
    fireEvent.change(input, { target: { files: [file] } })
    const start = await screen.findByRole('button', { name: '取込開始' })
    fireEvent.click(start)
    expect(await screen.findByText('銀行CSVの取込先銀行口座を選択してください。')).toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
    const mappedAccount = screen.getByLabelText('synthetic-source.csvの取込先銀行口座')
    expect(within(mappedAccount).getAllByRole('option').map((option) => option.textContent)).toEqual(['銀行口座を選択', 'Synthetic cash'])
    fireEvent.change(mappedAccount, { target: { value: 'synthetic-cash' } })
    fireEvent.click(start)
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      householdId: 'synthetic-household', sourceType: 'MANUAL_UPLOAD', originalFilename: 'synthetic-source.csv',
      candidates: [expect.objectContaining({ accountId: 'synthetic-cash' })],
    }), expect.any(Uint8Array)))

    const commit = await screen.findByRole('button', { name: '承認済みを台帳へ反映' })
    expect(commit).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'SYNTHETIC ITEMを承認' }))
    expect(commit).toBeEnabled()
    fireEvent.click(commit)
    await waitFor(() => expect(capturedDecision).not.toBeNull())
    const posted = committedState()
    expect(posted.decision).toMatchObject({
      candidateId: posted.candidate.id,
      payee: posted.candidate.merchantRaw,
      entries: expect.arrayContaining([
        expect.objectContaining({ accountId: 'synthetic-household-other-expense', side: 'DEBIT', amountJpy: 1200 }),
        expect.objectContaining({ accountId: 'synthetic-cash', side: 'CREDIT', amountJpy: 1200 }),
      ]),
    })
    expect(posted.importRequest.records).toEqual([expect.objectContaining({ rowNumber: 2 })])

    fireEvent.click(screen.getByRole('button', { name: '取引' }))
    const row = (await screen.findAllByText('SYNTHETIC ITEM')).map((element) => element.closest('button')).find(Boolean)!
    fireEvent.click(row)
    const detail = await screen.findByRole('dialog', { name: 'SYNTHETIC ITEM' })
    expect(within(detail).getByText('借方 ¥1,200 / 貸方 ¥1,200')).toBeInTheDocument()
    expect(within(detail).getByText('synthetic-source.csv')).toBeInTheDocument()
    expect(within(detail).getByText(/行 2/)).toBeInTheDocument()
  })

  it('cancels ACTIVE polling when the household changes', async () => {
    desktop.listHouseholds.mockResolvedValue([
      { id: 'family', name: '田中家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' },
      { id: 'family-2', name: '佐藤家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' },
    ])
    desktop.listConnectorSummaries.mockImplementation(async (householdId: string) => ({ schemaVersion: 1, items: householdId === 'family' ? [connectorSummary()] : [], nextCursor: null }))
    desktop.startConnectorRefresh.mockResolvedValue({
      batchId: 'batch-1', householdId: 'family', status: 'ACTIVE', totalCount: 1, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch.mockResolvedValue(refreshBatch())

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Household statements' })
    fireEvent.click(within(card).getByRole('button', { name: '更新' }))
    await waitFor(() => expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledOnce())

    await act(async () => {
      fireEvent.change(screen.getByRole('combobox', { name: '世帯を切り替える' }), { target: { value: 'family-2' } })
      await new Promise((resolve) => globalThis.setTimeout(resolve, 600))
    })
    expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledOnce()
  })

  it('cleans up the ACTIVE refresh poll on unmount', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary()], nextCursor: null })
    desktop.startConnectorRefresh.mockResolvedValue({
      batchId: 'batch-1', householdId: 'family', status: 'ACTIVE', totalCount: 1, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch.mockResolvedValue(refreshBatch())

    const view = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Household statements' })
    fireEvent.click(within(card).getByRole('button', { name: '更新' }))
    await waitFor(() => expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledOnce())

    view.unmount()
    await act(async () => { await new Promise((resolve) => globalThis.setTimeout(resolve, 600)) })
    expect(desktop.getConnectorRefreshBatch).toHaveBeenCalledOnce()
  })

  it.each(['unmount', 'household-change'] as const)('invalidates a deferred terminal reload on %s before it can commit stale state', async (mode) => {
    if (mode === 'household-change') {
      desktop.listHouseholds.mockResolvedValue([
        { id: 'family', name: '田中家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' },
        { id: 'family-2', name: '佐藤家', baseCurrency: 'JPY', createdAt: '2026-07-01T00:00:00Z' },
      ])
    }
    desktop.listConnectorSummaries.mockImplementation(async (householdId: string) => ({ schemaVersion: 1, items: householdId === 'family' ? [connectorSummary()] : [], nextCursor: null }))
    desktop.startConnectorRefresh.mockResolvedValue({
      batchId: 'batch-1', householdId: 'family', status: 'ACTIVE', totalCount: 1, terminalCount: 0,
      succeededCount: 0, noChangesCount: 0, skippedManualCount: 0, failedCount: 0, changedCount: 0,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z', completedAt: null,
    })
    desktop.getConnectorRefreshBatch.mockResolvedValue(refreshBatch({
      status: 'COMPLETE', terminalCount: 1, succeededCount: 1, changedCount: 1, updatedAt: '2026-08-25T00:00:01Z', completedAt: '2026-08-25T00:00:01Z',
      items: [{ connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', status: 'SUCCEEDED', changedCount: 1, lastErrorCode: null, updatedAt: '2026-08-25T00:00:01Z', startedAt: '2026-08-25T00:00:00Z', completedAt: '2026-08-25T00:00:01Z' }],
    }))

    const view = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Household statements' })
    const invoke = nativeInvoke.getMockImplementation()!
    let resolveProfiles: ((value: readonly unknown[]) => void) | undefined
    let delayed = false
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'delimited_parser_profiles_list' && !delayed) {
        delayed = true
        return await new Promise<readonly unknown[]>((resolve) => { resolveProfiles = resolve })
      }
      return await invoke(command, args)
    })

    fireEvent.click(within(card).getByRole('button', { name: '更新' }))
    await waitFor(() => expect(resolveProfiles).toBeDefined())
    if (mode === 'unmount') view.unmount()
    else {
      fireEvent.change(screen.getByRole('combobox', { name: '世帯を切り替える' }), { target: { value: 'family-2' } })
      await waitFor(() => expect(screen.getByRole('combobox', { name: '世帯を切り替える' })).toHaveValue('family-2'))
    }

    const staleCommit = vi.fn()
    await act(async () => {
      resolveProfiles?.(observableParserProfileResponse(staleCommit))
      await Promise.resolve()
    })
    expect(staleCommit).not.toHaveBeenCalled()
  })

  it.each([
    ['GOOGLE_DRIVE', desktop.disconnectGoogleDrive, 'drive-primary'],
    ['GMAIL', desktop.disconnectGmail, 'gmail-primary'],
    ['WATCHED_FOLDER', desktop.removeWatchedFolder, 'folder-primary'],
  ] as const)('confirms and delegates %s disconnect to its existing typed command, then reloads summaries and bindings', async (connectorKind, disconnect, connectionKey) => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary({
      connectorKind, connectionKey, displayLabel: `${connectorKind} source`, capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW'],
      configurationDestination: connectorKind === 'GOOGLE_DRIVE' ? 'GOOGLE_DRIVE_SETTINGS' : connectorKind === 'GMAIL' ? 'GMAIL_SETTINGS' : 'WATCHED_FOLDER_SETTINGS',
    })], nextCursor: null })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: `${connectorKind} source` })
    fireEvent.click(within(card).getByRole('button', { name: '接続解除' }))

    await waitFor(() => expect(disconnect).toHaveBeenCalledWith('family', connectionKey))
    expect(globalThis.confirm).toHaveBeenCalledWith(`${connectorKind} sourceの接続を解除しますか？取り込み済みの証跡と台帳は保持されます。`)
    await waitFor(() => expect(desktop.listConnectorBindings.mock.calls.filter(([householdId]) => householdId === 'family').length).toBeGreaterThanOrEqual(2))
  })

  it('focuses the stable Control Center heading after watched-folder disconnect removes its card', async () => {
    let disconnected = false
    desktop.listConnectorSummaries.mockImplementation(async () => ({ schemaVersion: 1, items: disconnected ? [] : [connectorSummary({
      connectorKind: 'WATCHED_FOLDER', connectionKey: 'folder-primary', displayLabel: 'Folder source', capabilities: ['CONFIGURE', 'DISCONNECT', 'REFRESH_NOW'], configurationDestination: 'WATCHED_FOLDER_SETTINGS',
    })], nextCursor: null }))
    desktop.removeWatchedFolder.mockImplementation(async () => { disconnected = true })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Folder source' })
    fireEvent.click(within(card).getByRole('button', { name: '接続解除' }))

    await waitFor(() => expect(screen.queryByRole('article', { name: 'Folder source' })).not.toBeInTheDocument())
    const heading = screen.getByRole('heading', { name: 'コネクタ管理センター' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
    expect(document.activeElement?.isConnected).toBe(true)
  })

  it('opens the existing connector disclosure, scrolls its exact panel, and focuses its heading', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary()], nextCursor: null })
    const scrollIntoView = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const disclosure = screen.getByText('コネクタ').closest('details')
    expect(disclosure).not.toHaveAttribute('open')
    const card = await screen.findByRole('article', { name: 'Household statements' })
    expect(within(card).getAllByRole('button')).toHaveLength(2)

    fireEvent.click(within(card).getByRole('button', { name: '設定を開く' }))

    await waitFor(() => expect(disclosure).toHaveAttribute('open'))
    const panel = document.getElementById('connector-settings-google-drive')
    const heading = screen.getByRole('heading', { name: 'Google Drive' })
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(scrollIntoView.mock.instances[0]).toBe(panel)
    expect(document.activeElement).toBe(heading)
  })

  it('opens the existing Gmail disclosure target without duplicating provider controls', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary({ connectorKind: 'GMAIL', connectionKey: 'gmail-primary', displayLabel: 'Receipt mail', configurationDestination: 'GMAIL_SETTINGS' })], nextCursor: null })
    const scrollIntoView = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const disclosure = screen.getByText('コネクタ').closest('details')
    const card = await screen.findByRole('article', { name: 'Receipt mail' })
    expect(within(card).getAllByRole('button')).toHaveLength(2)

    fireEvent.click(within(card).getByRole('button', { name: '設定を開く' }))

    await waitFor(() => expect(disclosure).toHaveAttribute('open'))
    const panel = document.getElementById('connector-settings-gmail')
    const heading = screen.getByRole('heading', { name: 'Gmail' })
    expect(scrollIntoView.mock.instances[0]).toBe(panel)
    expect(document.activeElement).toBe(heading)
  })

  it('routes a local watched folder to the shared local and iCloud connector controls', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary({ connectorKind: 'WATCHED_FOLDER', connectionKey: 'local-folder', displayLabel: 'Household Inbox', configurationDestination: 'WATCHED_FOLDER_SETTINGS' })], nextCursor: null })
    const scrollIntoView = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Household Inbox' })
    expect(within(card).getAllByRole('button')).toHaveLength(2)
    fireEvent.click(within(card).getByRole('button', { name: '設定を開く' }))

    const heading = await screen.findByRole('heading', { name: 'インポート Inbox' })
    await waitFor(() => expect(heading).toHaveAttribute('id', 'connector-settings-watched-folder'))
    expect(screen.getByRole('tab', { name: 'コネクタ' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: '同期フォルダーを追加' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'iCloud Drive を接続' })).toBeInTheDocument()
    expect(scrollIntoView.mock.instances[0]).toBe(heading)
    expect(document.activeElement).toBe(heading)
  })

  it('routes manual import configuration to the existing Import Inbox heading', async () => {
    desktop.listConnectorSummaries.mockResolvedValue({ schemaVersion: 1, items: [connectorSummary({ connectorKind: 'MANUAL_IMPORT', connectionKey: 'manual-import', displayLabel: 'Manual import', health: 'MANUAL', capabilities: ['IMPORT_FILE', 'ACCOUNT_BINDING'], lastAttemptAt: null, lastSuccessAt: null, freshnessDeadlineAt: null, nextDueAt: null, configurationDestination: 'IMPORT_INBOX' })], nextCursor: null })
    const scrollIntoView = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })

    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const card = await screen.findByRole('article', { name: 'Manual import' })
    expect(within(card).getAllByRole('button')).toHaveLength(2)
    expect(within(card).getByRole('button', { name: 'レビュー範囲を管理' })).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: '設定を開く' }))

    const heading = await screen.findByRole('heading', { name: 'インポート Inbox' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
    expect(heading).toHaveAttribute('id', 'connector-import-inbox')
    expect(screen.getByRole('tab', { name: 'ローカル' })).toHaveAttribute('aria-selected', 'true')
    expect(scrollIntoView.mock.instances[0]).toBe(heading)
  })

  it('narrows Drive, Gmail, watched-folder, and manual review selectors by exact binding identity without defaults', async () => {
    const bankAccounts = ['drive-bank', 'gmail-bank', 'folder-bank', 'manual-bank'].map((id) => ({
      id, name: id, accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD',
      ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED',
    }))
    desktop.listAccounts.mockResolvedValue(bankAccounts)
    desktop.listConnectorBindings.mockResolvedValue([
      { householdId: 'family', connectorKind: 'GOOGLE_DRIVE', connectionKey: 'drive-primary', allowedAccountIds: ['drive-bank'], parserProfileId: 'drive-profile', parserProfileVersion: 1, version: 1, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z' },
      { householdId: 'family', connectorKind: 'GMAIL', connectionKey: 'gmail-primary', allowedAccountIds: ['gmail-bank'], parserProfileId: null, parserProfileVersion: null, version: 1, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z' },
      { householdId: 'family', connectorKind: 'WATCHED_FOLDER', connectionKey: 'folder-primary', allowedAccountIds: ['folder-bank'], parserProfileId: 'folder-profile', parserProfileVersion: 1, version: 1, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z' },
    ])
    desktop.listGoogleDriveInbox.mockResolvedValue([{
      id: 'drive-item', householdId: 'family', connectionId: 'drive-primary', fileId: 'remote-drive', generationFingerprint: 'generation', fileName: 'drive.csv', mediaType: 'text/csv',
      remoteByteSize: 1, remoteModifiedAt: null, remoteMd5Checksum: null, driveVersion: '1', contentSha256: 'hash', state: 'FAILED', attemptCount: 1, importRunId: null,
      lastErrorCode: 'PREVIEW_FAILED', discoveredAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
    }])
    desktop.listGmailInbox.mockResolvedValue([{
      id: 'gmail-item', householdId: 'family', connectionId: 'gmail-primary', fileName: 'gmail.csv', mediaType: 'message/rfc822', internalDateMs: 1,
      estimatedByteSize: 1, contentReady: true, state: 'FAILED', attemptCount: 1, importRunId: null, lastErrorCode: 'PREVIEW_FAILED',
      discoveredAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
    }])
    const baseInvoke = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'delimited_parser_profiles_list'
      ? [
        { id: 'drive-profile', householdId: 'family', name: 'Drive profile', delimiter: 'COMMA', encoding: 'UTF8', headerRow: 1, dateColumn: 'Date', dateFormat: 'YYYY_MM_DD', descriptionColumn: 'Description', payeeColumn: null, amountMode: 'SIGNED', signedPositiveDirection: 'IN', signedAmountColumn: 'Amount', debitColumn: null, creditColumn: null, externalIdColumn: null, accountHintColumn: null, isEnabled: true, priority: 10, version: 1, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z' },
        { id: 'folder-profile', householdId: 'family', name: 'Folder profile', delimiter: 'COMMA', encoding: 'UTF8', headerRow: 1, dateColumn: 'Date', dateFormat: 'YYYY_MM_DD', descriptionColumn: 'Description', payeeColumn: null, amountMode: 'SIGNED', signedPositiveDirection: 'IN', signedAmountColumn: 'Amount', debitColumn: null, creditColumn: null, externalIdColumn: null, accountHintColumn: null, isEnabled: true, priority: 20, version: 1, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z' },
      ]
      : baseInvoke(command, args))
    const preview = (id: string, source: Record<string, unknown>) => ({
      id, filename: `${id}.csv`, adapterId: 'yucho-direct-ledger-v1', detectedAdapterId: 'yucho-direct-ledger-v1' as const,
      encoding: 'utf-8', recordCount: 1, issues: [], status: 'ready' as const, parsedAt: '2026-08-25T00:00:00Z',
      fileBytes: new Uint8Array([1]), parsed: { adapterId: 'yucho-direct-ledger-v1' as const, records: [], issues: [], metadata: {} }, ...source,
    })
    const previews = [
      preview('drive', { sourceType: 'GOOGLE_DRIVE', driveInboxItemId: 'drive-item' }),
      preview('gmail', { sourceType: 'GMAIL', gmailInboxItemId: 'gmail-item' }),
      preview('folder', { sourceType: 'LOCAL_FOLDER', watchedFolderId: 'folder-primary' }),
      preview('manual', { sourceType: 'MANUAL_UPLOAD' }),
    ]
    const folderInbox = {
      items: [], counts: null, autoScan: false, busy: false, setAutoScan: vi.fn(),
      refresh: vi.fn().mockResolvedValue(undefined), retry: vi.fn().mockResolvedValue(undefined), ignore: vi.fn().mockResolvedValue(undefined),
    }
    render(<I18nProvider><ImportPage previews={previews} setPreviews={vi.fn()} householdId="family" accounts={bankAccounts as never}
      members={[]} summary={null} onChanged={() => undefined} folderInbox={folderInbox} /></I18nProvider>)

    await waitFor(() => expect(desktop.listConnectorBindings).toHaveBeenCalledWith('family'))
    const optionTexts = (label: string) => within(screen.getByRole('combobox', { name: label })).getAllByRole('option').map((option) => option.textContent)
    expect(optionTexts('drive.csvのゆうちょ取込先口座')).toEqual(['銀行口座を選択', 'drive-bank'])
    expect(optionTexts('gmail.csvのゆうちょ取込先口座')).toEqual(['銀行口座を選択', 'gmail-bank'])
    expect(optionTexts('folder.csvのゆうちょ取込先口座')).toEqual(['銀行口座を選択', 'folder-bank'])
    expect(optionTexts('manual.csvのゆうちょ取込先口座')).toEqual(['銀行口座を選択', 'drive-bank', 'gmail-bank', 'folder-bank', 'manual-bank'])
    expect(optionTexts('drive.csvの読み取りプロファイル')).toEqual(['プロファイルを選択', 'Drive profile（優先度 10）'])
    expect(optionTexts('gmail.csvの読み取りプロファイル')).toEqual(['プロファイルを選択', 'Drive profile（優先度 10）', 'Folder profile（優先度 20）'])
    expect(optionTexts('folder.csvの読み取りプロファイル')).toEqual(['プロファイルを選択', 'Folder profile（優先度 20）'])
    expect(optionTexts('manual.csvの読み取りプロファイル')).toEqual(['プロファイルを選択', 'Drive profile（優先度 10）', 'Folder profile（優先度 20）'])
    for (const name of ['drive.csvのゆうちょ取込先口座', 'gmail.csvのゆうちょ取込先口座', 'folder.csvのゆうちょ取込先口座', 'manual.csvのゆうちょ取込先口座', 'drive.csvの読み取りプロファイル']) {
      expect(screen.getByRole('combobox', { name })).toHaveValue('')
    }
  })

  it('reloads a rejected staged binding and blocks another commit after account archive and parser version change', async () => {
    const initialAccounts = [...classificationAccounts]
    desktop.listAccounts.mockResolvedValueOnce(initialAccounts).mockResolvedValue(initialAccounts.filter((account) => account.id !== 'family-bank'))
    desktop.listConnectorBindings.mockResolvedValue([{
      householdId: 'family', connectorKind: 'MANUAL_IMPORT', connectionKey: 'manual-import', allowedAccountIds: ['family-bank'],
      parserProfileId: 'profile-bank', parserProfileVersion: 2, version: 4,
      createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
    }])
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: [{
      runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', adapterId: 'custom-delimited-v1', adapterVersion: 'profile-bank@2',
      startedAt: '2026-08-25T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 42,
      sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW',
    }] })
    desktop.commitImport.mockRejectedValue(new Error('connector binding changed'))
    let profileVersion = 2
    const baseInvoke = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'delimited_parser_profiles_list'
      ? [{ id: 'profile-bank', householdId: 'family', name: 'Bank profile', delimiter: 'COMMA', encoding: 'UTF8', headerRow: 1, dateColumn: 'Date', dateFormat: 'YYYY_MM_DD', descriptionColumn: 'Description', payeeColumn: null, amountMode: 'SIGNED', signedPositiveDirection: 'IN', signedAmountColumn: 'Amount', debitColumn: null, creditColumn: null, externalIdColumn: null, accountHintColumn: null, isEnabled: true, priority: 10, version: profileVersion++, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z' }]
      : baseInvoke(command, args))
    const folderInbox = {
      items: [], counts: null, autoScan: false, busy: false, setAutoScan: vi.fn(),
      refresh: vi.fn().mockResolvedValue(undefined), retry: vi.fn().mockResolvedValue(undefined), ignore: vi.fn().mockResolvedValue(undefined),
    }
    render(<I18nProvider><ImportPage previews={[]} setPreviews={vi.fn()} householdId="family" accounts={initialAccounts as never}
      members={[]} summary={null} onChanged={() => undefined} folderInbox={folderInbox} /></I18nProvider>)

    const approve = await screen.findByRole('checkbox', { name: 'STOREを承認' })
    fireEvent.click(approve)
    const commit = screen.getByRole('button', { name: '承認済みを台帳へ反映' })
    expect(commit).toBeEnabled()
    fireEvent.click(commit)
    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('対応付けを再確認してください。口座または読み取りプロファイルが変更されています。'))
    expect(screen.getByRole('button', { name: '承認済みを台帳へ反映' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '承認済みを台帳へ反映' }))
    expect(desktop.commitImport).toHaveBeenCalledOnce()
  })

  it('clears a disallowed brokerage destination so re-allowing it still requires explicit reselection', async () => {
    const bank = classificationAccounts[0]
    const oldBroker = { ...bank, id: 'broker-old', name: 'Old broker', accountSubtype: 'SECURITIES' }
    const newBroker = { ...bank, id: 'broker-new', name: 'New broker', accountSubtype: 'SECURITIES' }
    const initialAccounts = [...classificationAccounts, oldBroker, newBroker]
    desktop.listAccounts.mockResolvedValue(initialAccounts)
    desktop.listConnectorBindings
      .mockResolvedValueOnce([{
        householdId: 'family', connectorKind: 'MANUAL_IMPORT', connectionKey: 'manual-import',
        allowedAccountIds: ['family-bank', 'broker-old'], parserProfileId: null, parserProfileVersion: null,
        version: 1, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
      }])
      .mockResolvedValueOnce([{
        householdId: 'family', connectorKind: 'MANUAL_IMPORT', connectionKey: 'manual-import',
        allowedAccountIds: ['family-bank', 'broker-new'], parserProfileId: null, parserProfileVersion: null,
        version: 2, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:05:00Z',
      }])
      .mockResolvedValue([{
        householdId: 'family', connectorKind: 'MANUAL_IMPORT', connectionKey: 'manual-import',
        allowedAccountIds: ['family-bank', 'broker-old', 'broker-new'], parserProfileId: null, parserProfileVersion: null,
        version: 3, createdAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:10:00Z',
      }])
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: ['one', 'two'].map((suffix) => ({
      runId: `run-review-${suffix}`, documentId: `document-review-${suffix}`, status: 'REVIEW_REQUIRED', adapterId: 'personal-japanese-bank-ledger-v2', adapterVersion: '2',
      startedAt: '2026-08-25T00:00:00Z', sourceType: 'MANUAL_UPLOAD', originalFilename: `review-${suffix}.csv`, mediaType: 'text/csv', byteSize: 42,
      sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW',
    })) })
    const previewReview = desktop.previewImport.getMockImplementation()!
    desktop.previewImport.mockImplementation(async (runId: string) => {
      const loaded = await previewReview(runId) as ImportPreviewDto
      const suffix = runId.endsWith('one') ? 'one' : 'two'
      return {
        ...loaded,
        summary: { ...loaded.summary, runId, documentId: `document-review-${suffix}` },
        source: { ...loaded.source, originalFilename: `review-${suffix}.csv` },
        candidates: loaded.candidates.map((candidate) => ({ ...candidate, id: `candidate-${suffix}`, merchantRaw: `STORE ${suffix}` })),
      }
    })
    desktop.commitImport.mockRejectedValue(new Error('connector binding changed'))
    desktop.startImport.mockResolvedValue({ runId: 'run-investment', documentId: 'document-investment', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 0, reusedExisting: false })
    const baseInvoke = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'brokerage_events_import'
      ? { sourceDocumentId: 'document-investment', importedEventCount: 1, importedLegCount: 3 }
      : baseInvoke(command, args))
    const [brokeragePreview] = await previewImportFiles([new File([
      '約定日,銘柄,取引,預り,約定数量,約定単価,受渡日,受渡金額／決済損益\n2026/07/01,7203 トヨタ自動車 東証,株式現物買,特定,100,2500,2026/07/03,250000',
    ], 'sbi-trades.csv', { type: 'text/csv' })])
    const folderInbox = {
      items: [], counts: null, autoScan: false, busy: false, setAutoScan: vi.fn(),
      refresh: vi.fn().mockResolvedValue(undefined), retry: vi.fn().mockResolvedValue(undefined), ignore: vi.fn().mockResolvedValue(undefined),
    }
    render(<I18nProvider><ImportPage previews={[{ ...brokeragePreview, sourceType: 'MANUAL_UPLOAD' }]} setPreviews={vi.fn()} householdId="family"
      accounts={initialAccounts as never} members={[]} summary={null} onChanged={() => undefined} folderInbox={folderInbox} /></I18nProvider>)

    const destination = await screen.findByRole('combobox', { name: 'sbi-trades.csvの取込先証券口座' })
    fireEvent.change(destination, { target: { value: 'broker-old' } })
    expect(screen.getByRole('button', { name: '証券取引に保存' })).toBeEnabled()
    const firstReview = (await screen.findByRole('heading', { name: 'review-one.csv' })).closest('section')!
    fireEvent.click(within(firstReview).getByRole('checkbox', { name: 'STORE oneを承認' }))
    fireEvent.click(within(firstReview).getByRole('button', { name: '承認済みを台帳へ反映' }))

    await waitFor(() => expect(destination).toHaveValue(''))
    const save = screen.getByRole('button', { name: '証券取引に保存' })
    expect(save).toBeDisabled()
    fireEvent.click(save)
    expect(desktop.startImport).not.toHaveBeenCalled()

    const secondReview = screen.getByRole('heading', { name: 'review-two.csv' }).closest('section')!
    fireEvent.click(within(secondReview).getByRole('checkbox', { name: 'STORE twoを承認' }))
    fireEvent.click(within(secondReview).getByRole('button', { name: '承認済みを台帳へ反映' }))
    await waitFor(() => expect(desktop.listConnectorBindings).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(within(destination).getByRole('option', { name: 'Old broker' })).toBeInTheDocument())
    expect(destination).toHaveValue('')
    expect(save).toBeDisabled()
    fireEvent.click(save)
    expect(desktop.startImport).not.toHaveBeenCalled()

    fireEvent.change(destination, { target: { value: 'broker-old' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('brokerage_events_import', { input: expect.objectContaining({ accountId: 'broker-old' }) }))
  })

  it.each(['CAMERA_SCAN', 'OTHER', 'BROKEN_SOURCE'] as const)('blocks a recovered %s commit when a Drive inbox row claims the run', async (sourceType) => {
    const runId = `mismatch-${sourceType.toLowerCase()}`
    desktop.listGoogleDriveInbox.mockResolvedValue([{
      id: `drive-${runId}`, householdId: 'family', connectionId: 'drive-primary', fileId: `remote-${runId}`, generationFingerprint: 'generation', fileName: `${runId}.csv`, mediaType: 'text/csv',
      remoteByteSize: 1, remoteModifiedAt: null, remoteMd5Checksum: null, driveVersion: '1', contentSha256: 'hash', state: 'FAILED', attemptCount: 1, importRunId: runId,
      lastErrorCode: 'PREVIEW_FAILED', discoveredAt: '2026-08-25T00:00:00Z', updatedAt: '2026-08-25T00:00:00Z',
    }])
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: [{
      runId, documentId: `document-${runId}`, status: 'REVIEW_REQUIRED', adapterId: 'personal-japanese-bank-ledger-v2', adapterVersion: '2',
      startedAt: '2026-08-25T00:00:00Z', sourceType, originalFilename: `${runId}.csv`, mediaType: 'text/csv', byteSize: 42,
      sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW',
    }] })
    const previewReview = desktop.previewImport.getMockImplementation()!
    desktop.previewImport.mockImplementation(async () => {
      const loaded = await previewReview(runId)
      return { ...loaded, summary: { ...loaded.summary, runId, documentId: `document-${runId}` }, source: { ...loaded.source, sourceType, originalFilename: `${runId}.csv` } }
    })
    const folderInbox = {
      items: [], counts: null, autoScan: false, busy: false, setAutoScan: vi.fn(),
      refresh: vi.fn().mockResolvedValue(undefined), retry: vi.fn().mockResolvedValue(undefined), ignore: vi.fn().mockResolvedValue(undefined),
    }
    render(<I18nProvider><ImportPage previews={[]} setPreviews={vi.fn()} householdId="family" accounts={classificationAccounts as never}
      members={[]} summary={null} onChanged={() => undefined} folderInbox={folderInbox} /></I18nProvider>)

    await waitFor(() => expect(desktop.listGoogleDriveInbox).toHaveBeenCalled())
    await waitFor(() => expect(desktop.listConnectorBindings).toHaveBeenCalled())
    const review = (await screen.findByRole('heading', { name: `${runId}.csv` })).closest('section')!
    expect(within(review).getByRole('status')).toHaveTextContent('対応付けを再確認してください。口座または読み取りプロファイルが変更されています。')
    const commit = within(review).getByRole('button', { name: '承認済みを台帳へ反映' })
    expect(commit).toBeDisabled()
    fireEvent.click(commit)
    expect(desktop.commitImport).not.toHaveBeenCalled()
  })

  it.each(['CAMERA_SCAN', 'OTHER', 'MANUAL_UPLOAD'] as const)('keeps a standalone recovered %s commit reviewable', async (sourceType) => {
    const runId = `standalone-${sourceType.toLowerCase()}`
    desktop.listPendingReviews.mockResolvedValue({ householdId: 'family', runs: [{
      runId, documentId: `document-${runId}`, status: 'REVIEW_REQUIRED', adapterId: 'personal-japanese-bank-ledger-v2', adapterVersion: '2',
      startedAt: '2026-08-25T00:00:00Z', sourceType, originalFilename: `${runId}.csv`, mediaType: 'text/csv', byteSize: 42,
      sourceModifiedAt: null, recordCount: 1, candidateCount: 1, completionState: 'CANDIDATE_REVIEW',
    }] })
    const previewReview = desktop.previewImport.getMockImplementation()!
    desktop.previewImport.mockImplementation(async () => {
      const loaded = await previewReview(runId)
      return { ...loaded, summary: { ...loaded.summary, runId, documentId: `document-${runId}` }, source: { ...loaded.source, sourceType, originalFilename: `${runId}.csv` } }
    })
    const folderInbox = {
      items: [], counts: null, autoScan: false, busy: false, setAutoScan: vi.fn(),
      refresh: vi.fn().mockResolvedValue(undefined), retry: vi.fn().mockResolvedValue(undefined), ignore: vi.fn().mockResolvedValue(undefined),
    }
    render(<I18nProvider><ImportPage previews={[]} setPreviews={vi.fn()} householdId="family" accounts={classificationAccounts as never}
      members={[]} summary={null} onChanged={() => undefined} folderInbox={folderInbox} /></I18nProvider>)

    await waitFor(() => expect(desktop.listConnectorBindings).toHaveBeenCalled())
    const review = (await screen.findByRole('heading', { name: `${runId}.csv` })).closest('section')!
    fireEvent.click(within(review).getByRole('checkbox', { name: 'STOREを承認' }))
    const commit = within(review).getByRole('button', { name: '承認済みを台帳へ反映' })
    expect(commit).toBeEnabled()
    fireEvent.click(commit)
    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledWith(runId, expect.any(Array), null))
  })

  it('creates persisted monthly budgets and savings goals', async () => {
    render(<App />)
    await screen.findByText('生協')
    openFeature('予算・目標')
    await screen.findByText('カテゴリー予算')

    fireEvent.change(screen.getByLabelText('予算カテゴリー'), { target: { value: 'family-other-expense' } })
    fireEvent.change(screen.getByLabelText('月間予算'), { target: { value: '50000' } })
    fireEvent.click(screen.getByRole('button', { name: '予算を保存' }))
    await waitFor(() => expect(desktop.upsertBudget).toHaveBeenCalledWith({ householdId: 'family', month: '2026-07', categoryAccountId: 'family-other-expense', budgetJpy: 50000 }))

    fireEvent.click(screen.getByRole('button', { name: '目標を追加' }))
    fireEvent.change(screen.getByLabelText('目標名'), { target: { value: '旅行' } })
    fireEvent.change(screen.getByLabelText('目標額'), { target: { value: '100000' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(desktop.createSavingsGoal).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', name: '旅行', targetJpy: 100000, status: 'ACTIVE' })))
  })

  it('marks overspent and near-limit budget rows with status classes and a text label', async () => {
    desktop.listBudgets.mockResolvedValue([
      { householdId: 'family', month: '2026-07', categoryAccountId: 'family-food-expense', categoryName: '食費', budgetJpy: 150000, actualJpy: 180000, remainingJpy: -30000 },
      { householdId: 'family', month: '2026-07', categoryAccountId: 'family-home-expense', categoryName: '住居', budgetJpy: 100000, actualJpy: 92000, remainingJpy: 8000 },
      { householdId: 'family', month: '2026-07', categoryAccountId: 'family-other-expense', categoryName: 'その他', budgetJpy: 100000, actualJpy: 20000, remainingJpy: 80000 },
    ])
    const { container } = render(<App />)
    await screen.findByText('生協')
    openFeature('予算・目標')
    await screen.findByText('カテゴリー予算')
    const rows = await waitFor(() => {
      const found = [...container.querySelectorAll('.budget-row')]
      expect(found).toHaveLength(3)
      return found
    })
    expect(rows[0]).toHaveClass('budget-row-over')
    expect(rows[0]).toHaveTextContent('超過 20%')
    expect(rows[1]).toHaveClass('budget-row-review')
    expect(rows[1]).not.toHaveTextContent('超過')
    expect(rows[2].className).toBe('budget-row')
  })

  it('requires explicit per-candidate approval before posting an import', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    const file = new File(['日付,摘要,支払い金額,預かり金額,差引残高\n2026/07/12,STORE,1200,,10000'], 'bank.csv', { type: 'text/csv' })
    fireEvent.change(input, { target: { files: [file] } })
    const start = await screen.findByRole('button', { name: '取込開始' })
    fireEvent.click(start)
    expect(await screen.findByText('銀行CSVの取込先銀行口座を選択してください。')).toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
    const account = screen.getByLabelText('bank.csvの取込先銀行口座')
    expect(within(account).queryByRole('option', { name: 'カード' })).not.toBeInTheDocument()
    fireEvent.change(account, { target: { value: 'family-bank' } })
    fireEvent.click(start)
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({ audienceVisibility: 'SHARED', audienceMemberId: null, candidates: [expect.objectContaining({ attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null })] }), expect.any(Uint8Array)))

    const commit = await screen.findByRole('button', { name: '承認済みを台帳へ反映' })
    expect(commit).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'STOREを承認' }))
    expect(commit).toBeEnabled()
    fireEvent.click(commit)

    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledWith('run-1', [expect.objectContaining({ candidateId: 'candidate-1', transactionType: 'EXPENSE', attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null })], null))
  })

  it('revalidates and applies an import classification suggestion without approving it, then commits its provenance', async () => {
    desktop.listAccounts.mockResolvedValue(classificationAccounts)
    desktop.listClassificationRules.mockResolvedValue([storeClassificationRule])
    desktop.previewClassificationRules.mockResolvedValue({ winningRuleId: storeClassificationRule.id, matches: [storeClassificationRule] })
    desktop.listPendingReviews.mockResolvedValueOnce(pendingBankReview).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByText('STOREを食費へ')).toBeInTheDocument()
    expect(desktop.listClassificationRules).toHaveBeenCalledTimes(1)
    expect(desktop.previewClassificationRules).not.toHaveBeenCalled()
    const approval = screen.getByRole('checkbox', { name: 'STOREを承認' })
    const commit = screen.getByRole('button', { name: '承認済みを台帳へ反映' })
    expect(approval).not.toBeChecked()
    expect(commit).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'STOREの分類ルール候補を適用' }))
    await waitFor(() => expect(desktop.previewClassificationRules).toHaveBeenCalledWith({ householdId: 'family', merchant: 'STORE', description: 'STORE' }))
    expect(await screen.findByText(/承認はまだ行われていません/)).toBeInTheDocument()
    expect(approval).not.toBeChecked()
    expect(commit).toBeDisabled()

    fireEvent.click(approval)
    fireEvent.click(commit)
    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledTimes(1))
    const decision = desktop.commitImport.mock.calls[0][1][0]
    expect(decision).toMatchObject({
      candidateId: 'candidate-1',
      classificationRuleId: storeClassificationRule.id,
      expectedClassificationRuleUpdatedAt: storeClassificationRule.updatedAt,
    })
    expect(decision.entries.filter((entry: { accountId: string }) => entry.accountId === 'family-food-expense')).toHaveLength(1)
    expect(decision.entries.filter((entry: { accountId: string }) => entry.accountId === 'family-other-expense')).toHaveLength(0)
  })

  it('clears applied classification provenance and approval after a manual decision edit', async () => {
    desktop.listAccounts.mockResolvedValue(classificationAccounts)
    desktop.listClassificationRules.mockResolvedValue([storeClassificationRule])
    desktop.previewClassificationRules.mockResolvedValue({ winningRuleId: storeClassificationRule.id, matches: [storeClassificationRule] })
    desktop.listPendingReviews.mockResolvedValueOnce(pendingBankReview).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    fireEvent.click(await screen.findByRole('button', { name: 'STOREの分類ルール候補を適用' }))
    await screen.findByText(/承認はまだ行われていません/)
    const approval = screen.getByRole('checkbox', { name: 'STOREを承認' })
    const commit = screen.getByRole('button', { name: '承認済みを台帳へ反映' })
    fireEvent.click(approval)
    expect(commit).toBeEnabled()
    fireEvent.change(screen.getByLabelText('candidate-1の支払先'), { target: { value: 'STORE MANUAL' } })
    expect(approval).not.toBeChecked()
    expect(commit).toBeDisabled()
    expect(screen.getByRole('button', { name: '未編集の候補に一括適用（0件）' })).toBeDisabled()

    fireEvent.click(approval)
    fireEvent.click(commit)
    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledTimes(1))
    const decision = desktop.commitImport.mock.calls[0][1][0]
    expect(decision.payee).toBe('STORE MANUAL')
    expect(decision).not.toHaveProperty('classificationRuleId')
    expect(decision).not.toHaveProperty('expectedClassificationRuleUpdatedAt')
  })

  it('applies loaded rule snapshots in bulk only after the explicit review action', async () => {
    desktop.listAccounts.mockResolvedValue(classificationAccounts)
    desktop.listClassificationRules.mockResolvedValue([storeClassificationRule])
    desktop.listPendingReviews.mockResolvedValueOnce(pendingBankReview).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    const applyAll = await screen.findByRole('button', { name: '未編集の候補に一括適用（1件）' })
    const approval = screen.getByRole('checkbox', { name: 'STOREを承認' })
    expect(approval).not.toBeChecked()
    expect(desktop.previewClassificationRules).not.toHaveBeenCalled()
    fireEvent.click(applyAll)
    expect(await screen.findByText(/1件にルール候補を適用しました/)).toBeInTheDocument()
    expect(approval).not.toBeChecked()

    fireEvent.click(approval)
    fireEvent.click(screen.getByRole('button', { name: '承認済みを台帳へ反映' }))
    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledTimes(1))
    expect(desktop.commitImport.mock.calls[0][1][0]).toMatchObject({
      classificationRuleId: storeClassificationRule.id,
      expectedClassificationRuleUpdatedAt: storeClassificationRule.updatedAt,
    })
  })

  it('does not offer classification rules for transfers or card payments', async () => {
    desktop.listAccounts.mockResolvedValue(classificationAccounts)
    desktop.previewImport.mockResolvedValue({
      summary: { runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', recordCount: 2, candidateCount: 2, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'bank.csv', mediaType: 'text/csv', byteSize: 1, sha256: 'hash', audienceVisibility: 'SHARED', audienceMemberId: null },
      candidates: [
        { id: 'transfer-candidate', accountId: 'family-bank', occurredOn: '2026-07-12', postedOn: null, amountJpy: 5000, direction: 'OUT', descriptionRaw: '口座振替', merchantRaw: '口座振替', externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, suggestedTransactionType: 'TRANSFER', calculationTarget: false, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] },
        { id: 'card-payment-candidate', accountId: 'family-bank', occurredOn: '2026-07-13', postedOn: null, amountJpy: 12000, direction: 'OUT', descriptionRaw: 'JCBカード', merchantRaw: 'JCBカード', externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, calculationTarget: false, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] },
      ],
    })
    desktop.listPendingReviews.mockResolvedValueOnce({ ...pendingBankReview, runs: [{ ...pendingBankReview.runs[0], recordCount: 2, candidateCount: 2 }] }).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    expect(await screen.findByLabelText('transfer-candidateの取引種別')).toHaveValue('TRANSFER')
    expect(screen.getByLabelText('card-payment-candidateの取引種別')).toHaveValue('CARD_PAYMENT')
    const approveAll = screen.getByRole('checkbox', { name: 'すべての承認可能な候補を承認' })
    const transferApproval = screen.getByRole('checkbox', { name: '口座振替を承認' })
    const cardApproval = screen.getByRole('checkbox', { name: 'JCBカードを承認' })
    const commit = screen.getByRole('button', { name: '承認済みを台帳へ反映' })
    expect(approveAll).not.toBeChecked()
    expect(screen.getByText('0/2件承認済み')).toBeInTheDocument()
    fireEvent.click(approveAll)
    expect(approveAll).toBeChecked()
    expect(transferApproval).toBeChecked()
    expect(cardApproval).toBeChecked()
    expect(screen.getByText('2/2件承認済み')).toBeInTheDocument()
    expect(commit).toBeEnabled()
    fireEvent.click(approveAll)
    expect(transferApproval).not.toBeChecked()
    expect(cardApproval).not.toBeChecked()
    expect(commit).toBeDisabled()
    expect(screen.queryByRole('button', { name: /分類ルール候補を適用/ })).not.toBeInTheDocument()
    expect(screen.queryByText('分類ルール候補')).not.toBeInTheDocument()
    expect(desktop.listClassificationRules).not.toHaveBeenCalled()
  })

  it('keeps an import candidate reviewable when explicit classification revalidation fails', async () => {
    desktop.listAccounts.mockResolvedValue(classificationAccounts)
    desktop.listClassificationRules.mockResolvedValue([storeClassificationRule])
    desktop.previewClassificationRules.mockRejectedValue(new Error('stale rule snapshot'))
    desktop.listPendingReviews.mockResolvedValueOnce(pendingBankReview).mockResolvedValue({ householdId: 'family', runs: [] })
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))

    fireEvent.click(await screen.findByRole('button', { name: 'STOREの分類ルール候補を適用' }))
    expect(await screen.findByText(/ルールを再確認できませんでした/)).toBeInTheDocument()
    const approval = screen.getByRole('checkbox', { name: 'STOREを承認' })
    expect(approval).toBeEnabled()
    expect(approval).not.toBeChecked()
    fireEvent.click(approval)
    const commit = screen.getByRole('button', { name: '承認済みを台帳へ反映' })
    expect(commit).toBeEnabled()
    fireEvent.click(commit)

    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledTimes(1))
    const decision = desktop.commitImport.mock.calls[0][1][0]
    expect(decision).not.toHaveProperty('classificationRuleId')
    expect(decision.entries.some((entry: { accountId: string }) => entry.accountId === 'family-other-expense')).toBe(true)
  })

  it.each([
    {
      name: 'Mizuho Business Web statement',
      filename: 'mizuho-business.csv',
      accountLabel: 'mizuho-business.csvの取込先銀行口座',
      accountId: 'family-bank',
      missing: 'みずほビジネスWEB 入出金明細CSVの取込先銀行口座を選択してください。',
      adapterId: 'mizuho-business-web-statement-v1',
      csv: '照会口座,番号,勘定日,（起算日）,出金（円）,入金（円）,小切手区分,残高（円）,取引区分,明細区分,金融機関名,支店名,摘要\nみずほ銀行 東京中央支店 普通 1234567,001,2026年7月2日,2026年7月1日,10000,,,-1000,振替支払,,,,ラクテンカード',
    },
    {
      name: 'Resona Web deposit/withdrawal Meisai Plus',
      filename: 'resona.csv',
      accountLabel: 'resona.csvの取込先銀行口座',
      accountId: 'family-bank',
      missing: 'りそな銀行 Web入出金明細PLUS CSVの取込先銀行口座を選択してください。',
      adapterId: 'resona-web-meisai-plus-v1',
      csv: '照会口座,番号,勘定日,（起算日）,出金金額（円）,入金金額（円）,小切手区分,残高（円）,取引区分,明細区分,金融機関名,支店名,摘要,メモ\nりそな銀行 東京支店 普通 1234567,1,2026年7月2日,2026年7月1日,10000,,,140000,出金,,,,ラクテンカード,7月分',
    },
    {
      name: 'strict personal Japanese bank ledger',
      filename: 'personal-bank.csv',
      accountLabel: 'personal-bank.csvの取込先銀行口座',
      accountId: 'family-bank',
      missing: '銀行CSVの取込先銀行口座を選択してください。',
      adapterId: 'personal-japanese-bank-ledger-v2',
      expectedAdapterVersion: '2',
      csv: '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分\n2026/07/27,ラクテンカードサービス,,204987,,100000,,,出',
    },
    {
      name: 'MUFG BizSTATION deposit/withdrawal',
      filename: 'mufg-transactions.csv',
      accountLabel: 'mufg-transactions.csvの取込先銀行口座',
      accountId: 'family-bank',
      missing: '三菱UFJ銀行 BizSTATION 入出金明細CSVの取込先銀行口座を選択してください。',
      adapterId: 'mufg-bizstation-deposit-withdrawal-v1',
      csv: '金融機関コード,金融機関名,支店コード,支店名,科目,口座番号,口座名,取引日,入払区分,取引区分,取引金額,内他店券金額,手形・小切手区分,手形・小切手番号,振込依頼人番号,振込依頼人名,仕向金融機関名,仕向支店名,摘要,EDI情報\n0005,ﾐﾂﾋﾞｼﾕ-ｴﾌｼﾞｴｲ,123,ﾄｳｷﾖ,1,0001234567,ｶｹﾌﾛｳ,080701,1,11,000000300000,000000000000,,,,ｶﾌﾞｼｷｶﾞｲｼﾔ,ﾃｽﾄｷﾞﾝｺｳ,ﾎﾝﾃﾝ,給与,',
    },
    {
      name: 'MUFG BizSTATION',
      filename: 'mufg-bizstation.csv',
      accountLabel: 'mufg-bizstation.csvの取込先銀行口座',
      accountId: 'family-bank',
      missing: '三菱UFJ銀行 BizSTATION CSVの取込先銀行口座を選択してください。',
      adapterId: 'mufg-bizstation-all-details-v1',
      csv: '1,123,東京支店,1,0,普通,0012345,カケフロウ,2026.7.1-2026.7.31,全明細,2026.7.31,12:34,,,\n2,2026.7.1,振込,給与,0,300000,300000\n8\n9,0,1,,0,300000,0,300000',
    },
    {
      name: 'PayPay', filename: 'paypay.csv', accountLabel: 'paypay.csvの取込先ウォレット口座', accountId: 'family-wallet', missing: 'PayPay履歴の取込先ウォレット口座を選択してください。', adapterId: 'paypay-history-v2', expectedAdapterVersion: '2',
      csv: 'Date & Time,Amount Outgoing (Yen),Amount Incoming (Yen),Transaction Type,Payment Option,Transaction ID,Description\n2026/07/12 12:00,1200,,Payment,PayPay Balance,pay-1,STORE',
    },
    {
      name: 'Rakuten', filename: 'rakuten.csv', accountLabel: 'rakuten.csvの取込先カード口座', accountId: 'family-card', missing: '楽天カード明細の取込先カード口座を選択してください。', adapterId: 'rakuten-enavi-v1',
      csv: '利用日,利用店名・商品名,利用者,支払方法,利用金額,7月支払金額\n2026/06/12,STORE,本人,一括,1200,1200',
    },
    {
      name: 'Amazon', filename: 'amazon.csv', accountLabel: 'amazon.csvの取込先カード口座', accountId: 'family-card', missing: 'Amazon Mastercard明細の取込先カード口座を選択してください。', adapterId: 'amazon-mastercard-statement-v1',
      csv: '田中太郎,****1234,Amazon Mastercard\n2026/06/12,STORE,1200,一括\n合計,,,1200',
    },
    {
      name: 'JCB', filename: 'myjcb.csv', accountLabel: 'myjcb.csvの取込先カード口座', accountId: 'family-card', missing: 'JCB明細の取込先カード口座を選択してください。', adapterId: 'jcb-myjcb-statement-v1',
      csv: 'JCBカードご利用代金明細\nご利用日,ご利用先など,お支払い金額(円),支払区分\n2026/06/12,架空ストア,1200,ショッピング\n,お支払い合計,1200,',
    },
    {
      name: 'SMBC Vpass', filename: 'vpass.csv', accountLabel: 'vpass.csvの取込先カード口座', accountId: 'family-card', missing: '三井住友カード（Vpass）明細の取込先カード口座を選択してください。', adapterId: 'smbc-vpass-statement-v1',
      csv: 'VPASSガイド 様,****1234,三井住友カード NL\n2026/06/12,架空ストア,1200,1,1,1200,,,,,\n,,,,,1200,,,,,',
    },
    {
      name: 'AEON Card', filename: 'aeon-card.csv', accountLabel: 'aeon-card.csvの取込先カード口座', accountId: 'family-card', missing: 'イオンカード確定明細の取込先カード口座を選択してください。', adapterId: 'aeon-card-finalized-statement-v1',
      csv: 'イオンカードご利用明細,2026年7月ご請求分\nカード会員名,架空 太郎\nカード番号,4987-****-****-1234\nご利用日,ご利用先,ご利用金額(円),支払区分,今回ご請求額(円),カード利用者,備考\n2026/06/12,架空ストア,1200,一括,1200,本人,\nお支払い合計,,,,1200,,',
    },
    {
      name: 'PayPay Card', filename: 'paypay-card.csv', accountLabel: 'paypay-card.csvの取込先カード口座', accountId: 'family-card', missing: 'PayPayカード確定明細の取込先カード口座を選択してください。', adapterId: 'paypay-card-finalized-statement-v1', expectedDueOn: '2026-07-27',
      csv: '利用日/キャンセル日,利用店名・商品名,利用者,支払区分,利用金額,手数料,支払総額,当月支払金額,翌月以降繰越金額,調整額,当月お支払日\n2026/06/12,架空ストア,本人,1回,1200,0,1200,1200,0,0,2026/07/27',
    },
  ])('requires the explicit adapter-compatible account for $name', async ({ filename, accountLabel, accountId, missing, adapterId, csv, expectedDueOn, expectedAdapterVersion }) => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File([csv], filename, { type: 'text/csv' })] } })

    const start = await screen.findByRole('button', { name: '取込開始' })
    fireEvent.click(start)
    expect(await screen.findByText(missing)).toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
    const account = screen.getByLabelText(accountLabel)
    if (accountId === 'family-card') expect(within(account).queryByRole('option', { name: '銀行' })).not.toBeInTheDocument()
    else expect(within(account).queryByRole('option', { name: 'カード' })).not.toBeInTheDocument()
    fireEvent.change(account, { target: { value: accountId } })
    fireEvent.click(start)
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId,
      adapterVersion: expectedAdapterVersion ?? '1',
      candidates: [expect.objectContaining({ accountId })],
      ...(accountId === 'family-card' ? { cardStatements: [expect.objectContaining({ cardAccountId: accountId, ...(expectedDueOn ? { issuer: 'PAYPAY_CARD', paymentDueOn: expectedDueOn } : {}) })] } : {}),
    }), expect.any(Uint8Array)))
  })

  it('stages one email attachment while retaining the exact RFC 5322 message as source evidence', async () => {
    const csv = '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分\n2026/07/27,ラクテンカードサービス,,204987,,100000,,,出'
    const boundary = 'desktop-email-boundary'
    const source = [
      'From: bank@example.test', 'To: family@example.test', 'Subject: statement', 'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`,
      'Content-Type: text/csv; name="bank.csv"', 'Content-Disposition: attachment; filename="bank.csv"',
      'Content-Transfer-Encoding: base64', '', Buffer.from(csv).toString('base64'), `--${boundary}--`, '',
    ].join('\r\n')
    const original = new TextEncoder().encode(source)
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File([original], 'statement.eml', { type: 'message/rfc822' })] } })

    expect(await screen.findByText(/添付 bank\.csv/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('statement.emlの取込先銀行口座'), { target: { value: 'family-bank' } })
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledTimes(1))
    const [request, bytes] = desktop.startImport.mock.calls[0]
    expect(request).toMatchObject({
      originalFilename: 'statement.eml', mediaType: 'message/rfc822', adapterId: 'personal-japanese-bank-ledger-v2',
      adapterVersion: '2',
      candidates: [expect.objectContaining({ accountId: 'family-bank' })],
    })
    expect(JSON.parse(request.records[0].payloadJson)).toMatchObject({ sourcePart: 'bank.csv', sourceRow: 2 })
    expect(Array.from(bytes)).toEqual(Array.from(original))
  })

  it.each([
    {
      provider: 'SBI',
      filename: 'sbi-trades.csv',
      adapterId: 'sbi-securities-trade-history-v1',
      title: 'SBI証券 取引履歴CSV',
      csv: '約定日,銘柄,取引,預り,約定数量,約定単価,受渡日,受渡金額／決済損益\n2026/07/01,7203 トヨタ自動車 東証,株式現物買,特定,100,2500,2026/07/03,250000',
    },
    {
      provider: 'Rakuten Securities',
      filename: 'rakuten-securities-trades.csv',
      adapterId: 'rakuten-securities-domestic-trade-history-v1',
      title: '楽天証券 国内株式 取引履歴CSV',
      csv: '約定日,銘柄,口座,取引,売買,信用区分,弁済期限,数量,単価,手数料,税金,諸費用,税区分,受渡金額\n2026/07/01,トヨタ自動車 7203 東証,特定,現物,買付,,,100,2500,100,10,0,源徴あり,250110',
    },
    {
      provider: 'Monex Securities',
      filename: 'monex-us-stock-history.csv',
      adapterId: 'monex-us-stock-trade-history-v1',
      title: 'マネックス証券 米国株 取引履歴CSV',
      csv: 'ティッカー＋銘柄名（または通貨名）,受渡日,約定日,取引種別,売買,口座区分,取引通貨,約定数量[株],約定値段[ドル],約定金額[ドル],約定金額[円],受渡金額[ドル],受渡金額[円],税計算用受渡金額[円],手数料(税込)[ドル],為替レート\nAAPL Apple Inc.,2026/02/19,2026/02/16,現物,買,特定,米ドル,10,200,2000,300000,2005,300750,300750,5,150',
    },
  ])('requires an explicit securities account for $provider trades and never posts a household transaction', async ({ filename, adapterId, title, csv }) => {
    desktop.listAccounts.mockResolvedValue([
      { id: 'family-bank', name: '銀行', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'broker-general', name: '証券 一般口座', accountKind: 'ASSET', accountSubtype: 'SECURITIES', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'broker-nisa', name: '証券 NISA', accountKind: 'ASSET', accountSubtype: 'SECURITIES', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-other-expense', name: 'その他', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-income', name: '収入', accountKind: 'INCOME', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
    ])
    desktop.startImport.mockResolvedValue({ runId: 'run-investment', documentId: 'document-investment', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 0, reusedExisting: false })
    desktop.commitImport.mockResolvedValue({ runId: 'run-investment', postedCount: 0 })
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'brokerage_events_import'
      ? { sourceDocumentId: 'document-investment', importedEventCount: 1, importedLegCount: 4 }
      : fallback(command, args))

    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], filename, { type: 'text/csv' })] } })

    const save = await screen.findByRole('button', { name: '証券取引に保存' })
    expect(screen.getByText(title)).toBeInTheDocument()
    expect(save).toBeDisabled()
    expect(desktop.startImport).not.toHaveBeenCalled()
    const account = screen.getByLabelText(`${filename}の取込先証券口座`)
    expect(within(account).queryByRole('option', { name: '銀行' })).not.toBeInTheDocument()
    fireEvent.change(account, { target: { value: 'broker-nisa' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId, candidates: [], cardStatements: [],
    }), expect.any(Uint8Array)))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('brokerage_events_import', { input: expect.objectContaining({ accountId: 'broker-nisa', sourceDocumentId: 'document-investment' }) }))
    expect(desktop.commitImport).toHaveBeenCalledWith('run-investment', [], null)
  })

  it('requires and applies one explicit account mapping per Money Forward institution', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const csv = [
      '計算対象,日付,内容,金額（円）,保有金融機関,大項目,中項目,メモ,振替,ID',
      '1,2026/07/12,給与,300000,MUFG,収入,給与,7月分,0,mf-1',
      '1,2026/07/13,カード利用,-1200,楽天カード,食費,食料品,昼食,0,mf-2',
    ].join('\n')
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], 'money-forward.csv', { type: 'text/csv' })] } })

    const start = await screen.findByRole('button', { name: '取込開始' })
    expect(start).toBeDisabled()
    fireEvent.change(screen.getByLabelText('money-forward.csvのMUFG取込先口座'), { target: { value: 'family-bank' } })
    expect(start).toBeDisabled()
    fireEvent.change(screen.getByLabelText('money-forward.csvの楽天カード取込先口座'), { target: { value: 'family-card' } })
    expect(start).toBeEnabled()
    fireEvent.click(start)

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId: 'money-forward-me-household-ledger-v1',
      candidates: [
        expect.objectContaining({ institutionRaw: 'MUFG', accountId: 'family-bank', direction: 'IN' }),
        expect.objectContaining({ institutionRaw: '楽天カード', accountId: 'family-card', direction: 'OUT' }),
      ],
    }), expect.any(Uint8Array)))
  })

  it('explains and disables Money Forward mapping when no Asset or Liability account exists', async () => {
    desktop.listAccounts.mockResolvedValue([
      { id: 'family-other-expense', name: 'その他', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-income', name: '収入', accountKind: 'INCOME', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
    ])
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const csv = '計算対象,日付,内容,金額（円）,保有金融機関,大項目,中項目,メモ,振替,ID\n1,2026/07/12,給与,300000,MUFG,収入,給与,,0,mf-1'
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], 'money-forward.csv', { type: 'text/csv' })] } })

    const explanation = await screen.findByText('設定ページで先に資産または負債口座を追加してください。追加するまで取込は開始できません。')
    const selector = screen.getByLabelText('money-forward.csvのMUFG取込先口座')
    const start = screen.getByRole('button', { name: '取込開始' })
    expect(selector).toBeDisabled()
    expect(selector).toHaveAttribute('aria-describedby', explanation.id)
    expect(start).toBeDisabled()
    expect(start).toHaveAttribute('aria-describedby', explanation.id)
    expect(desktop.startImport).not.toHaveBeenCalled()
  })

  it('disables Vpass staging and explains the Settings prerequisite when no card account exists', async () => {
    desktop.listAccounts.mockResolvedValue([
      { id: 'family-bank', name: '銀行', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-other-expense', name: 'その他', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
    ])
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const csv = '架空 太郎 様,4980-****-****-1234,三井住友カード(NL)\n2026/06/12,架空ストア,1200,1,1,1200,,,,,\n,,,,,1200,,,,,'
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], 'vpass.csv', { type: 'text/csv' })] } })

    expect(await screen.findByText('設定ページで先にカード口座を追加してください。追加するまで取込は開始できません。')).toBeInTheDocument()
    expect(screen.getByLabelText('vpass.csvの取込先カード口座')).toBeDisabled()
    const start = screen.getByRole('button', { name: '取込開始' })
    expect(start).toBeDisabled()
    expect(start).toHaveAttribute('aria-describedby', expect.stringMatching(/^standard-account-empty-/))
    expect(desktop.startImport).not.toHaveBeenCalled()
  })

  it('shows a blocking JCB total mismatch before staging', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const csv = 'JCBカードご利用代金明細\nご利用日,ご利用先など,お支払い金額(円)\n2026/06/12,架空ストア,1200\n,お支払い合計,999'
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], 'myjcb.csv', { type: 'text/csv' })] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('Detail sum (1200) does not match statement total (999).')
    expect(screen.getByText('確認が必要')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '取込開始' })).not.toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
  })

  it('shows a blocking Vpass total mismatch before staging', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const csv = 'VPASSガイド 様,****1234,三井住友カード NL\n2026/06/12,架空ストア,1200,1,1,1200,,,,,\n,,,,,999,,,,,'
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], 'vpass.csv', { type: 'text/csv' })] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('Detail sum (1200) does not match statement total (999).')
    expect(screen.getByText('確認が必要')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '取込開始' })).not.toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
  })

  it('defaults a signed JCB credit to REFUND even when the merchant has no refund keyword', async () => {
    let stagedCandidates: readonly Record<string, unknown>[] = []
    desktop.startImport.mockImplementation(async (request) => {
      stagedCandidates = request.candidates
      return { runId: 'run-jcb', documentId: 'document-jcb', status: 'REVIEW_REQUIRED', recordCount: request.records.length, candidateCount: request.candidates.length, reusedExisting: false }
    })
    desktop.previewImport.mockImplementation(async () => ({
      summary: { runId: 'run-jcb', documentId: 'document-jcb', status: 'REVIEW_REQUIRED', recordCount: 2, candidateCount: stagedCandidates.length, reusedExisting: false },
      source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'myjcb.csv', mediaType: 'text/csv', byteSize: 1, sha256: 'hash', audienceVisibility: 'SHARED', audienceMemberId: null },
      candidates: stagedCandidates.map((candidate) => ({ ...candidate, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] })),
    }))
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const csv = 'JCBカードご利用代金明細\nご利用日,ご利用先など,お支払い金額(円),支払区分\n2026/06/10,架空ストア,1200,ショッピング\n2026/06/12,AMAZON.CO.JP,-200,ショッピング\n,お支払い合計,1000,'
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File([csv], 'myjcb.csv', { type: 'text/csv' })] } })
    fireEvent.change(await screen.findByLabelText('myjcb.csvの取込先カード口座'), { target: { value: 'family-card' } })
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))

    const types = await screen.findAllByLabelText(/の取引種別/)
    expect(types.map((select) => (select as HTMLSelectElement).value)).toEqual(expect.arrayContaining(['CARD_PURCHASE', 'REFUND']))
    expect(stagedCandidates).toEqual(expect.arrayContaining([expect.objectContaining({ direction: 'IN', descriptionRaw: 'REFUND / ショッピング' })]))
  })

  it('keeps destination mappings independent for two bank previews in one batch', async () => {
    desktop.listAccounts.mockResolvedValue([
      { id: 'family-bank', name: '既定テスト口座', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'bank-a', name: '生活口座', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'bank-b', name: '貯蓄口座', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
      { id: 'family-other-expense', name: 'その他', accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' },
    ])
    desktop.startImport.mockImplementation(async (request) => ({ runId: `run-${request.originalFilename}`, documentId: `document-${request.originalFilename}`, status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false }))
    desktop.previewImport.mockImplementation(async (runId: string) => {
      const suffix = runId.endsWith('bank-a.csv') ? 'a' : 'b'
      return {
        summary: { runId, documentId: `document-bank-${suffix}.csv`, status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
        source: { sourceType: 'MANUAL_UPLOAD', originalFilename: `bank-${suffix}.csv`, mediaType: 'text/csv', byteSize: 1, sha256: `hash-${suffix}`, audienceVisibility: 'SHARED', audienceMemberId: null },
        candidates: [{ id: `candidate-${suffix}`, accountId: `bank-${suffix}`, occurredOn: '2026-07-12', postedOn: null, amountJpy: 100, direction: 'OUT', descriptionRaw: `STORE ${suffix}`, merchantRaw: `STORE ${suffix}`, externalTransactionId: null, extractionConfidenceBps: 10000, normalizationConfidenceBps: 10000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] }],
      }
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const header = '日付,摘要,支払い金額,預かり金額,差引残高\n'
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [
      new File([`${header}2026/07/11,STORE A,100,,10000`], 'bank-a.csv', { type: 'text/csv' }),
      new File([`${header}2026/07/12,STORE B,200,,20000`], 'bank-b.csv', { type: 'text/csv' }),
    ] } })

    fireEvent.change(await screen.findByLabelText('bank-a.csvの取込先銀行口座'), { target: { value: 'bank-a' } })
    // The first choice fills the other file of the same format; it can still be changed, and that never flows back.
    expect(screen.getByLabelText('bank-b.csvの取込先銀行口座')).toHaveValue('bank-a')
    fireEvent.change(screen.getByLabelText('bank-b.csvの取込先銀行口座'), { target: { value: 'bank-b' } })
    expect(screen.getByLabelText('bank-a.csvの取込先銀行口座')).toHaveValue('bank-a')
    fireEvent.click(screen.getByRole('button', { name: 'bank-a.csvの取込開始' }))
    fireEvent.click(screen.getByRole('button', { name: 'bank-b.csvの取込開始' }))
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledTimes(2))
    const mappedAccounts = desktop.startImport.mock.calls.map(([request]) => request.candidates[0].accountId)
    expect(mappedAccounts).toEqual(expect.arrayContaining(['bank-a', 'bank-b']))
  })

  it('requires and applies an explicit bank account for a Yucho import', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    const csv = 'お客さま口座情報\n現在高：,150000,円\n取引日,入出金明細ID,受入金額（円）,払出金額（円）,詳細1,詳細2,現在（貸付）高\n20260701,1,50000,,給与,勤務先,150000'
    fireEvent.change(input, { target: { files: [new File([csv], 'yucho.csv', { type: 'text/csv' })] } })

    const start = await screen.findByRole('button', { name: '取込開始' })
    fireEvent.click(start)
    expect(await screen.findByText('ゆうちょCSVの取込先銀行口座を選択してください。')).toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('yucho.csvのゆうちょ取込先口座'), { target: { value: 'family-bank' } })
    fireEvent.click(start)
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId: 'yucho-direct-ledger-v1',
      candidates: [expect.objectContaining({ accountId: 'family-bank' })],
    }), expect.any(Uint8Array)))
  })

  it('imports a Money Forward asset-history file as one source and one atomic non-ledger batch', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    const file = new File(['日付,合計（円）,預金・現金・暗号資産（円）,株式(現物)（円）\n2026/06/30,"8,500,000","2,000,000","3,000,000"\n2026/07/31,"8,700,000","2,100,000","3,100,000"'], 'moneyforward-assets.csv', { type: 'text/csv' })
    fireEvent.change(input, { target: { files: [file] } })

    fireEvent.click(await screen.findByRole('button', { name: '総資産履歴に保存' }))
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId: 'money-forward-me-asset-trend-v1', records: expect.arrayContaining([expect.objectContaining({ rowNumber: 2 }), expect.objectContaining({ rowNumber: 3 })]), candidates: [], cardStatements: [],
    }), expect.any(Uint8Array)))
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('aggregate_asset_history_import', { input: expect.objectContaining({ householdId: 'family', snapshots: [expect.objectContaining({ sourceDocumentId: 'document-1', sourceRow: 2, asOf: '2026-06-30' }), expect.objectContaining({ sourceDocumentId: 'document-1', sourceRow: 3, asOf: '2026-07-31' })] }) }))
    expect(desktop.commitImport).toHaveBeenCalledWith('run-1', [], null)
    expect(desktop.previewImport).toHaveBeenCalledWith('run-1')
    expect(await screen.findByText(/2時点の総資産履歴を保存しました。台帳と純資産には加算しません/)).toBeInTheDocument()
  })

  it('rolls back a newly staged Money Forward source when the atomic batch fails', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => command === 'aggregate_asset_history_import' ? Promise.reject(new Error('conflict')) : fallback(command, args))
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File(['日付,合計（円）,預金・現金・暗号資産（円）\n2026/07/31,8700000,2100000'], 'moneyforward-assets.csv', { type: 'text/csv' })] } })
    fireEvent.click(await screen.findByRole('button', { name: '総資産履歴に保存' }))

    await waitFor(() => expect(desktop.rollbackImport).toHaveBeenCalledWith('run-1'))
    expect(desktop.commitImport).not.toHaveBeenCalled()
    expect(await screen.findByText(/総資産履歴を保存できませんでした/)).toBeInTheDocument()
  })

  it('reuses an already imported Money Forward source without committing transactions again', async () => {
    desktop.startImport.mockResolvedValue({ runId: 'existing-run', documentId: 'existing-document', status: 'POSTED', recordCount: 1, candidateCount: 0, reusedExisting: true })
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command !== 'aggregate_asset_history_import') return fallback(command, args)
      const input = args?.input as { snapshots: Array<Record<string, unknown>> }
      return { createdCount: 0, reusedCount: input.snapshots.length, snapshots: input.snapshots }
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File(['日付,合計（円）,預金・現金・暗号資産（円）\n2026/07/31,8700000,2100000'], 'moneyforward-assets.csv', { type: 'text/csv' })] } })
    fireEvent.click(await screen.findByRole('button', { name: '総資産履歴に保存' }))

    expect(await screen.findByText('このMoney Forward総資産履歴はすでに取り込み済みです。')).toBeInTheDocument()
    expect(desktop.commitImport).not.toHaveBeenCalled()
    expect(desktop.rollbackImport).not.toHaveBeenCalled()
  })

  it('finalizes a reused nontransaction run left incomplete by an earlier commit failure', async () => {
    desktop.startImport.mockResolvedValue({ runId: 'retry-run', documentId: 'retry-document', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 0, reusedExisting: true })
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command !== 'aggregate_asset_history_import') return fallback(command, args)
      const input = args?.input as { snapshots: Array<Record<string, unknown>> }
      return { createdCount: 0, reusedCount: 1, snapshots: input.snapshots }
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File(['日付,合計（円）,預金・現金・暗号資産（円）\n2026/07/31,8700000,2100000'], 'moneyforward-assets.csv', { type: 'text/csv' })] } })
    fireEvent.click(await screen.findByRole('button', { name: '総資産履歴に保存' }))

    await waitFor(() => expect(desktop.commitImport).toHaveBeenCalledWith('retry-run', [], null))
    expect(desktop.rollbackImport).not.toHaveBeenCalled()
  })

  it('explicitly previews an unsupported CSV with a saved profile before staging it for review', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command !== 'delimited_parser_profiles_list') return fallback(command, args)
      const profiles = await fallback(command, args) as Array<Record<string, unknown>>
      return [...profiles, { ...profiles[0], id: 'custom-bank-2', name: 'Second profile', version: 1 }]
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    const file = new File(['Date,Description,Amount,Account\n2026/07/12,Local shop,-1200,銀行'], 'local-bank.csv', { type: 'text/csv' })
    fireEvent.change(input, { target: { files: [file] } })

    const profile = await screen.findByLabelText('local-bank.csvの読み取りプロファイル')
    expect(await screen.findByText('組み込み形式では未対応')).toBeInTheDocument()
    fireEvent.change(profile, { target: { value: 'custom-bank' } })
    fireEvent.click(screen.getByRole('button', { name: '適用してプレビュー' }))

    expect(await screen.findByText('1件の候補 / 0行を除外 / 0件のエラー')).toBeInTheDocument()
    expect(screen.getByText('取引日: Date → Date')).toBeInTheDocument()
    const destination = screen.getByLabelText('local-bank.csvの取込先口座')
    expect(destination).toHaveValue('')
    fireEvent.change(destination, { target: { value: 'family-bank' } })

    fireEvent.change(profile, { target: { value: 'custom-bank-2' } })
    expect(screen.queryByText('1件の候補 / 0行を除外 / 0件のエラー')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '取込開始' })).not.toBeInTheDocument()
    expect(screen.getByText(/もう一度実行してください/)).toBeInTheDocument()
    fireEvent.change(profile, { target: { value: 'custom-bank' } })
    fireEvent.click(screen.getByRole('button', { name: '適用してプレビュー' }))
    expect(await screen.findByText('1件の候補 / 0行を除外 / 0件のエラー')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('local-bank.csvの取込先口座'), { target: { value: 'family-bank' } })
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId: 'custom-delimited-v1', adapterVersion: 'custom-bank@2',
      candidates: [expect.objectContaining({ accountId: 'family-bank', merchantRaw: 'Local shop', amountJpy: 1200, direction: 'OUT' })],
    }), expect.any(Uint8Array)))
    expect(await screen.findByRole('button', { name: '承認済みを台帳へ反映' })).toBeDisabled()
  })

  it('rescues an unsupported CSV inline when no parser profile exists', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'delimited_parser_profiles_list') return []
      if (command === 'delimited_parser_profile_create') {
        const input = args?.input as Record<string, unknown>
        return { ...input, version: 1, createdAt: '2026-07-13T00:00:00Z', updatedAt: '2026-07-13T00:00:00Z' }
      }
      return fallback(command, args)
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const file = new File(['Date,Description,Amount\n2026/07/12,Local shop,-1200'], 'new-bank.csv', { type: 'text/csv' })
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [file] } })

    fireEvent.click(await screen.findByRole('button', { name: 'このファイルを読み取る' }))
    expect(screen.getByRole('dialog', { name: /手動マッピングで取り込む/ })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('日付列'), { target: { value: 'Date' } })
    fireEvent.change(screen.getByLabelText('支払先列'), { target: { value: 'Description' } })
    fireEvent.change(screen.getByLabelText('符号付き金額列'), { target: { value: 'Amount' } })
    fireEvent.change(screen.getByLabelText('救済取込先口座'), { target: { value: 'family-bank' } })
    expect(await screen.findByText('utf-8 ・ 区切り「,」・ 候補 1件 ・ 除外 0行 ・ エラー 0件')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '保存して取り込む' }))

    expect(await screen.findByText('1件の候補 / 0行を除外 / 0件のエラー')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId: 'custom-delimited-v1', candidates: [expect.objectContaining({ accountId: 'family-bank', merchantRaw: 'Local shop', amountJpy: 1200, direction: 'OUT' })],
    }), expect.any(Uint8Array)))
    expect(await screen.findByRole('button', { name: '承認済みを台帳へ反映' })).toBeDisabled()
  })

  it('keeps a manual CSV and PDF selection after clearing the native file input', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = screen.getByLabelText('CSV、TSV、Excel、PDF、レシート画像、ゆうちょ公式ZIP、EMLを選択') as HTMLInputElement
    const csv = new File([
      '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分\n' +
      '2026/07/27,ラクテンカードサービス,,204987,,100000,,,出',
    ], 'manual-bank.csv', { type: 'text/csv' })
    const pdf = new File(['%PDF-1.4'], 'manual-receipt.pdf', { type: 'application/pdf' })

    fireEvent.change(input, { target: { files: [csv, pdf] } })

    expect(await screen.findByText('2件のファイルを読み取りました。状態と次の操作を確認してください。')).toBeInTheDocument()
    expect(screen.getAllByText('manual-bank.csv').length).toBeGreaterThan(0)
    expect(screen.getAllByText('manual-receipt.pdf').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'PDFを解析' })).toBeInTheDocument()
    expect(input).toHaveValue('')
  })

  it('blocks custom staging when a preview has rejected error rows', async () => {
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File(['Date,Description,Amount,Account\n2026/07/12,Valid,-1200,銀行\nnot-a-date,Rejected,-500,銀行'], 'mixed.csv', { type: 'text/csv' })] } })
    const selector = await screen.findByLabelText('mixed.csvの読み取りプロファイル')
    fireEvent.change(selector, { target: { value: 'custom-bank' } })
    fireEvent.click(screen.getByRole('button', { name: '適用してプレビュー' }))

    expect(await screen.findByText('1件の候補 / 1行を除外 / 1件のエラー')).toBeInTheDocument()
    expect(screen.getByText(/エラーを解消して再プレビュー/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '取込開始' })).not.toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
  })

  it('prompts for a protected PDF password and never persists it in the import request', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command !== 'document_extract_attempt') return fallback(command, args)
      if (args?.password !== 'one-time-password') return { status: 'PASSWORD_REQUIRED', document: null }
      return {
        status: 'SUCCESS',
        document: { method: 'EMBEDDED_TEXT', text: 'スーパー\n2026/07/12\n合計 ¥1,200', confidenceBps: 9000, issues: [], regions: [{ pageNumber: 1, coordinateSpace: 'UNLOCATED', boundingBox: null, text: 'スーパー\n2026/07/12\n合計 ¥1,200', confidenceBps: 9000, provenance: 'PDF_EMBEDDED_TEXT' }] },
      }
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File(['%PDF-1.3 protected'], 'protected.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'PDFを解析' }))

    expect(await screen.findByText('このPDFはパスワードで保護されています')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('PDFパスワード'), { target: { value: 'one-time-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'ロックを解除' }))

    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledWith('document_extract_attempt', expect.objectContaining({ password: 'one-time-password' })))
    await waitFor(() => expect(desktop.startImport).toHaveBeenCalled())
    expect(desktop.startImport.mock.calls.at(-1)?.[0]).not.toHaveProperty('password')
    expect(screen.queryByLabelText('PDFパスワード')).not.toBeInTheDocument()
  })

  it('preserves multi-page scanned PDF evidence and stages only independently parseable receipt pages', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    const line = (pageNumber: number, text: string) => ({ pageNumber, coordinateSpace: 'PIXELS', boundingBox: { left: 0, top: 0, width: 100, height: 20 }, text, confidenceBps: 9000, provenance: 'TESSERACT_LINE' })
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'document_extract_attempt') return {
        status: 'SUCCESS',
        document: {
          method: 'EMBEDDED_TEXT', text: '', confidenceBps: 0, issues: ['OCR_REQUIRED'], regions: [], pageCount: 2,
          pages: [
            { pageNumber: 1, widthPixels: null, heightPixels: null, confidenceBps: 0, issues: ['OCR_REQUIRED'] },
            { pageNumber: 2, widthPixels: null, heightPixels: null, confidenceBps: 0, issues: ['OCR_REQUIRED'] },
          ],
        },
      }
      if (command === 'document_pdf_render_attempt') return {
        status: 'SUCCESS',
        pages: [1, 2].map((pageNumber) => ({ pageNumber, pageCount: 2, pageWidthPoints: 500, pageHeightPoints: 700, widthPixels: 1000, heightPixels: 1400, mediaType: 'image/png', dataUrl: 'data:image/png;base64,AA==' })),
      }
      return fallback(command, args)
    })
    desktop.paddleOcrRenderedPdfPages.mockResolvedValueOnce({
          method: 'OCR', text: 'スーパー\n2026/07/12\n合計 1,200\nCARD STATEMENT\n2026/07/01 A\n2026/07/02 B\n2026/07/03 C\n2026/07/04 D\nTOTAL 20,000', confidenceBps: 8800, issues: [], pageCount: 2,
          pages: [
            { pageNumber: 1, widthPixels: 1000, heightPixels: 1400, confidenceBps: 9200, issues: [] },
            { pageNumber: 2, widthPixels: 1000, heightPixels: 1400, confidenceBps: 8600, issues: [] },
          ],
          regions: [
            ...['スーパー', '2026/07/12', '合計 1,200'].map((text) => line(1, text)),
            ...['CARD STATEMENT', '2026/07/01 A', '2026/07/02 B', '2026/07/03 C', '2026/07/04 D', 'TOTAL 20,000'].map((text) => line(2, text)),
          ],
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File(['%PDF scan'], 'two-pages.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'PDFを解析' }))
    fireEvent.click(await screen.findByRole('button', { name: 'スキャンPDF OCR' }))

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalled())
    const request = desktop.startImport.mock.calls.at(-1)?.[0]
    expect(request.records).toHaveLength(2)
    expect(request.candidates).toEqual([expect.objectContaining({ occurredOn: '2026-07-12', amountJpy: 1200, descriptionRaw: 'Receipt document page 1' })])
    const payload = JSON.parse(request.records[0].payloadJson)
    expect(payload.extraction.pages).toHaveLength(2)
    expect(payload.receiptPages).toHaveLength(2)
    expect(await screen.findByText(/独立したレシートとして読めた1ページだけを支出候補/)).toBeInTheDocument()
  })

  it('extracts a Rakuten Shift-JIS PDF into reconciled card transactions before staging', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    const lines = [
      'ご利用代金請求明細書', '山田 太郎\t様', '楽天カード株式会社',
      '2025\t年\t09\t月ご請求金額',
      '3,000\t円\t楽天\tカード\t(Visa) ****-****-****-9127',
      'お支払日\t返済方法\t引落口座', '2025/09/29\t口座振替\tテスト銀行',
      '利用日\t利用店名\t利用者\t支払方法\t利用金額\t手数料\t/\t利息\t支払総額\t当月請求額\t翌月繰越残高',
      '2025/08/30\tSHOP A\t本人\t*\t1\t回払い\t1,200\t0\t1,200\t1,200\t0',
      '2025/08/31\tSHOP B\t本人\t*\t1\t回払い\t1,800\t0\t1,800\t1,800\t0',
    ]
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'document_extract_attempt') return {
        status: 'SUCCESS',
        document: {
          method: 'EMBEDDED_TEXT', text: lines.join('\n'), confidenceBps: 9800, issues: [], pageCount: 1,
          pages: [{ pageNumber: 1, widthPixels: null, heightPixels: null, confidenceBps: 9800, issues: [] }],
          regions: lines.map((text) => ({ pageNumber: 1, coordinateSpace: 'UNLOCATED', boundingBox: null, text, confidenceBps: 9800, provenance: 'PDF_EMBEDDED_TEXT_RKSJ' })),
        },
      }
      return fallback(command, args)
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File(['%PDF SVF'], 'statement_202509.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'PDFを解析' }))

    expect(await screen.findByText(/2件を抽出し、請求額¥3,000と照合しました/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'スキャンPDF OCR' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('statement_202509.pdfの取込先カード口座'), { target: { value: 'family-card' } })
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalledWith(expect.objectContaining({
      adapterId: 'rakuten-enavi-v1', mediaType: 'application/pdf',
      candidates: [
        expect.objectContaining({ accountId: 'family-card', occurredOn: '2025-08-30', amountJpy: 1200, merchantRaw: 'SHOP A' }),
        expect.objectContaining({ accountId: 'family-card', occurredOn: '2025-08-31', amountJpy: 1800, merchantRaw: 'SHOP B' }),
      ],
      cardStatements: [expect.objectContaining({ cardAccountId: 'family-card', issuer: 'RAKUTEN_CARD', paymentDueOn: '2025-09-29', statementAmountJpy: 3000 })],
    }), expect.any(Uint8Array)))
  })

  it('keeps a Rakuten statement-total mismatch reviewable and allows staging', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    const lines = [
      'ご利用代金請求明細書', '山田 太郎\t様', '楽天カード株式会社',
      '2025\t年\t09\t月ご請求金額',
      '2,500\t円\t楽天\tカード\t(Visa) ****-****-****-9127',
      'お支払日\t返済方法\t引落口座', '2025/09/29\t口座振替\tテスト銀行',
      '利用日\t利用店名\t利用者\t支払方法\t利用金額\t手数料\t/\t利息\t支払総額\t当月請求額\t翌月繰越残高',
      '2025/08/30\tSHOP A\t本人\t*\t1\t回払い\t3,000\t0\t3,000\t3,000\t0',
    ]
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'document_extract_attempt') return {
        status: 'SUCCESS',
        document: {
          method: 'EMBEDDED_TEXT', text: lines.join('\n'), confidenceBps: 9800, issues: [], pageCount: 1,
          pages: [{ pageNumber: 1, widthPixels: null, heightPixels: null, confidenceBps: 9800, issues: [] }],
          regions: lines.map((text) => ({ pageNumber: 1, coordinateSpace: 'UNLOCATED', boundingBox: null, text, confidenceBps: 9800, provenance: 'PDF_EMBEDDED_TEXT_RKSJ' })),
        },
      }
      return fallback(command, args)
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File(['%PDF SVF'], 'statement_mismatch.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'PDFを解析' }))

    expect(await screen.findByText(/原本PDFは変更しません/)).toBeInTheDocument()
    expect(screen.getByText('要確認・取込可能')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('statement_mismatch.pdfの取込先カード口座'), { target: { value: 'family-card' } })
    fireEvent.click(screen.getByRole('button', { name: '取込開始' }))

    await waitFor(() => expect(desktop.startImport).toHaveBeenCalled())
  })

  it.each([
    { filename: 'receipt.jpg', mediaType: 'image/jpeg', action: '画像OCR' },
    { filename: 'receipt.pdf', mediaType: 'application/pdf', action: 'PDFを解析' },
  ])('allows $action before accounts have been configured', async ({ filename, mediaType, action }) => {
    desktop.listAccounts.mockResolvedValue([])
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, {
      target: { files: [new File([mediaType === 'application/pdf' ? '%PDF receipt' : new Uint8Array([1, 2, 3])], filename, { type: mediaType })] },
    })

    const analyze = await screen.findByRole('button', { name: action })
    expect(analyze).toBeEnabled()
  })

  it('offers offline OCR when embedded Japanese PDF text uses an unsupported CMap', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'document_extract_attempt') return {
        status: 'SUCCESS',
        document: {
          method: 'EMBEDDED_TEXT', text: '', confidenceBps: 0, issues: ['OCR_REQUIRED', 'EMBEDDED_TEXT_UNSUPPORTED'], regions: [], pageCount: 3,
          pages: [1, 2, 3].map((pageNumber) => ({ pageNumber, widthPixels: null, heightPixels: null, confidenceBps: 0, issues: ['OCR_REQUIRED', 'EMBEDDED_TEXT_UNSUPPORTED'] })),
        },
      }
      return fallback(command, args)
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File(['%PDF SVF'], 'statement_202509.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'PDFを解析' }))

    expect(await screen.findByText('このPDFの埋め込み文字コードには直接対応できません。3ページを端末内OCRで読み取ってください。')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'スキャンPDF OCR' })).toBeInTheDocument()
  })

  it('clears a stale PDF password prompt when OCR fails after password acceptance', async () => {
    const fallback = nativeInvoke.getMockImplementation()!
    nativeInvoke.mockImplementation(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'document_extract_attempt') return {
        status: 'SUCCESS', document: { method: 'EMBEDDED_TEXT', text: '', confidenceBps: 0, issues: ['OCR_REQUIRED'], regions: [], pageCount: 1, pages: [{ pageNumber: 1, widthPixels: null, heightPixels: null, confidenceBps: 0, issues: ['OCR_REQUIRED'] }] },
      }
      if (command === 'document_pdf_render_attempt') return args?.password === 'accepted-once'
        ? { status: 'FAILED', pages: null }
        : { status: 'PASSWORD_REQUIRED', pages: null }
      return fallback(command, args)
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File(['%PDF protected scan'], 'protected-scan.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'PDFを解析' }))
    fireEvent.click(await screen.findByRole('button', { name: 'スキャンPDF OCR' }))
    fireEvent.change(await screen.findByLabelText('PDFパスワード'), { target: { value: 'accepted-once' } })
    fireEvent.click(screen.getByRole('button', { name: 'ロックを解除' }))

    expect(await screen.findByText('スキャンPDFを画像へ変換できませんでした。原本は台帳へ反映されていません。')).toBeInTheDocument()
    expect(screen.queryByLabelText('PDFパスワード')).not.toBeInTheDocument()
  })

  it('requires an explicit receipt match confirmation and does not post a duplicate expense', async () => {
    desktop.previewImport
      .mockResolvedValueOnce({
        summary: { runId: 'run-1', documentId: 'document-1', status: 'REVIEW_REQUIRED', recordCount: 1, candidateCount: 1, reusedExisting: false },
        source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'receipt.png', mediaType: 'image/png', byteSize: 3, sha256: 'hash', audienceVisibility: 'SHARED', audienceMemberId: null },
        candidates: [{ id: 'candidate-1', accountId: 'family-bank', occurredOn: '2026-07-12', postedOn: null, amountJpy: 1200, direction: 'OUT', descriptionRaw: 'STORE', merchantRaw: 'STORE', externalTransactionId: null, extractionConfidenceBps: 9000, normalizationConfidenceBps: 9000, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, reviewStatus: 'READY', evidenceCount: 1, evidenceRoles: ['PRIMARY'], issues: [] }],
      })
      .mockResolvedValueOnce({
        summary: { runId: 'run-1', documentId: 'document-1', status: 'POSTED', recordCount: 1, candidateCount: 1, reusedExisting: false },
        source: { sourceType: 'MANUAL_UPLOAD', originalFilename: 'receipt.png', mediaType: 'image/png', byteSize: 3, sha256: 'hash', audienceVisibility: 'SHARED', audienceMemberId: null },
        candidates: [],
      })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([1, 2, 3])], 'receipt.png', { type: 'image/png' })] } })
    fireEvent.click(await screen.findByRole('button', { name: '画像OCR' }))

    const matchButton = await screen.findByRole('button', { name: '新規支出を作らず証憑として紐付け' })
    expect(desktop.confirmReceiptMatch).not.toHaveBeenCalled()
    expect(desktop.commitImport).not.toHaveBeenCalled()
    fireEvent.click(matchButton)

    await waitFor(() => expect(desktop.confirmReceiptMatch).toHaveBeenCalledWith('family', 'candidate-1', 'purchase'))
    expect(desktop.commitImport).not.toHaveBeenCalled()
    expect(await screen.findByText('既存取引にレシート証憑を紐付けました。新しい支出は作成していません。')).toBeInTheDocument()
  })

  it('explains when OCR succeeds but the source image contains no receipt date', async () => {
    desktop.ocrDocument.mockResolvedValueOnce({
      method: 'OCR', text: 'スーパー\n合計\n￥1,050', confidenceBps: 9600, issues: [],
    })
    const { container } = render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: 'インポート' }))
    fireEvent.click(await screen.findByRole('button', { name: '一件ずつ確認して取り込む' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, {
      target: { files: [new File([new Uint8Array([1, 2, 3])], 'receipt-without-date.png', { type: 'image/png' })] },
    })
    fireEvent.click(await screen.findByRole('button', { name: '画像OCR' }))

    expect(await screen.findByText('OCRで合計金額は読み取れましたが、日付が画像にありません。日付が写った原本を選択してください。')).toBeInTheDocument()
    expect(desktop.startImport).not.toHaveBeenCalled()
  })

  it('keeps Full settings to a few closed rows with one editor per account', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    const rows = [...document.querySelectorAll<HTMLDetailsElement>('.workspace-content > details')]
    expect(rows.map((row) => [row.querySelector('summary strong')?.textContent, row.open])).toEqual([['口座・カテゴリー', false], ['バックアップ', false], ['書類と書き出し', false], ['外部サービスとファイル', false], ['アプリの更新', false]])
    expect(document.querySelectorAll('.workspace-content > section')).toHaveLength(3)
    expect([...document.querySelectorAll<HTMLDetailsElement>('.account-row')].some((row) => row.open)).toBe(false)

    const bank = screen.getByLabelText('銀行の口座名')
    const row = within(bank.closest('details')!)
    expect(row.getByRole('button', { name: '保存' })).toBeDisabled()
    desktop.updateAccountOwnership.mockClear()
    fireEvent.change(bank, { target: { value: '生活費の銀行' } })
    fireEvent.click(row.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(desktop.renameAccount).toHaveBeenCalledWith({ householdId: 'family', accountId: 'family-bank', name: '生活費の銀行' }))
    expect(desktop.updateAccountOwnership).not.toHaveBeenCalled()
  })

  it('creates a household-owned account from settings', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.change(screen.getByLabelText('新しい口座名'), { target: { value: 'ゆうちょ銀行' } })
    fireEvent.click(screen.getByRole('button', { name: '口座を追加' }))

    await waitFor(() => expect(desktop.createAccount).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', name: 'ゆうちょ銀行', accountKind: 'ASSET', accountSubtype: 'BANK', currency: 'JPY' })))
  })

  it('localizes canonical account names and OCR guidance after switching to Vietnamese', async () => {
    const { container } = render(<I18nProvider><App /></I18nProvider>)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tiếng Việt' }))

    const accountNames = Array.from(container.querySelectorAll<HTMLInputElement>('.account-editor > input'), (input) => input.value)
    expect(accountNames).toEqual(expect.arrayContaining(['Ngân hàng', 'Khác', 'Thu nhập', 'Thẻ']))
    expect(accountNames).not.toEqual(expect.arrayContaining(['銀行', 'その他']))

    fireEvent.click(screen.getByRole('button', { name: 'Thêm dữ liệu' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xem từng khoản trước khi thêm' }))
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, {
      target: { files: [new File([new Uint8Array([1, 2, 3])], 'receipt.png', { type: 'image/png' })] },
    })

    expect(await screen.findByText('Ảnh biên lai sẽ được đọc bằng OCR ngay trên thiết bị.')).toBeInTheDocument()
    expect(screen.queryByText('レシート画像を端末内OCRで読み取ります。')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    await waitFor(() => expect(container.querySelector('.google-drive-settings .drive-connect')).toBeInTheDocument())
    await waitFor(() => expect(container.querySelector('.desktop-relay input[type="url"]')).toBeInTheDocument())
    await screen.findByText('Local bank CSV')
    await waitFor(() => {
      expect(desktop.listWatchedFolders).toHaveBeenCalledWith('family')
      expect(desktop.getMobileCaptureBackgroundStatus).toHaveBeenCalledWith('family')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tiếng Nhật' }))
  })

  it('manages local household members and explains that personal is not access control', async () => {
    render(<App />)
    await screen.findByText('生協')
    openFeature('家族スペース')

    expect(screen.getByRole('heading', { name: '家族スペース' })).toBeInTheDocument()
    expect(screen.getByText(/ログイン、閲覧制限、アクセス制御ではありません/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('新しいメンバーの表示名'), { target: { value: '花子' } })
    fireEvent.change(screen.getByLabelText('新しいメンバーの続柄・メモ'), { target: { value: '母' } })
    fireEvent.click(screen.getByRole('button', { name: 'メンバーを追加' }))
    await waitFor(() => expect(desktop.createHouseholdMember).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'family', displayName: '花子', relationshipLabel: '母' })))
    expect(desktop.createHouseholdMember.mock.calls[0]?.[0]).not.toHaveProperty('sortOrder')

    fireEvent.change(screen.getByLabelText('太郎の表示名'), { target: { value: '太郎さん' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(desktop.updateHouseholdMember).toHaveBeenCalledWith({ householdId: 'family', memberId: 'taro', displayName: '太郎さん', relationshipLabel: '父', sortOrder: 0 }))
    fireEvent.click(screen.getByRole('button', { name: 'アーカイブ' }))
    await waitFor(() => expect(desktop.archiveHouseholdMember).toHaveBeenCalledWith('family', 'taro'))
  })

  it('updates account ownership and prevents a household-owned personal combination', async () => {
    render(<App />)
    await screen.findByText('生協')
    fireEvent.click(screen.getByRole('button', { name: '設定' }))

    const owner = screen.getByLabelText('銀行の所有者')
    const visibility = screen.getByLabelText('銀行の共有区分')
    expect(visibility).not.toBeDisabled()
    fireEvent.change(owner, { target: { value: 'HOUSEHOLD' } })
    expect(visibility).toBeDisabled()
    expect(visibility).toHaveValue('SHARED')
    fireEvent.click(within(owner.closest('details')!).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(desktop.updateAccountOwnership).toHaveBeenCalledWith({ householdId: 'family', accountId: 'family-bank', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' }))

    fireEvent.change(screen.getByLabelText('新しい口座名'), { target: { value: '太郎の財布' } })
    fireEvent.change(screen.getByLabelText('新しい口座の所有者'), { target: { value: 'taro' } })
    fireEvent.change(screen.getByLabelText('新しい口座の共有区分'), { target: { value: 'PERSONAL' } })
    fireEvent.click(screen.getByRole('button', { name: '口座を追加' }))
    await waitFor(() => expect(desktop.createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ name: '太郎の財布', ownershipKind: 'MEMBER', ownerMemberId: 'taro', visibility: 'PERSONAL' })))
  })

  it('creates a persisted merchant classification rule', async () => {
    render(<App />)
    await screen.findByText('生協')
    openFeature('分類ルール')
    await screen.findByRole('heading', { name: '新しいルール' })
    fireEvent.change(screen.getByLabelText('ルール名'), { target: { value: '生協を食費へ' } })
    fireEvent.change(screen.getByLabelText('店舗名の条件'), { target: { value: '生協' } })
    fireEvent.change(screen.getByLabelText('分類先カテゴリー'), { target: { value: 'family-other-expense' } })
    fireEvent.change(screen.getByLabelText('タグ'), { target: { value: '#family, #food' } })
    fireEvent.click(screen.getByRole('button', { name: 'ルールを保存' }))

    await waitFor(() => expect(desktop.createClassificationRule).toHaveBeenCalledWith(expect.objectContaining({
      householdId: 'family', name: '生協を食費へ', merchantContains: '生協', categoryAccountId: 'family-other-expense', tags: ['family', 'food'], isEnabled: true,
    })))
  })
  describe('budget carry-over into a month without budgets', () => {
    // An in-memory budget table keyed by month and category, so a repeated write replaces its row as the real upsert does.
    const categoryNames: Record<string, string> = { 'family-food-expense': '食費', 'family-other-expense': 'その他', 'family-retired-expense': '旧カテゴリー' }
    let table: Map<string, MonthlyCategoryBudgetDto>
    const seed = (month: string, categoryAccountId: string, budgetJpy: number) => {
      table.set(`${month}|${categoryAccountId}`, { householdId: 'family', month, categoryAccountId, categoryName: categoryNames[categoryAccountId] ?? categoryAccountId, budgetJpy, actualJpy: 0, remainingJpy: budgetJpy })
    }
    const rowsOf = (month: string) => [...table.values()].filter((row) => row.month === month)
    // Every write in call order: a copy as ['copy', fromMonth, toMonth], an upsert as [month, category, amount].
    const writes = () => {
      const copies = desktop.copyBudgets.mock.calls.map(([input]) => input as CopyMonthlyBudgetsInputDto)
        .map((input, index) => [desktop.copyBudgets.mock.invocationCallOrder[index], ['copy', input.fromMonth, input.toMonth]] as const)
      const upserts = desktop.upsertBudget.mock.calls.map(([input]) => input as UpsertMonthlyCategoryBudgetInputDto)
        .map((input, index) => [desktop.upsertBudget.mock.invocationCallOrder[index], [input.month, input.categoryAccountId, input.budgetJpy]] as const)
      return [...copies, ...upserts].sort(([left], [right]) => left - right).map(([, write]) => write)
    }
    const label = (locale: AppLocale) => formatMonthLabel('2026-05', locale === 'ja' ? 'ja-JP' : locale === 'vi' ? 'vi-VN' : 'en-US')

    beforeEach(() => {
      table = new Map()
      desktop.listAccounts.mockResolvedValue(classificationAccounts)
      desktop.listBudgets.mockImplementation(async (_householdId: string, month: string) => rowsOf(month))
      desktop.upsertBudget.mockImplementation(async (input: UpsertMonthlyCategoryBudgetInputDto) => {
        seed(input.month, input.categoryAccountId, input.budgetJpy)
        return table.get(`${input.month}|${input.categoryAccountId}`)
      })
      // Like the real command: one write that copies rows of current expense categories and keeps rows the month has.
      desktop.copyBudgets.mockReset().mockImplementation(async (input: CopyMonthlyBudgetsInputDto) => {
        const expenseIds = new Set(classificationAccounts.filter((account) => account.accountKind === 'EXPENSE').map((account) => account.id))
        for (const row of rowsOf(input.fromMonth)) {
          if (expenseIds.has(row.categoryAccountId) && !table.has(`${input.toMonth}|${row.categoryAccountId}`)) seed(input.toMonth, row.categoryAccountId, row.budgetJpy)
        }
        return rowsOf(input.toMonth)
      })
    })

    const openBudgets = async (locale: AppLocale = 'ja') => {
      localStorage.setItem('kakeflow.locale', locale)
      const t = (source: string) => translateText(locale, source)
      const view = render(<I18nProvider><App /></I18nProvider>)
      await screen.findByText('生協')
      openFeature(t('予算・目標'), t)
      await screen.findByText(t('カテゴリー予算'))
      return { ...view, t }
    }
    const enterBudget = (t: (source: string) => string, categoryAccountId: string, amount: string) => {
      fireEvent.change(screen.getByLabelText(t('予算カテゴリー')), { target: { value: categoryAccountId } })
      fireEvent.change(screen.getByLabelText(t('月間予算')), { target: { value: amount } })
    }

    it.each(['ja', 'en', 'vi'] as const)('warns before saving and carries every earlier budget forward before the edit (%s)', async (locale) => {
      seed('2026-05', 'family-food-expense', 60000)
      seed('2026-05', 'family-other-expense', 20000)
      const { t, container } = await openBudgets(locale)

      const fromLabel = await screen.findByText(t('予算の引き継ぎ元'))
      expect(fromLabel.parentElement).toHaveTextContent(`${t('予算の引き継ぎ元')} ${label(locale)}`)
      expect(screen.getByText(t('この月の予算はまだありません。予算を保存すると、引き継ぎ元の月のカテゴリー予算をすべてこの月にコピーしてから、変更を反映します。'))).toBeInTheDocument()
      expect(writes()).toEqual([])

      enterBudget(t, 'family-other-expense', '25000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes()).toEqual([['copy', '2026-05', '2026-07'], ['2026-07', 'family-other-expense', 25000]])
      expect(rowsOf('2026-07').map((row) => [row.categoryAccountId, row.budgetJpy])).toEqual([['family-food-expense', 60000], ['family-other-expense', 25000]])
      expect(screen.queryByText(t('予算の引き継ぎ元'))).not.toBeInTheDocument()
      await waitFor(() => expect(container.querySelectorAll('.budget-row')).toHaveLength(2))
      // The Simple Home reads the same month and rows that the page now shows.
      const home = await findBudgetMonth('2026-07', async (month) => rowsOf(month))
      expect(home.month).toBe('2026-07')
      expect(home.budgets.map((row) => row.budgetJpy)).toEqual([60000, 25000])

      // A later save in the same month is a single write.
      enterBudget(t, 'family-food-expense', '55000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      await waitFor(() => expect(desktop.upsertBudget).toHaveBeenCalledTimes(2))
      expect(writes().slice(2)).toEqual([['2026-07', 'family-food-expense', 55000]])
    })

    it('writes only the edit in a month that already has budgets', async () => {
      seed('2026-05', 'family-food-expense', 60000)
      seed('2026-07', 'family-food-expense', 70000)
      const { t } = await openBudgets()
      await waitFor(() => expect(screen.getAllByText('食費').length).toBeGreaterThan(1))
      expect(screen.queryByText(t('予算の引き継ぎ元'))).not.toBeInTheDocument()

      enterBudget(t, 'family-other-expense', '25000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes()).toEqual([['2026-07', 'family-other-expense', 25000]])
    })

    it('writes only the edit when no earlier month has budgets', async () => {
      const { t } = await openBudgets()
      expect(await screen.findByText(t('カテゴリー予算はまだありません。'))).toBeInTheDocument()
      expect(screen.queryByText(t('予算の引き継ぎ元'))).not.toBeInTheDocument()

      enterBudget(t, 'family-other-expense', '25000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes()).toEqual([['2026-07', 'family-other-expense', 25000]])
    })

    it('writes nothing when the copy fails, keeps the edit and copies again on retry', async () => {
      seed('2026-05', 'family-food-expense', 60000)
      seed('2026-05', 'family-other-expense', 20000)
      // The copy is atomic: a failed copy leaves the month without any rows.
      desktop.copyBudgets.mockImplementationOnce(async () => { throw new Error('disk full') })
      const { t } = await openBudgets()
      await screen.findByText(t('予算の引き継ぎ元'))

      enterBudget(t, 'family-other-expense', '25000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存できませんでした。'))).toBeInTheDocument()
      expect(writes()).toEqual([['copy', '2026-05', '2026-07']])
      expect(rowsOf('2026-07')).toEqual([])
      expect(screen.getByText(t('予算の引き継ぎ元'))).toBeInTheDocument()
      expect(screen.getByLabelText(t('予算カテゴリー'))).toHaveValue('family-other-expense')
      expect(screen.getByLabelText(t('月間予算'))).toHaveValue(25000)

      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes().slice(1)).toEqual([['copy', '2026-05', '2026-07'], ['2026-07', 'family-other-expense', 25000]])
      expect(rowsOf('2026-07').map((row) => [row.categoryAccountId, row.budgetJpy])).toEqual([['family-food-expense', 60000], ['family-other-expense', 25000]])
      expect(screen.queryByText(t('予算の引き継ぎ元'))).not.toBeInTheDocument()
    })

    it('writes the carry-over and the edit once when save is pressed twice', async () => {
      seed('2026-05', 'family-food-expense', 60000)
      seed('2026-05', 'family-other-expense', 20000)
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => { release = resolve })
      const copy = desktop.copyBudgets.getMockImplementation()!
      desktop.copyBudgets.mockImplementation(async (input: CopyMonthlyBudgetsInputDto) => { await gate; return copy(input) })
      const upsert = desktop.upsertBudget.getMockImplementation()!
      desktop.upsertBudget.mockImplementation(async (input: UpsertMonthlyCategoryBudgetInputDto) => { await gate; return upsert(input) })
      const { t } = await openBudgets()
      await screen.findByText(t('予算の引き継ぎ元'))

      enterBudget(t, 'family-other-expense', '25000')
      const save = screen.getByRole('button', { name: t('予算を保存') })
      // Both clicks reach the handler before React re-renders the button as disabled, as a fast double click can.
      act(() => { save.click(); save.click() })
      await act(async () => { release() })
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes()).toEqual([['copy', '2026-05', '2026-07'], ['2026-07', 'family-other-expense', 25000]])
    })

    it('shows no note and writes only the edit when no earlier budget belongs to a current expense category', async () => {
      seed('2026-05', 'family-retired-expense', 9000)
      const { t } = await openBudgets()
      expect(await screen.findByText(t('カテゴリー予算はまだありません。'))).toBeInTheDocument()
      expect(screen.queryByText(t('予算の引き継ぎ元'))).not.toBeInTheDocument()

      enterBudget(t, 'family-other-expense', '25000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes()).toEqual([['2026-07', 'family-other-expense', 25000]])
    })

    it('does not copy again after the edit was written even when the reload fails', async () => {
      seed('2026-05', 'family-food-expense', 60000)
      seed('2026-05', 'family-other-expense', 20000)
      const { t } = await openBudgets()
      await screen.findByText(t('予算の引き継ぎ元'))
      const list = desktop.listBudgets.getMockImplementation()!
      desktop.listBudgets.mockImplementationOnce(async () => { throw new Error('read failed') })

      enterBudget(t, 'family-other-expense', '25000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存できませんでした。'))).toBeInTheDocument()
      expect(writes()).toHaveLength(2)
      desktop.listBudgets.mockImplementation(list)

      enterBudget(t, 'family-food-expense', '55000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes().slice(2)).toEqual([['2026-07', 'family-food-expense', 55000]])
      expect(rowsOf('2026-07').map((row) => [row.categoryAccountId, row.budgetJpy])).toEqual([['family-food-expense', 55000], ['family-other-expense', 25000]])
    })

    it('skips an earlier budget whose category is no longer an expense category', async () => {
      seed('2026-05', 'family-food-expense', 60000)
      seed('2026-05', 'family-retired-expense', 9000)
      seed('2026-05', 'family-other-expense', 0)
      const { t } = await openBudgets()
      await screen.findByText(t('予算の引き継ぎ元'))

      enterBudget(t, 'family-food-expense', '65000')
      fireEvent.click(screen.getByRole('button', { name: t('予算を保存') }))
      expect(await screen.findByText(t('月間予算を保存しました。'))).toBeInTheDocument()
      expect(writes()).toEqual([['copy', '2026-05', '2026-07'], ['2026-07', 'family-food-expense', 65000]])
      expect(rowsOf('2026-07').map((row) => [row.categoryAccountId, row.budgetJpy])).toEqual([['family-food-expense', 65000], ['family-other-expense', 0]])
    })
  })
})
