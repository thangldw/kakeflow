import type { TransactionLabelDto } from '../platform'

export const TRANSACTIONS_HEADING_ID = 'transactions-page-heading'

export const transactionLabelNames: Readonly<Record<TransactionLabelDto, string>> = {
  SUBSCRIPTION: 'サブスク', RECURRING: '定期', TAX_DEDUCTIBLE: '税控除', REIMBURSABLE: '立替',
  UNUSUAL: '通常外', SHARED_EXPENSE: '共通支出', PRIVATE_EXPENSE: '個人支出',
}
