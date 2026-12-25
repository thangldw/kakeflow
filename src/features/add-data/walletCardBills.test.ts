import { describe, expect, it } from 'vitest'
import type { AccountDto, StartImportDto, TransactionRowDto } from '../../platform/types'
import { suggestedPosting } from '../import/postingDecisions'
import { withoutKnownTransfers } from './knownTransfers'
import { markWalletCardBills } from './walletCardBills'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
const accounts = [account('cash', '現金', 'ASSET', 'CASH'), account('bank', '三菱UFJ銀行', 'ASSET', 'BANK'), account('wallet', 'PayPay', 'ASSET', 'WALLET'), account('h-other-expense', 'その他', 'EXPENSE', 'OTHER'), account('h-income', '収入', 'INCOME', 'OTHER')]
type Candidate = StartImportDto['candidates'][number]
const bill = (amountJpy: number, occurredOn = '2026-01-27', merchantRaw = 'PAYPAYカ-ド') => ({ id: `${amountJpy}`, accountId: 'bank', merchantRaw, descriptionRaw: merchantRaw, direction: 'OUT', amountJpy, occurredOn, calculationTarget: true, suggestedTransactionType: null, duplicateMatch: null }) as unknown as Candidate
const row = (transactionType: string, amountJpy: number, occurredOn: string) => ({ transactionType, amountJpy, occurredOn, debitAccountId: transactionType === 'REFUND' ? 'wallet' : 'x', creditAccountId: transactionType === 'REFUND' ? 'x' : 'wallet' }) as TransactionRowDto
const past = [row('EXPENSE', 9000, '2025-12-03'), row('EXPENSE', 2000, '2025-12-20'), row('REFUND', 1000, '2025-12-21')]
const types = (items: readonly Candidate[], own = accounts, history = past) => markWalletCardBills(items, own, history).map((item) => item.suggestedTransactionType)

describe('PayPay Card bills at the bank', () => {
  it('are transfers to the wallet when the wallet already told the payments, both cards of the day together', () => {
    const marked = markWalletCardBills([bill(6000), bill(4000)], accounts, past)
    const posting = suggestedPosting({ ...marked[0], duplicateMatch: null } as never, accounts, 'h')
    expect(posting).toMatchObject({ transactionType: 'TRANSFER', calculationTarget: false, entries: [{ accountId: 'wallet', side: 'DEBIT' }, { accountId: 'bank', side: 'CREDIT' }] })
    expect(marked[1]).toMatchObject({ suggestedTransactionType: 'TRANSFER', calculationTarget: false })
  })
  it('stay spending when the wallet knows nothing of them or of far less or more', () => {
    expect(types([bill(10000)], accounts, [])).toEqual([null])
    expect(types([bill(20000)])).toEqual([null])
    expect(types([bill(2000)])).toEqual([null])
    expect(types([bill(10000, '2026-02-27')])).toEqual([null])
  })
  it('leave a card that is in the books, and other lines, alone', () => {
    expect(types([bill(10000)], [...accounts, account('card', 'PayPayカード', 'LIABILITY', 'CREDIT_CARD')])).toEqual([null])
    expect(types([bill(10000, '2026-01-27', 'PayPay銀行カード')])).toEqual([null])
    expect(types([bill(10000, '2026-01-27', 'テスト商店')])).toEqual([null])
  })
  it('are not booked again from an overlapping file', () => {
    const booked = { transactionType: 'TRANSFER', amountJpy: 10000, occurredOn: '2026-01-27', debitAccountId: 'wallet', creditAccountId: 'bank' } as TransactionRowDto
    expect(withoutKnownTransfers(markWalletCardBills([bill(10000)], accounts, past), accounts, 'h', [...past, booked])).toEqual([])
  })
})
