import { describe, expect, it, vi } from 'vitest'
import type { AccountDto } from '../../platform/types'
import type { ImportPreview } from '../import/importService'
import { previewImportFiles } from '../import/importService'
import { addFile, decideCandidates, groupUnsure, mergeUnsure, pickAccount, type AddFileContext } from './addData'
import { openQuestions } from './addDataState'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
const wallet = account('wallet', 'PayPay', 'ASSET', 'WALLET')
const other = account('family-other-expense', 'その他', 'EXPENSE', 'OTHER')
const food = account('family-food', '食費', 'EXPENSE', 'OTHER')
const income = account('family-income', '収入', 'INCOME', 'OTHER')
const accounts = [wallet, account('cash', '現金', 'ASSET', 'CASH'), other, food, income]

const candidate = (id: string, merchant: string, amount: number, extra: object = {}) => ({
  id, transactionId: `tx-${id}`, occurredOn: '2026-07-01', postedOn: null, amountJpy: amount, direction: 'OUT', descriptionRaw: merchant, merchantRaw: merchant,
  suggestedTransactionType: 'EXPENSE', accountId: 'wallet', reviewStatus: 'READY', duplicateMatch: null, ...extra,
}) as never

const CSV = 'Date & Time,Amount Outgoing (Yen),Amount Incoming (Yen),Transaction Type,Business Name,Method,Transaction ID\n2026/07/01 10:00:00,"1,200",-,Payment,謎の店,PayPay Balance,1'

async function paypayFile(): Promise<ImportPreview> { return (await previewImportFiles([new File([CSV], 'Transactions_20260701.csv', { type: 'text/csv' })]))[0] }

const receiptDocument = (text: string, confidenceBps = 9500) => ({ method: 'OCR', text, confidenceBps, issues: [], regions: [], pageCount: 1, pages: [] }) as never

function context(overrides: Partial<AddFileContext> = {}, client: object = {}): AddFileContext {
  return {
    householdId: 'family', history: [], remembered: {}, remember: vi.fn(),
    pdf: { extract: vi.fn(async () => ({ status: 'PASSWORD_REQUIRED' as const })), ocr: vi.fn(async () => null), image: vi.fn(async () => receiptDocument('八百屋\n2026年7月1日\n合計 ¥1,200\nクレジット')) },
    client: {
      listAccounts: vi.fn(async () => accounts), createAccount: vi.fn(), listClassificationRules: vi.fn(async () => []),
      startImport: vi.fn(async () => ({ runId: 'run', status: 'REVIEW_REQUIRED', reusedExisting: false })),
      previewImport: vi.fn(async () => ({ candidates: [candidate('1', '謎の店', 1200)], expectedConnectorBinding: null })),
      commitImport: vi.fn(async () => ({ postedCount: 1 })), rollbackImport: vi.fn(async () => undefined), suggestReceiptMatches: vi.fn(async () => []), confirmReceiptMatch: vi.fn(async () => ({})), ...client,
    } as never,
    ...overrides,
  }
}

describe('pickAccount', () => {
  it('uses the account named after the issuer, else the only fitting one, and asks only when open', () => {
    expect(pickAccount('paypay-history-v1', accounts, undefined)).toEqual({ kind: 'ACCOUNT', accountId: 'wallet' })
    const cards = [account('a', 'カードA', 'LIABILITY', 'CREDIT_CARD'), account('b', 'カードB', 'LIABILITY', 'CREDIT_CARD')]
    expect(pickAccount('rakuten-enavi-v1', cards, undefined)).toMatchObject({ kind: 'ASK' })
    expect(pickAccount('rakuten-enavi-v1', cards, 'b')).toEqual({ kind: 'ACCOUNT', accountId: 'b' })
    expect(pickAccount('rakuten-enavi-v1', [cards[0], account('r', 'Rakuten', 'LIABILITY', 'CREDIT_CARD')], undefined)).toEqual({ kind: 'ACCOUNT', accountId: 'r' })
    expect(pickAccount('rakuten-enavi-v1', [account('s', 'SMBC', 'LIABILITY', 'CREDIT_CARD')], undefined)).toMatchObject({ kind: 'CREATE', name: '楽天カード' })
    expect(pickAccount('something-else', accounts, undefined)).toEqual({ kind: 'UNSUPPORTED' })
  })
})

describe('decideCandidates', () => {
  it('follows a rule without asking and marks an unknown shop as unsure', () => {
    const rule = { id: 'r', householdId: 'family', name: '八百屋', priority: 1, isEnabled: true, merchantContains: '八百屋', descriptionContains: null, categoryAccountId: food.id, labels: [], tags: [] } as never
    const [ruled, unknown] = decideCandidates([candidate('1', '八百屋', 500), candidate('2', '謎の店', 1200)], accounts, 'family', [rule], [])
    expect(ruled.unsure).toBe(false)
    expect(ruled.decision.entries.some((entry) => entry.accountId === food.id)).toBe(true)
    expect(unknown.unsure).toBe(true)
  })
  it('links a clear duplicate and keeps a doubtful one', () => {
    const match = (confidence: string) => ({ duplicateMatch: { decision: 'UNRESOLVED', confidence, matchedTransactionId: 'old' } })
    const decided = decideCandidates([candidate('1', 'A', 1, match('LIKELY')), candidate('2', 'B', 1, match('POSSIBLE')), candidate('3', 'C', 1)], accounts, 'family', [], [])
    expect(decided.map((item) => item.decision.duplicateResolution)).toEqual(['LINK', 'KEEP_BOTH', undefined])
  })
  it('groups unsure payments by shop, dearest first, and never asks more than three', () => {
    const decided = decideCandidates([candidate('1', 'A', 100), candidate('2', 'B', 900), candidate('3', 'A', 100), candidate('4', 'C', 50), candidate('5', 'D', 10)], accounts, 'family', [], [])
    const shops = mergeUnsure([...groupUnsure(decided, accounts)])
    expect(shops.map((shop) => [shop.name, shop.totalJpy, shop.transactionIds.length])).toEqual([['B', 900, 1], ['A', 200, 2], ['C', 50, 1], ['D', 10, 1]])
    expect(openQuestions(shops, []).map((shop) => shop.name)).toEqual(['B', 'A', 'C'])
    expect(openQuestions(shops, [shops[0].key]).map((shop) => shop.name)).toEqual(['A', 'C'])
  })
})

describe('addFile', () => {
  it('books a statement without any question', async () => {
    const ctx = context()
    const outcome = await addFile(await paypayFile(), ctx)
    expect(outcome).toMatchObject({ kind: 'ADDED', runId: 'run', accountId: 'wallet', added: 1, alreadyThere: 0, unsure: [{ name: '謎の店' }] })
    expect(ctx.remember).toHaveBeenCalledWith(expect.stringMatching(/^paypay-history/), 'wallet')
  })
  it('says so when the file is already in the books', async () => {
    const commitImport = vi.fn()
    expect(await addFile(await paypayFile(), context({}, { commitImport, startImport: vi.fn(async () => ({ runId: 'run', status: 'POSTED', reusedExisting: true })) }))).toEqual({ kind: 'KNOWN' })
    expect(commitImport).not.toHaveBeenCalled()
  })
  it('leaves nothing behind when booking fails, but keeps a run that was there before', async () => {
    const commitImport = vi.fn(async () => { throw new Error('no') })
    const rollbackImport = vi.fn(async () => undefined)
    expect(await addFile(await paypayFile(), context({}, { commitImport, rollbackImport }))).toEqual({ kind: 'FAILED' })
    expect(rollbackImport).toHaveBeenCalledWith('run')
    rollbackImport.mockClear()
    await addFile(await paypayFile(), context({}, { commitImport, rollbackImport, startImport: vi.fn(async () => ({ runId: 'run', status: 'REVIEW_REQUIRED', reusedExisting: true })) }))
    expect(rollbackImport).not.toHaveBeenCalled()
  })
  it('asks for the password of a locked PDF', async () => {
    const base = await paypayFile()
    expect(await addFile({ ...base, status: 'extractable', parsed: undefined, mediaType: 'application/pdf' }, context())).toEqual({ kind: 'ASK_PASSWORD', wrong: false })
  })
})

describe('the lender\'s loan history', () => {
  const text = '取引履歴照会 楽天銀行 お借入利率 5.50 % 入金 2026/06/0 1 40,000 円 961,500 円 2026/07/01 貸付 2026/05/01 1,000,000 円 1,000,000 円 2026/06/01'
  const drop = async (client: object) => {
    const ctx = context({ pdf: { extract: vi.fn(async () => ({ status: 'SUCCESS' as const, document: { method: 'EMBEDDED_TEXT', text, confidenceBps: 9000, issues: ['OCR_REQUIRED'] } as never })), ocr: vi.fn(async () => { throw new Error('no') }), image: vi.fn() } }, client)
    return addFile({ ...await paypayFile(), status: 'extractable', parsed: undefined, mediaType: 'application/pdf' }, ctx)
  }
  it('is read from the text in the file even when a page looks empty, and waits for the bank\'s own lines', async () => {
    const createAccount = vi.fn()
    expect(await drop({ createAccount, queryTransactions: vi.fn(async () => ({ items: [], totalPages: 1 })) })).toEqual({ kind: 'NEEDS_BANK' })
    expect(createAccount).not.toHaveBeenCalled()
  })
  it('says when it may have stopped halfway', async () => {
    expect(await drop({ queryTransactions: vi.fn(async () => { throw new Error('no') }) })).toEqual({ kind: 'FAILED', partly: true })
  })
})

describe('receipt photos', () => {
  const photo = async (): Promise<ImportPreview> => ({ ...await paypayFile(), filename: 'r.jpg', status: 'extractable', parsed: undefined, mediaType: 'image/jpeg' })
  const match = (extra: object) => ({ candidateId: '1', transactionId: 'card-line', occurredOn: '2026-07-01', payee: 'YAOYA', description: null, transactionType: 'CARD_PURCHASE', amountJpy: 1200, dayDifference: 0, merchantSimilarityBps: 0, scoreBps: 8000, reasons: [], ...extra })

  it('books a readable receipt at once', async () => {
    const ctx = context()
    expect(await addFile(await photo(), ctx)).toMatchObject({ kind: 'RECEIPT', runId: 'run', amountJpy: 1200, linked: false })
    expect(ctx.client.startImport).toHaveBeenCalledWith(expect.objectContaining({ adapterId: 'receipt-text-v2', candidates: [expect.objectContaining({ amountJpy: 1200, occurredOn: '2026-07-01' })] }), expect.anything())
  })

  it('attaches the photo when the statement was there first', async () => {
    const ctx = context({}, { suggestReceiptMatches: vi.fn(async () => [match({})]) })
    expect(await addFile(await photo(), ctx)).toMatchObject({ kind: 'RECEIPT', linked: true, merchant: 'YAOYA' })
    expect(ctx.client.confirmReceiptMatch).toHaveBeenCalledWith('family', '1', 'card-line')
    expect(ctx.client.commitImport).not.toHaveBeenCalled()
  })

  it('does not attach to a payment days apart with another name, nor a cash receipt to a card payment', async () => {
    const far = context({}, { suggestReceiptMatches: vi.fn(async () => [match({ dayDifference: 3 })]) })
    expect(await addFile(await photo(), far)).toMatchObject({ linked: false })
    const cash = context({}, { suggestReceiptMatches: vi.fn(async () => [match({})]) })
    vi.mocked(cash.pdf.image).mockResolvedValue(receiptDocument('八百屋\n2026年7月1日\n合計 ¥1,200\n現金 ¥2,000'))
    expect(await addFile(await photo(), cash)).toMatchObject({ linked: false })
  })

  it('shows an uncertain reading first and books what the user confirms', async () => {
    const ctx = context()
    vi.mocked(ctx.pdf.image).mockResolvedValue(receiptDocument('八百屋\n合計 ¥1,200', 6000))
    expect(await addFile(await photo(), ctx)).toEqual({ kind: 'ASK_RECEIPT', merchant: '八百屋', occurredOn: '', amountJpy: 1200 })
    expect(ctx.client.startImport).not.toHaveBeenCalled()
    expect(await addFile(await photo(), { ...ctx, receipt: { merchant: '八百屋', occurredOn: '2026-07-01', amountJpy: 1300 } })).toMatchObject({ kind: 'RECEIPT' })
    expect(ctx.client.startImport).toHaveBeenCalledWith(expect.objectContaining({ candidates: [expect.objectContaining({ amountJpy: 1300, merchantRaw: '八百屋', occurredOn: '2026-07-01' })] }), expect.anything())
  })
})
