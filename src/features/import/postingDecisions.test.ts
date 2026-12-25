import { describe, expect, it } from 'vitest'
import type { AccountDto, PreviewCandidateDto } from '../../platform/types'
import { suggestedPosting } from './postingDecisions'

const account = (id: string, accountKind: string, accountSubtype: string) => ({ id, name: id, accountKind, accountSubtype }) as unknown as AccountDto
const accounts = [account('h-cash', 'ASSET', 'CASH'), account('h-bank', 'ASSET', 'BANK'), account('h-wallet', 'ASSET', 'WALLET'), account('h-other-expense', 'EXPENSE', 'OTHER'), account('h-income', 'INCOME', 'OTHER')]
const candidate = (descriptionRaw: string, direction: 'IN' | 'OUT', accountId = 'h-wallet', merchantRaw = 'PayPay') => ({ id: 'c', accountId, direction, descriptionRaw, merchantRaw, amountJpy: 1000, calculationTarget: true, suggestedTransactionType: null, duplicateMatch: null }) as unknown as PreviewCandidateDto
const posting = (...args: Parameters<typeof candidate>) => {
  const decision = suggestedPosting(candidate(...args), accounts, 'h')
  return [decision.transactionType, decision.calculationTarget, ...decision.entries.map((entry) => `${entry.side} ${entry.accountId}`)]
}

describe('suggestedPosting for wallets', () => {
  it('treats a top-up and a withdrawal as transfers with the bank, outside income and spending', () => {
    expect(posting('Top-Up', 'IN')).toEqual(['TRANSFER', false, 'DEBIT h-wallet', 'CREDIT h-bank'])
    expect(posting('Bank Transfer', 'OUT')).toEqual(['TRANSFER', false, 'DEBIT h-bank', 'CREDIT h-wallet'])
  })
  it('takes the bank the top-up names when the household has it', () => {
    const own = [...accounts, { ...account('h-second', 'ASSET', 'BANK'), name: 'テスト銀行' }]
    const from = (bank: string) => suggestedPosting(candidate('Top-Up', 'IN', 'h-wallet', bank), own, 'h').entries.find((entry) => entry.side === 'CREDIT')?.accountId
    expect(from('テスト銀行')).toBe('h-second')
    expect(from('別の銀行')).toBe('h-bank')
  })
  it('leaves payments, refunds, and the same words on other accounts alone', () => {
    expect(posting('Payment', 'OUT')[0]).toBe('EXPENSE')
    expect(posting('Refund', 'IN')[0]).toBe('REFUND')
    expect(posting('Bank Transfer', 'OUT', 'h-bank', 'テスト商店')[0]).toBe('EXPENSE')
  })
})
