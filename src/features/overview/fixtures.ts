import type { AccountDto, TransactionRowDto } from '../../platform/types'

const account = (id: string, name: string): AccountDto => ({ id, name, accountKind: 'EXPENSE', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
export const testAccounts = [account('family-food', '食費'), account('family-daily', '日用品'), account('family-other-expense', 'その他')]

let next = 0
export function payment(occurredOn: string, payee: string, amountJpy: number, categoryAccountId = 'family-food', extra: Partial<TransactionRowDto> = {}): TransactionRowDto {
  next += 1
  return {
    id: `t${next}`, occurredOn, postedOn: null, transactionType: 'EXPENSE', payee, description: null, amountJpy, status: 'POSTED', calculationTarget: true,
    debitAccountId: categoryAccountId, debitAccountName: null, creditAccountId: 'wallet', creditAccountName: 'PayPay', categoryAccountId, categoryName: testAccounts.find((item) => item.id === categoryAccountId)?.name ?? null,
    attributionKind: 'HOUSEHOLD', attributedMemberId: null, attributedMemberName: null, audienceVisibility: 'SHARED', audienceMemberId: null, audienceMemberName: null, labels: [], tags: [], ...extra,
  }
}
