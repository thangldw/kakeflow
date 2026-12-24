import type { AccountDto, PreviewCandidateDto, StartImportDto, TransactionRowDto } from '../../platform/types'
import { ownBankFor } from '../import/bankMovements'
import { suggestedPosting } from '../import/postingDecisions'

type Candidate = StartImportDto['candidates'][number]
/** A top-up shows up at the bank within days, over a weekend at most. */
const DAYS_APART = 4
const isWalletSide = (row: TransactionRowDto) => /^(?:top-up|bank transfer|チャージ)$/i.test((row.description ?? '').normalize('NFKC').trim())
const daysBetween = (left: string, right: string) => Math.abs(Date.parse(left) - Date.parse(right)) / 86_400_000

/**
 * Money moved between own accounts is written down by both sides, and the ledger's duplicate check only looks at
 * payments. Each transfer already in the books answers for one line: the same line of an overlapping file, or the
 * other side of it in the file of the bank or wallet.
 */
export function withoutKnownTransfers(candidates: readonly Candidate[], accounts: readonly AccountDto[], householdId: string, history: readonly TransactionRowDto[]): readonly Candidate[] {
  const subtype = new Map(accounts.map((account) => [account.id, account.accountSubtype]))
  const open = history.filter((row) => row.transactionType === 'TRANSFER' || row.transactionType === 'CARD_PAYMENT')
  const take = (matches: (row: TransactionRowDto) => boolean) => {
    const index = open.findIndex(matches)
    if (index >= 0) open.splice(index, 1)
    return index >= 0
  }
  const moves = new Map(candidates.flatMap((candidate) => {
    try {
      const posting = suggestedPosting({ ...candidate, duplicateMatch: null } as unknown as PreviewCandidateDto, accounts, householdId)
      return posting.transactionType === 'TRANSFER' || posting.transactionType === 'CARD_PAYMENT' ? [[candidate.id, posting] as const] : []
    } catch { return [] }
  }))
  const known = new Set<string>()
  for (const candidate of candidates) {
    if (moves.has(candidate.id) && take((row) => row.occurredOn === candidate.occurredOn && row.amountJpy === candidate.amountJpy
      && (candidate.direction === 'OUT' ? row.creditAccountId : row.debitAccountId) === candidate.accountId)) known.add(candidate.id)
  }
  // Told by the household's other bank: its line names the bank this file comes from.
  for (const candidate of candidates) {
    if (known.has(candidate.id) || subtype.get(candidate.accountId ?? '') !== 'BANK') continue
    if (take((row) => row.transactionType === 'TRANSFER' && row.amountJpy === candidate.amountJpy && daysBetween(row.occurredOn, candidate.occurredOn) <= DAYS_APART
      && (candidate.direction === 'OUT' ? row.creditAccountId : row.debitAccountId) === candidate.accountId
      && ownBankFor(row.payee ?? '', accounts)?.id === candidate.accountId)) known.add(candidate.id)
  }
  for (const candidate of candidates) {
    const move = moves.get(candidate.id)
    if (!move || known.has(candidate.id)) continue
    const fromWallet = subtype.get(candidate.accountId ?? '') === 'WALLET'
    const side = candidate.direction === 'OUT' ? 'DEBIT' : 'CREDIT'
    const other = move.entries.find((entry) => entry.side === side)?.accountId
    const wallet = fromWallet ? candidate.accountId : other
    if (subtype.get(wallet ?? '') !== 'WALLET') continue
    const intoWallet = fromWallet === (candidate.direction === 'IN')
    if (take((row) => isWalletSide(row) !== fromWallet && row.amountJpy === candidate.amountJpy && daysBetween(row.occurredOn, candidate.occurredOn) <= DAYS_APART
      && (intoWallet ? row.debitAccountId : row.creditAccountId) === wallet)) known.add(candidate.id)
  }
  return candidates.filter((candidate) => !known.has(candidate.id))
}
