import { useState } from 'react'
import { sha256Text } from '../../features/import/importService'
import type { ImportPreview } from '../../features/import/importService'
import { mapPortfolioSnapshotImport } from '../../features/investments/portfolioPlatform'
import { mapBrokerageEventsImport } from '../../features/investments/brokeragePlatform'
import { mapAggregateAssetSnapshotImport } from '../../features/investments/aggregateAssetHistoryPlatform'
import type { AggregateAssetSnapshotCandidate, BrokerageEventCandidate, PortfolioSnapshotCandidate } from '../../ingestion'
import { platformClient } from '../../platform'
import type { AccountDto } from '../../platform'
import { localize } from '../../i18n'
import { builtInAdapterVersion, dedicatedBrokerageImport, isBrokerageTransactionAdapter } from '../../features/import/importAccountRequirements'
import { aggregateAssetHistoryPlatform, brokeragePlatform, portfolioPlatform } from '../platforms'
import type { ImportMappings } from './useImportMappings'
import type { StartTrackedImport } from './startTrackedImport'

export type InvestmentImports = ReturnType<typeof useInvestmentImports>

/** Files that go to the investment records instead of the ledger: holdings, trades and total-asset history. */
export function useInvestmentImports({ householdId, accounts, effectiveBrokerageAccountFor, startTrackedImport, setActiveRun, setNotice, onChanged }: { readonly householdId: string | null; readonly accounts: readonly AccountDto[]; readonly effectiveBrokerageAccountFor: ImportMappings['effectiveBrokerageAccountFor']; readonly startTrackedImport: StartTrackedImport; readonly setActiveRun: (id: string | null) => void; readonly setNotice: (notice: string) => void; readonly onChanged: () => void }) {
  const [portfolioImported, setPortfolioImported] = useState<ReadonlySet<string>>(() => new Set())
  const [aggregateAssetImported, setAggregateAssetImported] = useState<ReadonlySet<string>>(() => new Set())

  const importPortfolioSnapshot = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || item.detectedAdapterId !== 'securities-asset-snapshot-v1' || !item.parsed) return
    const securitiesAccount = accounts.find((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'SECURITIES')
    if (!securitiesAccount) { setNotice(localize("先に設定で証券口座を追加してください。")); return }
    const snapshot = item.parsed.records.find((record): record is PortfolioSnapshotCandidate => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === 'portfolio-snapshot')
    if (!snapshot) { setNotice(localize("資産スナップショットを正規化できませんでした。")); return }
    setActiveRun(item.id); setNotice('')
    try {
      const runId = crypto.randomUUID(); const documentId = crypto.randomUUID(); const recordId = crypto.randomUUID()
      const payloadJson = JSON.stringify(snapshot)
      const started = await startTrackedImport(item, {
        runId, documentId, householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename,
        mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength, sha256: item.id,
        sourceModifiedAt: item.sourceModifiedAt ?? null, adapterId: item.detectedAdapterId, adapterVersion: builtInAdapterVersion(item.detectedAdapterId),
        records: [{ id: recordId, rowNumber: snapshot.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson }],
        audienceVisibility: 'SHARED', audienceMemberId: null,
        candidates: [], cardStatements: [],
      }, item.fileBytes)
      if (!started.reusedExisting) {
        await portfolioPlatform.importSnapshot(mapPortfolioSnapshotImport(snapshot, { snapshotId: crypto.randomUUID(), householdId, accountId: securitiesAccount.id, sourceDocumentId: started.documentId }))
      }
      if (started.status !== 'POSTED') {
        const review = await platformClient.previewImport(started.runId)
        await platformClient.commitImport(started.runId, [], review.expectedConnectorBinding)
      }
      setPortfolioImported((current) => new Set([...current, item.id])); onChanged()
      setNotice(started.reusedExisting ? localize("この資産スナップショットはすでに取り込み済みです。") : localize(`${snapshot.positions.length}銘柄の資産スナップショットを保存しました。`))
    } catch { setNotice(localize("資産スナップショットを保存できませんでした。証券口座と原本を確認してください。")) }
    finally { setActiveRun(null) }
  }

  const importBrokerageHistory = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || !isBrokerageTransactionAdapter(item.detectedAdapterId) || !item.parsed) return
    const dedicatedImport = dedicatedBrokerageImport(item.detectedAdapterId)
    const securitiesAccount = effectiveBrokerageAccountFor(item)
    if (!securitiesAccount) { setNotice(dedicatedImport?.missingAccountMessage ?? localize("先に設定で証券口座を追加してください。")); return }
    const events = item.parsed.records.filter((record): record is BrokerageEventCandidate => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === 'brokerage-event')
    if (events.length === 0) { setNotice(localize("証券取引を正規化できませんでした。")); return }
    setActiveRun(item.id); setNotice('')
    try {
      const runId = crypto.randomUUID(); const documentId = crypto.randomUUID()
      const records = await Promise.all(events.map(async (event) => { const payloadJson = JSON.stringify(event); return { id: crypto.randomUUID(), rowNumber: event.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson } }))
      const started = await startTrackedImport(item, { runId, documentId, householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename, mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength, sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, adapterId: item.detectedAdapterId!, adapterVersion: builtInAdapterVersion(item.detectedAdapterId!), audienceVisibility: 'SHARED', audienceMemberId: null, records, candidates: [], cardStatements: [] }, item.fileBytes)
      if (!started.reusedExisting) {
        await brokeragePlatform.importEvents(mapBrokerageEventsImport(events, { householdId, accountId: securitiesAccount.id, sourceDocumentId: started.documentId, idPrefix: runId }))
      }
      if (started.status !== 'POSTED') {
        const review = await platformClient.previewImport(started.runId)
        await platformClient.commitImport(started.runId, [], review.expectedConnectorBinding)
      }
      setPortfolioImported((current) => new Set([...current, item.id])); onChanged()
      setNotice(started.reusedExisting ? localize("この証券取引ファイルはすでに取り込み済みです。") : localize(`${events.length}件の証券取引を保存しました。`))
    } catch { setNotice(localize("証券取引を保存できませんでした。口座、通貨、原本の合計を確認してください。")) }
    finally { setActiveRun(null) }
  }

  const importAggregateAssetHistory = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || item.detectedAdapterId !== 'money-forward-me-asset-trend-v1' || !item.parsed) return
    const snapshots = item.parsed.records.filter((record): record is AggregateAssetSnapshotCandidate => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === 'aggregate-asset-snapshot')
    if (snapshots.length === 0) { setNotice(localize("Money Forwardの総資産履歴を正規化できませんでした。")); return }
    setActiveRun(item.id); setNotice('')
    let newRunId: string | null = null
    let batchPersisted = false
    try {
      const runId = crypto.randomUUID(); const documentId = crypto.randomUUID()
      const records = await Promise.all(snapshots.map(async (snapshot) => { const payloadJson = JSON.stringify(snapshot); return { id: crypto.randomUUID(), rowNumber: snapshot.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson } }))
      const started = await startTrackedImport(item, { runId, documentId, householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename, mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength, sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, adapterId: item.detectedAdapterId, adapterVersion: builtInAdapterVersion(item.detectedAdapterId), audienceVisibility: 'SHARED', audienceMemberId: null, records, candidates: [], cardStatements: [] }, item.fileBytes)
      if (!started.reusedExisting) newRunId = started.runId
      const result = await aggregateAssetHistoryPlatform.importHistory({ householdId, snapshots: snapshots.map((snapshot) => mapAggregateAssetSnapshotImport(snapshot, { id: crypto.randomUUID(), householdId, sourceDocumentId: started.documentId })) })
      batchPersisted = true
      if (started.status !== 'POSTED') {
        const review = await platformClient.previewImport(started.runId)
        await platformClient.commitImport(started.runId, [], review.expectedConnectorBinding)
      }
      setAggregateAssetImported((current) => new Set([...current, item.id])); onChanged()
      setNotice(result.reusedCount === snapshots.length ? localize("このMoney Forward総資産履歴はすでに取り込み済みです。") : localize(`${result.createdCount}時点の総資産履歴を保存しました。台帳と純資産には加算しません。`))
    } catch {
      if (newRunId && !batchPersisted) { try { await platformClient.rollbackImport(newRunId) } catch { /* retain the primary import error */ } }
      setNotice(localize("Money Forward総資産履歴を保存できませんでした。同じ日付の値と原本行を確認してください。"))
    }
    finally { setActiveRun(null) }
  }

  return { portfolioImported, aggregateAssetImported, importPortfolioSnapshot, importBrokerageHistory, importAggregateAssetHistory }
}
