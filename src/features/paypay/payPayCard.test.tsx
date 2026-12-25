import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, CreateManualTransactionInputDto, TransactionPageRequestDto, UpdatePostedTransactionInputDto } from '../../platform/types'
import { keepPayPayCardSeparate, separatePayPayCard, walletHidesCard, type PayPayCardClient } from './payPayCard'
import { mapParsedImportToStartImport } from '../import/importMapper'
import { previewImportFiles, sha256Text } from '../import/importService'
import { PayPayCardOffer } from './PayPayCardOffer'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
type Entry = { id: string; accountId: string; side: 'DEBIT' | 'CREDIT'; amountJpy: number }
interface Booked { occurredOn: string; transactionType: string; payee: string | null; description: string | null; calculationTarget: boolean; entries: readonly Entry[]; row?: number }

/** Keeps the rules of the real ledger that matter here: balanced, bills are locked, a card purchase needs a card. */
function ledger() {
  const accounts = [account('bank', '銀行', 'ASSET', 'BANK'), account('wallet', 'ウォレット', 'ASSET', 'WALLET'), account('h-card', 'クレジットカード', 'LIABILITY', 'CREDIT_CARD'), account('food', '食費', 'EXPENSE', 'OTHER')]
  const books = new Map<string, Booked>()
  const methods = new Map<number, { method: string; on: string; number: string }>()
  let updates = 0, breakAfter = Infinity
  const check = (id: string, input: { transactionType: string; entries: readonly Entry[] }) => {
    const total = (side: string) => input.entries.filter((entry) => entry.side === side).reduce((sum, entry) => sum + entry.amountJpy, 0)
    if (!/^[\w-]{1,64}$/.test(id) || total('DEBIT') !== total('CREDIT') || input.entries.some((entry) => entry.amountJpy <= 0 || !accounts.some((item) => item.id === entry.accountId))) throw new Error('refused')
    if (new Set(input.entries.map((entry) => entry.id)).size !== input.entries.length) throw new Error('entry id')
    if (input.transactionType === 'CARD_PURCHASE' && !input.entries.some((entry) => entry.side === 'CREDIT' && entry.accountId === 'h-card')) throw new Error('shape')
  }
  const client = {
    listAccounts: async () => accounts.map((item) => ({ ...item })),
    createAccount: async (input: AccountDto) => { accounts.push(input) },
    renameAccount: vi.fn(async ({ accountId, name }: { accountId: string; name: string }) => { const at = accounts.findIndex((item) => item.id === accountId); accounts[at] = { ...accounts[at], name } }),
    queryTransactions: async ({ accountingBasis }: TransactionPageRequestDto) => ({ page: 1, pageSize: 100, totalItems: 0, totalPages: 1, items: [...books].filter(([, item]) => item.transactionType !== (accountingBasis === 'CASH' ? 'CARD_PURCHASE' : 'CARD_PAYMENT')).map(([id, item]) => ({ id, ...item, amountJpy: item.entries.filter((entry) => entry.side === 'DEBIT').reduce((sum, entry) => sum + entry.amountJpy, 0), debitAccountId: item.entries.find((entry) => entry.side === 'DEBIT')!.accountId, creditAccountId: item.entries.find((entry) => entry.side === 'CREDIT')!.accountId })) }),
    querySourceDocumentRecords: vi.fn(async () => ({ page: 1, pageSize: 100, totalItems: 0, totalPages: 1, items: [...methods].map(([rowNumber, method]) => ({ rowNumber, payloadJson: JSON.stringify({ rawFields: [`${method.on.replace(/-/g, '/')} 10:00:00`, '', '', '', '', '', '', 'Payment', 'Credit Shop', method.method, '', '', method.number] }) })) })),
    getTransactionDetail: async (householdId: string, id: string) => { const found = books.get(id)!; return { id, householdId, postedOn: null, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, ...found, sourceEvidence: found.row === undefined ? [] : [{ evidenceRole: 'SUPPORTING', sourceDocumentId: 'other', rowNumber: 1 }, { evidenceRole: 'PRIMARY', sourceDocumentId: 'doc', rowNumber: found.row }] } },
    createManualTransaction: async ({ id, ...input }: CreateManualTransactionInputDto) => { check(id, input); if (books.has(id)) throw new Error('taken'); books.set(id, { ...input, calculationTarget: true }) },
    updateTransaction: async ({ transactionId, ...input }: UpdatePostedTransactionInputDto) => { check(transactionId, input); if (books.get(transactionId)!.transactionType === 'CARD_PAYMENT') throw new Error('locked'); if (++updates > breakAfter) throw new Error('refused'); books.set(transactionId, { ...books.get(transactionId)!, ...input }) },
  }
  const line = (occurredOn: string, method: string | null, debit: string, credit: string, amountJpy: number, transactionType = 'EXPENSE', payee = 'テスト店', really = occurredOn, number = '') => {
    const id = `t${books.size}`; const row = books.size + 2
    if (method) methods.set(row, { method, on: really, number: number || id })
    books.set(id, { occurredOn, transactionType, payee, description: transactionType === 'REFUND' ? 'Refund' : method ? 'Payment' : null, calculationTarget: true, entries: [{ id: `${id}d`, accountId: debit, side: 'DEBIT', amountJpy }, { id: `${id}c`, accountId: credit, side: 'CREDIT', amountJpy }], ...method ? { row } : {} })
    return id
  }
  const balance = (id: string, until = '9999') => [...books.values()].filter((item) => item.occurredOn <= until).flatMap((item) => item.entries).filter((entry) => entry.accountId === id).reduce((sum, entry) => sum + (entry.side === 'DEBIT' ? entry.amountJpy : -entry.amountJpy), 0)
  return { client: client as never as PayPayCardClient, spies: client, accounts, books, line, balance, breakAfter: (count: number) => { updates = 0; breakAfter = count } }
}
let own = ledger()
let mixed = '', byPoints = ''
const bill = (on: string, amount: number) => own.line(on, null, 'h-card', 'bank', amount, 'CARD_PAYMENT', 'PAYPAYカ-ド')
beforeEach(() => {
  own = ledger()
  own.line('2025-10-05', 'Credit VISA 1234', 'food', 'wallet', 7000)
  own.line('2025-12-05', 'PayPay Card VISA 1234', 'food', 'wallet', 3000)
  own.line('2025-12-20', 'クレジット VISA 1234', 'wallet', 'food', 500, 'REFUND')
  mixed = own.line('2026-01-10', 'PayPay Point (100yen), Credit VISA 1234 (900yen)', 'food', 'wallet', 1000)
  byPoints = own.line('2026-01-11', 'PayPay Point', 'food', 'wallet', 40)
  own.line('2026-01-12', 'テスト銀行 *****31', 'wallet', 'bank', 2000, 'TRANSFER')
  own.line('2026-01-05', 'PayPay Balance', 'food', 'wallet', 600)
  own.line('2026-02-03', 'Credit VISA 1234', 'food', 'wallet', 400)
  bill('2026-01-27', 2500)
  bill('2026-02-27', 900)
})

describe('PayPay Card payments booked in the wallet', () => {
  it('go to the card the bills pay off, leaving what is not billed yet and the money in the wallet', async () => {
    const spent = own.balance('food'), bank = own.balance('bank')
    expect(await walletHidesCard(own.client, 'h')).toEqual({ bills: 2, billedJpy: 3400 })
    expect(await separatePayPayCard(own.client, 'h')).toEqual({ moved: 5, skipped: 0, owedJpy: 400, walletJpy: 2000 })
    expect([own.balance('h-card'), own.balance('wallet')]).toEqual([-400, 2000])
    expect([own.balance('food'), own.balance('bank')]).toEqual([spent, bank])
    // At the end of 2025 only December was still to be billed, and the wallet is never below zero.
    expect(own.balance('h-card', '2025-12-31')).toBe(-2500)
    expect(own.balance('wallet', '2026-01-05')).toBeGreaterThanOrEqual(0)
    expect(own.books.get(mixed)!.entries.map((entry) => [entry.accountId, entry.amountJpy])).toEqual([['food', 1000], ['h-card', 900], ['wallet', 100]])
    expect(own.books.get(byPoints)!.transactionType).toBe('EXPENSE')
    expect([...own.books.values()].filter((item) => item.transactionType === 'ADJUSTMENT').every((item) => !item.calculationTarget)).toBe(true)
    expect(own.accounts.find((item) => item.id === 'h-card')!.name).toBe('PayPayカード')
    expect(await walletHidesCard(own.client, 'h')).toBeNull()
  })
  it('moves only what is new the next time, and an unseen file changes the start', async () => {
    await separatePayPayCard(own.client, 'h')
    expect(await separatePayPayCard(own.client, 'h')).toEqual({ moved: 0, skipped: 0, owedJpy: 400, walletJpy: 2000 })
    own.line('2026-03-03', 'Credit VISA 1234', 'food', 'wallet', 250)
    own.line('2025-05-03', 'Credit VISA 1234', 'food', 'wallet', 9000)
    bill('2026-03-27', 400)
    expect(await separatePayPayCard(own.client, 'h')).toMatchObject({ moved: 2, owedJpy: 250 })
    expect([own.balance('h-card'), own.balance('wallet')]).toEqual([-250, 2000])
    expect([...own.books.values()].filter((item) => item.transactionType === 'ADJUSTMENT')).toHaveLength(2)
  })
  it('puts a purchase back on its own day when it was booked on the day of its refund', async () => {
    const purchase = own.line('2026-02-18', 'Credit VISA 1234', 'food', 'wallet', 1450, 'EXPENSE', 'テスト店', '2026-01-09', 'same')
    own.line('2026-02-18', 'Credit VISA 1234', 'wallet', 'food', 1450, 'REFUND', 'テスト店', '2026-02-18', 'same')
    const chosen = own.line('2026-02-01', 'Credit VISA 1234', 'food', 'wallet', 10, 'EXPENSE', 'テスト店', '2026-01-31')
    expect(await separatePayPayCard(own.client, 'h')).toMatchObject({ owedJpy: 400 + 10 - 1450 })
    expect([own.books.get(purchase)!.occurredOn, own.books.get(chosen)!.occurredOn]).toEqual(['2026-01-09', '2026-02-01'])
  })
  it('stops when the ledger cannot be read, and goes on from there', async () => {
    const read = own.spies.getTransactionDetail
    let reads = 0
    own.spies.getTransactionDetail = async (householdId, id) => { if (++reads > 4) throw new Error('disk'); return read(householdId, id) }
    await expect(separatePayPayCard(own.client, 'h')).rejects.toThrow('disk')
    expect([...own.books.values()].some((item) => item.transactionType === 'CARD_PURCHASE')).toBe(true)
    expect(await walletHidesCard(own.client, 'h')).not.toBeNull()
    own.spies.getTransactionDetail = read
    expect((await separatePayPayCard(own.client, 'h'))!.skipped).toBe(0)
    expect([own.balance('h-card'), own.balance('wallet')]).toEqual([-400, 2000])
  })
  it('leaves a payment the ledger refuses where it is, and both balances still add up', async () => {
    own.breakAfter(2)
    await expect(separatePayPayCard(own.client, 'h')).rejects.toThrow()
    own.breakAfter(Infinity)
    await separatePayPayCard(own.client, 'h')
    expect([own.balance('h-card'), own.balance('wallet')]).toEqual([-400, 2000])
  })
  it('sorts new files by itself only after it was asked for once', async () => {
    await keepPayPayCardSeparate(own.client, 'h')
    expect(own.balance('h-card')).toBe(3400)
    await separatePayPayCard(own.client, 'h')
    own.line('2026-03-03', 'Credit VISA 1234', 'food', 'wallet', 250)
    await keepPayPayCardSeparate(own.client, 'h')
    expect([own.balance('h-card'), own.balance('wallet')]).toEqual([-650, 2000])
  })
  it('keeps away from a card that is used for something else, and from a wallet without bills', async () => {
    own.line('2026-01-02', null, 'food', 'h-card', 80, 'CARD_PURCHASE')
    expect(await walletHidesCard(own.client, 'h')).toBeNull()
    expect(await separatePayPayCard(own.client, 'h')).toBeNull()
    own = ledger(); own.line('2026-02-03', 'Credit VISA 1234', 'food', 'wallet', 400)
    expect(await walletHidesCard(own.client, 'h')).toBeNull()
  })
})

it('offers it once and tells the result', async () => {
  const onChanged = vi.fn()
  render(<PayPayCardOffer householdId="h" client={own.client} revision={0} onChanged={onChanged} />)
  fireEvent.click(await screen.findByRole('button', { name: 'カードを分ける' }))
  expect(await screen.findByRole('status')).toHaveTextContent('PayPayカードに移した支払い: 5 · カードの未払い ¥400 · ウォレットの残高 ¥2,000')
  expect(screen.queryByRole('button')).toBeNull()
  expect(onChanged).toHaveBeenCalledTimes(1)
})

it('reads a refund and its purchase on their own days', async () => {
  const text = ['Date & Time,Amount Outgoing (Yen),Amount Incoming (Yen),Amount Outgoing Overseas,Currency,Exchange Rate (Yen),Country Paid In,Transaction Type,Business Name,Method,Payment Option,User,Transaction ID',
    '2026/02/18 06:13:31,-,"1,450",-,-,-,-,Refund,テスト店,Credit VISA 1234,-,-,05100000000000000001', '2026/01/09 13:45:00,"1,450",-,-,-,-,-,Payment,テスト店,Credit VISA 1234,-,-,05100000000000000001'].join('\n')
  const [file] = await previewImportFiles([new File([text], 'Transactions_20260101-20260301.csv', { type: 'text/csv' })])
  expect(file.detectedAdapterId).toMatch(/^paypay-history/)
  const { request } = await mapParsedImportToStartImport({
    file: { householdId: 'h', sourceType: 'MANUAL_UPLOAD', originalFilename: file.filename, mediaType: 'text/csv', byteSize: 1, sha256: file.id, sourceModifiedAt: null, accountId: 'wallet', adapterVersion: '1' },
    detectedAdapterId: file.detectedAdapterId!, parsed: file.parsed!,
  }, { next: () => globalThis.crypto.randomUUID() }, sha256Text)
  expect(request.candidates.map((item) => [item.direction, item.occurredOn])).toEqual([['IN', '2026-02-18'], ['OUT', '2026-01-09']])
})
