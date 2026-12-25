import type { ImportPreview } from '../../features/import/importService'
import type { WatchedFileInboxCountsDto, WatchedFileInboxItemDto } from '../../platform'
import { localize } from '../../i18n'

export type SetState<T> = React.Dispatch<React.SetStateAction<T>>

export interface DurableFolderInboxView {
  readonly items: readonly WatchedFileInboxItemDto[]
  readonly counts: WatchedFileInboxCountsDto | null
  readonly autoScan: boolean
  readonly busy: boolean
  setAutoScan(enabled: boolean): void
  refresh(hydrate?: boolean): Promise<void>
  retry(itemId: string): Promise<void>
  ignore(itemId: string): Promise<void>
}

export const hasRakutenStatementMismatch = (item: Pick<ImportPreview, 'issues'>) => item.issues.some((issue) => issue.code === 'RAKUTEN_PDF_TOTAL_MISMATCH')

/** The statement's name as people know it, not the parser's identifier. */
export function statementLabel(adapterId: string): string {
  if (adapterId.startsWith('paypay-history')) return 'PayPay'
  if (adapterId.startsWith('paypay-card')) return localize("PayPayカード")
  if (adapterId.startsWith('rakuten')) return localize("楽天カード")
  if (adapterId.startsWith('amazon')) return 'Amazon Mastercard'
  if (adapterId.startsWith('jcb')) return 'JCB'
  if (adapterId.startsWith('smbc')) return localize("三井住友カード")
  if (adapterId.startsWith('aeon')) return localize("イオンカード")
  return localize("銀行の明細")
}
