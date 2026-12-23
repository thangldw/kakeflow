import type { AccountDto, PlatformClient, TransactionDetailDto, UpdatePostedTransactionInputDto } from '../../platform/types'

export type LedgerEditClient = Pick<PlatformClient, 'getTransactionDetail' | 'updateTransaction'>

export interface LedgerChange {
  readonly calculationTarget?: boolean
  readonly categoryAccount?: AccountDto
  /** A member id, or null for the whole household. */
  readonly attributedMemberId?: string | null
}

/** The full update the ledger expects, with only the requested change applied. Throws when the type has no category. */
export function updateInputFromDetail(detail: TransactionDetailDto, change: LedgerChange): UpdatePostedTransactionInputDto {
  const categoryShape = detail.transactionType === 'INCOME' || detail.transactionType === 'INTEREST'
    ? { side: 'CREDIT' as const, kind: 'INCOME' }
    : detail.transactionType === 'REFUND'
      ? { side: 'CREDIT' as const, kind: 'EXPENSE' }
      : detail.transactionType === 'EXPENSE' || detail.transactionType === 'CARD_PURCHASE' || detail.transactionType === 'FEE'
        ? { side: 'DEBIT' as const, kind: 'EXPENSE' }
        : null
  if (change.categoryAccount && (!categoryShape || change.categoryAccount.accountKind !== categoryShape.kind)) throw new Error('CATEGORY_NOT_SUPPORTED')
  const entries = detail.entries.map((entry) => change.categoryAccount && entry.side === categoryShape?.side && entry.accountKind === categoryShape.kind
    ? { id: entry.id, accountId: change.categoryAccount.id, side: entry.side, amountJpy: entry.amountJpy }
    : { id: entry.id, accountId: entry.accountId, side: entry.side, amountJpy: entry.amountJpy })
  if (change.categoryAccount && !entries.some((entry, index) => entry.accountId === change.categoryAccount?.id && detail.entries[index]?.accountId !== entry.accountId)) throw new Error('CATEGORY_ENTRY_NOT_FOUND')
  return {
    householdId: detail.householdId, transactionId: detail.id, occurredOn: detail.occurredOn, postedOn: detail.postedOn,
    transactionType: detail.transactionType, payee: detail.payee, description: detail.description,
    calculationTarget: change.calculationTarget ?? detail.calculationTarget,
    attributionKind: change.attributedMemberId === undefined ? detail.attributionKind : change.attributedMemberId === null ? 'HOUSEHOLD' : 'MEMBER',
    attributedMemberId: change.attributedMemberId === undefined ? detail.attributedMemberId : change.attributedMemberId,
    audienceVisibility: detail.audienceVisibility, audienceMemberId: detail.audienceMemberId,
    entries,
  }
}

/** Applies one change to many posted transactions, one at a time, and reports progress. Rows the ledger refuses are skipped. */
export async function changeTransactions(client: LedgerEditClient, householdId: string, transactionIds: readonly string[], change: LedgerChange, onProgress: (done: number) => void = () => undefined): Promise<{ readonly updated: number; readonly skipped: number }> {
  let updated = 0, skipped = 0
  for (const transactionId of transactionIds) {
    try {
      const detail = await client.getTransactionDetail(householdId, transactionId)
      await client.updateTransaction(updateInputFromDetail(detail, change))
      updated += 1
    } catch { skipped += 1 }
    onProgress(updated + skipped)
  }
  return { updated, skipped }
}
