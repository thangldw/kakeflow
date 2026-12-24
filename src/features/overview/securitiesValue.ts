import type { DashboardMonthlyTotalsDto, TransactionRowDto } from '../../platform/types'
import type { PortfolioSnapshotSummaryDto } from '../investments/portfolioPlatform'

type Snapshot = Pick<PortfolioSnapshotSummaryDto, 'accountId' | 'asOf' | 'marketValueJpy'>
type Row = Pick<TransactionRowDto, 'occurredOn' | 'amountJpy' | 'debitAccountId' | 'creditAccountId'>

/**
 * The ledger only knows how much money went into a securities account, not what it is worth. The latest holdings file up to
 * the month's end replaces what the ledger had on that day; money moved later still counts on top.
 */
export function securitiesGain(snapshots: readonly Snapshot[], rows: readonly Row[], until: string): number {
  const latest = new Map<string, Snapshot>()
  for (const snapshot of snapshots) {
    if (snapshot.asOf.slice(0, 10) <= until && snapshot.asOf > (latest.get(snapshot.accountId)?.asOf ?? '')) latest.set(snapshot.accountId, snapshot)
  }
  let gain = 0
  for (const { accountId, asOf, marketValueJpy } of latest.values()) {
    const inLedger = rows.filter((row) => row.occurredOn <= asOf.slice(0, 10))
      .reduce((sum, row) => sum + (row.debitAccountId === accountId ? row.amountJpy : 0) - (row.creditAccountId === accountId ? row.amountJpy : 0), 0)
    gain += marketValueJpy - inLedger
  }
  return gain
}

/** Keeps the plain ledger figures when the investments cannot be read. */
export async function withSecurities(dashboard: DashboardMonthlyTotalsDto, listSnapshots: () => Promise<readonly Snapshot[]>, loadRows: (toDate: string) => Promise<readonly Row[]>): Promise<DashboardMonthlyTotalsDto> {
  try {
    const until = dashboard.netWorthAsOf
    const snapshots = (await listSnapshots()).filter((snapshot) => snapshot.asOf.slice(0, 10) <= until)
    if (snapshots.length === 0) return dashboard
    const gain = securitiesGain(snapshots, await loadRows(until), until)
    return { ...dashboard, assetsJpy: dashboard.assetsJpy + gain, netWorthJpy: dashboard.netWorthJpy + gain }
  } catch { return dashboard }
}
