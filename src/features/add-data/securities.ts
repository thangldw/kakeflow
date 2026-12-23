import type { BrokerageEventCandidate, PortfolioSnapshotCandidate } from '../../ingestion'
import { createBrokeragePlatform, mapBrokerageEventsImport, type BrokerageEventDto } from '../investments/brokeragePlatform'
import { createPortfolioPlatform, mapPortfolioSnapshotImport } from '../investments/portfolioPlatform'
import { builtInAdapterVersion, isBrokerageTransactionAdapter } from '../import/importAccountRequirements'
import { sha256Text, type ImportPreview } from '../import/importService'
import type { AddDataClient, AddFileContext, FileOutcome } from './addData'

export type SecuritiesClient = Pick<ReturnType<typeof createBrokeragePlatform>, 'importEvents' | 'queryHistory'> & Pick<ReturnType<typeof createPortfolioPlatform>, 'importSnapshot' | 'listSnapshots'>

export const securitiesPlatform: SecuritiesClient = { ...createBrokeragePlatform(), ...createPortfolioPlatform() }

const ofKind = <T,>(records: readonly unknown[], kind: string) => records.filter((record): record is T => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === kind)

export function isSecuritiesFile(adapterId: string | undefined): boolean {
  return adapterId === 'securities-asset-snapshot-v1' || isBrokerageTransactionAdapter(adapterId as Parameters<typeof isBrokerageTransactionAdapter>[0])
}

type Trade = Pick<BrokerageEventCandidate, 'eventType' | 'tradeDate' | 'settlementDate' | 'instrumentCode' | 'instrumentName' | 'accountType' | 'currency' | 'quantity' | 'settlementAmount'>
const tradeKey = (trade: Trade) => JSON.stringify([trade.eventType, trade.tradeDate ?? trade.settlementDate, trade.instrumentCode || trade.instrumentName, trade.accountType, trade.currency, trade.quantity, trade.settlementAmount])

/** Histories saved on different days overlap. Each trade already kept answers for one equal trade, so two real ones stay two. */
export function newTrades(trades: readonly BrokerageEventCandidate[], kept: readonly BrokerageEventDto[]): readonly BrokerageEventCandidate[] {
  const left = new Map<string, number>()
  for (const trade of kept) left.set(tradeKey(trade), (left.get(tradeKey(trade)) ?? 0) + 1)
  return trades.filter((trade) => {
    const count = left.get(tradeKey(trade)) ?? 0
    if (count > 0) left.set(tradeKey(trade), count - 1)
    return count === 0
  })
}

/** Keeps a securities file with the investments. It never touches income or spending. */
export async function addSecurities(item: ImportPreview, bytes: Uint8Array, accountId: string, householdId: string, client: AddDataClient, securities: NonNullable<AddFileContext['securities']>): Promise<FileOutcome> {
  const adapterId = item.detectedAdapterId!
  const [snapshot] = ofKind<PortfolioSnapshotCandidate>(item.parsed!.records, 'portfolio-snapshot')
  const trades = ofKind<BrokerageEventCandidate>(item.parsed!.records, 'brokerage-event')
  // Without a date the holdings could not be put in order with the others.
  const asOf = snapshot && (snapshot.asOf ?? item.sourceModifiedAt ?? null)
  if (snapshot ? !asOf || snapshot.marketValueJpy === null : trades.length === 0) return { kind: 'UNREADABLE' }
  const skipped = item.parsed!.metadata?.skipped
  let openRun: string | null = null
  try {
    const fresh = snapshot ? [] : newTrades(trades, (await securities.queryHistory({ householdId, accountId })).events)
    if (!snapshot && fresh.length === 0) return { kind: 'KNOWN' }
    const runId = globalThis.crypto.randomUUID()
    const records = await Promise.all((snapshot ? [snapshot] : fresh).map(async (record) => {
      const payloadJson = JSON.stringify(record)
      return { id: globalThis.crypto.randomUUID(), rowNumber: record.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson }
    }))
    const started = await client.startImport({
      runId, documentId: globalThis.crypto.randomUUID(), householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename,
      mediaType: item.mediaType ?? 'text/csv', byteSize: bytes.byteLength, sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null,
      adapterId, adapterVersion: builtInAdapterVersion(adapterId), records, audienceVisibility: 'SHARED', audienceMemberId: null, candidates: [], cardStatements: [],
    }, bytes)
    if (started.status === 'POSTED') return { kind: 'KNOWN' }
    if (!started.reusedExisting) openRun = started.runId
    if (snapshot) {
      const there = started.reusedExisting && (await securities.listSnapshots(householdId)).some((kept) => kept.sourceDocumentId === started.documentId)
      if (!there) await securities.importSnapshot(mapPortfolioSnapshotImport({ ...snapshot, asOf: asOf! }, { snapshotId: globalThis.crypto.randomUUID(), householdId, accountId, sourceDocumentId: started.documentId }))
    } else await securities.importEvents(mapBrokerageEventsImport(fresh, { householdId, accountId, sourceDocumentId: started.documentId, idPrefix: runId }))
    // From here on the investments point at this file: it has to stay even if the last step fails.
    openRun = null
    const review = await client.previewImport(started.runId)
    await client.commitImport(started.runId, [], review.expectedConnectorBinding)
    return snapshot
      ? { kind: 'INVESTMENT', accountId, holdings: snapshot.positions.length, valueJpy: snapshot.marketValueJpy, trades: 0, skipped: 0 }
      : { kind: 'INVESTMENT', accountId, holdings: 0, valueJpy: null, trades: fresh.length, skipped: typeof skipped === 'number' ? skipped : 0 }
  } catch (error) {
    if (openRun) await client.rollbackImport(openRun).catch(() => undefined)
    throw error
  }
}
