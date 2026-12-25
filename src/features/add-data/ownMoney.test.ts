import { describe, expect, it, vi } from 'vitest'
import type { AccountDto, StartImportDto, TransactionRowDto } from '../../platform/types'
import { bankPayee } from '../import/bankMovements'
import { suggestedPosting } from '../import/postingDecisions'
import { previewImportFiles } from '../import/importService'
import { addFile, pickAccount, type AddFileContext } from './addData'
import { withoutKnownTransfers } from './knownTransfers'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
const base = [account('bank', '楽天銀行', 'ASSET', 'BANK'), account('wallet', 'PayPay', 'ASSET', 'WALLET'), account('cash', '現金', 'ASSET', 'CASH'), account('h-other-expense', 'その他', 'EXPENSE', 'OTHER'), account('h-income', '収入', 'INCOME', 'OTHER')]
const card = account('card', '楽天カード', 'LIABILITY', 'CREDIT_CARD')
const broker = account('broker', '楽天証券', 'ASSET', 'SECURITIES')
const all = [...base, card, broker]
type Candidate = StartImportDto['candidates'][number]
let next = 0
const line = (text: string, direction: 'IN' | 'OUT', amountJpy: number, occurredOn = '2026-07-03', accountId = 'bank') => ({ id: `c${next += 1}`, accountId, merchantRaw: text, descriptionRaw: text, direction, amountJpy, occurredOn, calculationTarget: true, suggestedTransactionType: null, duplicateMatch: null }) as unknown as Candidate
const posted = (text: string, direction: 'IN' | 'OUT', accounts = all) => {
  const decision = suggestedPosting(line(text, direction, 100) as never, accounts, 'h')
  return [decision.transactionType, decision.entries[0].accountId, decision.entries[1].accountId]
}
const moved = (description: string, debitAccountId: string, creditAccountId: string, amountJpy: number, occurredOn: string) => ({ transactionType: 'TRANSFER', description, debitAccountId, creditAccountId, amountJpy, occurredOn }) as TransactionRowDto

describe('bank lines that only move own money', () => {
  it('knows the wallet, the securities account, the purse and the card', () => {
    expect(posted('PayPay', 'OUT')).toEqual(['TRANSFER', 'wallet', 'bank'])
    expect(posted('楽天証券', 'OUT')).toEqual(['TRANSFER', 'broker', 'bank'])
    expect(posted('ラクテンシヨウケン', 'IN')).toEqual(['TRANSFER', 'bank', 'broker'])
    expect(posted('ATM セブン銀行', 'OUT')).toEqual(['TRANSFER', 'cash', 'bank'])
    expect(posted('ラクテンカードサービス', 'OUT')).toEqual(['CARD_PAYMENT', 'card', 'bank'])
  })
  it('keeps real spending and income', () => {
    expect(posted('ATM手数料', 'OUT')[0]).toBe('EXPENSE')
    expect(posted('PayPay銀行 テスト商店', 'OUT')[0]).toBe('EXPENSE')
    expect(posted('JCBデビット テスト商店', 'OUT')[0]).toBe('EXPENSE')
    expect(posted('給与', 'IN')[0]).toBe('INCOME')
  })
  it('knows a machine from a card bill, in both directions', () => {
    expect(posted('カ-ド', 'OUT')).toEqual(['TRANSFER', 'cash', 'bank'])
    expect(posted('カ-ド', 'IN')).toEqual(['TRANSFER', 'bank', 'cash'])
    expect(posted('カードC1 テストギンコウATM', 'OUT')).toEqual(['TRANSFER', 'cash', 'bank'])
    expect(posted('口座振替3 ラクテンカ-ドサ-ビ', 'OUT')).toEqual(['CARD_PAYMENT', 'card', 'bank'])
  })
  it('names who was paid when the summary only says how', () => {
    expect(bankPayee('デビット1', '123456  テスト商店')).toBe('テスト商店')
    expect(bankPayee('口座振替3', 'テストガクエン')).toBe('テストガクエン')
    expect(bankPayee('電気', 'テストデンリヨク')).toBe('電気')
    expect(bankPayee('給料', '')).toBe('給料')
    expect(bankPayee('カ-ド', '')).toBe('カ-ド')
  })
  it('counts the bill of a card that is not in the books as spending', () => {
    expect(posted('ラクテンカードサービス', 'OUT', base)[0]).toBe('EXPENSE')
  })
})

describe('withoutKnownTransfers', () => {
  const keep = (lines: readonly Candidate[], history: readonly TransactionRowDto[]) => withoutKnownTransfers(lines, all, 'h', history).map((item) => item.occurredOn)
  it('drops the bank side of a top-up PayPay already told, once', () => {
    const history = [moved('Top-Up', 'wallet', 'bank', 5000, '2026-07-01')]
    expect(keep([line('PayPay', 'OUT', 5000, '2026-07-02'), line('PayPay', 'OUT', 5000, '2026-07-04')], history)).toEqual(['2026-07-04'])
  })
  it('drops the PayPay side when the bank came first', () => {
    const top = { ...line('PayPay', 'IN', 5000, '2026-07-01', 'wallet'), descriptionRaw: 'Top-Up' }
    expect(keep([top], [moved('PayPay', 'wallet', 'bank', 5000, '2026-07-02')])).toEqual([])
  })
  it('drops the same line of an overlapping file but keeps the next top-up of the same amount', () => {
    const history = [moved('PayPay', 'wallet', 'bank', 5000, '2026-07-30')]
    expect(keep([line('PayPay', 'OUT', 5000, '2026-07-30'), line('PayPay', 'OUT', 5000, '2026-08-01')], history)).toEqual(['2026-08-01'])
    expect(keep([line('PayPay', 'OUT', 5000, '2026-08-01')], history)).toEqual(['2026-08-01'])
  })
  it('does not pay a card twice when bank files overlap', () => {
    const bill = { ...moved('ラクテンカードサービス', 'card', 'bank', 50000, '2026-07-27'), transactionType: 'CARD_PAYMENT' }
    expect(keep([line('ラクテンカードサービス', 'OUT', 50000, '2026-07-27')], [bill])).toEqual([])
  })
  it('drops the other bank side of a transfer, but not a second transfer of the same bank', () => {
    const two = [...all, account('main', '三菱UFJ銀行', 'ASSET', 'BANK')]
    const history = [{ ...moved('PE/IN ラクテンギンコウ', 'bank', 'main', 5000, '2026-07-01'), payee: 'ラクテンギンコウ' }]
    const left = (item: Candidate) => withoutKnownTransfers([item], two, 'h', history).length
    expect(left(line('ミツビシユ-エフジエイ', 'IN', 5000, '2026-07-02', 'bank'))).toBe(0)
    expect(left(line('ラクテンギンコウ', 'OUT', 5000, '2026-07-02', 'main'))).toBe(1)
    expect(suggestedPosting(line('ラクテンギンコウ', 'IN', 5000, '2026-07-02', 'main') as never, two, 'h')).toMatchObject({ transactionType: 'TRANSFER' })
    expect(suggestedPosting(line('楽天銀行 テスト ハナコ', 'OUT', 5000, '2026-07-02', 'main') as never, two, 'h')).toMatchObject({ transactionType: 'EXPENSE' })
  })
  it('never drops a payment', () => {
    expect(keep([line('テスト商店', 'OUT', 5000, '2026-07-01')], [moved('PayPay', 'wallet', 'bank', 5000, '2026-07-01')])).toEqual(['2026-07-01'])
  })
})

describe('files of a bank and of a securities company', () => {
  const file = async (text: string, name: string) => (await previewImportFiles([new File([text], name, { type: 'text/csv' })]))[0]
  const TRADES = '約定日,受渡日,銘柄コード,銘柄名,市場名称,口座区分,取引区分,売買区分,信用区分,数量［株］,単価［円］,手数料［円］,税金等［円］,諸費用［円］,受渡金額［円］\n2026/7/1,2026/7/3,1234,テスト工業,東証,特定,現物,買付,-,100,1500,0,0,0,150000\n2026/7/2,2026/7/6,1234,テスト工業,東証,特定,信用新規,買建,制度,100,1500,0,0,0,0'
  function context(accounts: readonly AccountDto[], securities: object = {}): AddFileContext {
    const list = [...accounts]
    return {
      householdId: 'h', history: [], remembered: {}, remember: vi.fn(), pdf: {} as never,
      securities: { queryHistory: vi.fn(async () => ({ events: [], totalsByCurrency: [] })), importEvents: vi.fn(async () => ({})), importSnapshot: vi.fn(async () => ({})), listSnapshots: vi.fn(async () => []), ...securities } as never,
      client: {
        listAccounts: vi.fn(async () => [...list]), createAccount: vi.fn(async (input: AccountDto) => { list.push(input) }), listClassificationRules: vi.fn(async () => []),
        startImport: vi.fn(async () => ({ runId: 'run', documentId: 'doc', status: 'REVIEW_REQUIRED', reusedExisting: false })), previewImport: vi.fn(async () => ({ candidates: [], expectedConnectorBinding: null })),
        commitImport: vi.fn(async () => ({ postedCount: 0 })), rollbackImport: vi.fn(async () => undefined),
      } as never,
    }
  }
  it('asks once whose account it is, books nothing before, and then moves the money between own accounts', async () => {
    const text = ['日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分', '2026/7/1,給料,,,"900,000","900,000",,,振替入金',
      '2026/7/2,PE/IN,ラクテンギンコウカブシキカ,"100,000",,"800,000",,,振替支払い', '2026/7/3,振込IB2,テスト ハナコ,"200,000",,"600,000",,,振替支払い', '2026/7/4,振込1,テスト ハナコ,,"50,000","650,000",,,振替入金',
      '2026/7/5,振込IB1,テスト タロウ,"5,000",,"645,000",,,振替支払い', '2026/7/6,振込IB1,カ)テストフドウサン,"400,000",,"245,000",,,振替支払い'].join('\n')
    const mufg = [account('main', '三菱UFJ銀行', 'ASSET', 'BANK'), ...base.slice(1)]
    const ctx = context(mufg)
    const remembered: Record<string, string> = {}
    const run = async (more: Partial<AddFileContext> = {}) => addFile(await file(text, 'bank.csv'), { ...ctx, remembered: { ...remembered }, remember: (key, id) => { remembered[key] = id }, ...more })
    expect(await run()).toEqual({ kind: 'ASK_OWN_MONEY', name: 'テスト ハナコ', outJpy: 200000, inJpy: 50000 })
    expect(await run({ ownMoney: { name: 'テスト ハナコ', own: true } })).toEqual({ kind: 'ASK_OWN_MONEY', name: '楽天銀行', outJpy: 100000, inJpy: 0, maybeBroker: true })
    expect(ctx.client.startImport).not.toHaveBeenCalled()
    expect(await run({ ownMoney: { name: '楽天銀行', own: false } })).toMatchObject({ kind: 'ADDED', accountId: 'main' })
    expect(await run()).toMatchObject({ kind: 'ADDED', accountId: 'main' })
    expect(ctx.client.createAccount).toHaveBeenCalledTimes(1)
  })
  it('takes money sent through Rakuten Bank for a transfer to Rakuten Securities when told so, and asks again when that account is gone', async () => {
    const text = '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分\n2026/7/2,PE/IN,ラクテンギンコウカブシキカ,"100,000",,"800,000",,,振替支払い\n2026/7/3,振込1,ラクテンギンコウ,,"50,000","850,000",,,振替入金'
    const own = [account('main', '三菱UFJ銀行', 'ASSET', 'BANK'), ...base.slice(1), broker]
    const ctx = context(own)
    const remembered: Record<string, string> = {}
    const run = async (more: Partial<AddFileContext> = {}) => addFile(await file(text, 'bank.csv'), { ...ctx, remembered: { ...remembered }, remember: (key, id) => { remembered[key] = id }, ...more })
    expect(await run()).toMatchObject({ kind: 'ASK_OWN_MONEY', maybeBroker: true })
    expect(await run({ ownMoney: { name: '楽天銀行', own: 'BROKER' } })).toMatchObject({ kind: 'ADDED' })
    expect(ctx.client.createAccount).not.toHaveBeenCalled()
    const lines = vi.mocked(ctx.client.startImport).mock.calls[0][0].candidates
    expect(lines.map((item) => [item.suggestedTransactionType, item.calculationTarget])).toEqual([['TRANSFER', false], ['TRANSFER', false]])
    expect(lines.map((item) => suggestedPosting({ ...item, duplicateMatch: null } as never, own, 'h').entries.map((entry) => entry.accountId))).toEqual([['broker', 'main'], ['main', 'broker']])
    remembered['own:楽天銀行'] = 'archived'
    expect(await run()).toMatchObject({ kind: 'ASK_OWN_MONEY' })
  })
  it('gives a new account an id the ledger accepts, also when the household id is a UUID', async () => {
    const ctx = context(base)
    await addFile(await file(TRADES, 'tradehistory(JP).csv'), { ...ctx, householdId: '00000000-0000-4000-8000-000000000001' })
    expect(vi.mocked(ctx.client.createAccount).mock.calls[0][0].id).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
  })
  it('keeps trades with the investments and opens the account by itself', async () => {
    const ctx = context(base)
    expect(await addFile(await file(TRADES, 'tradehistory(JP).csv'), ctx)).toMatchObject({ kind: 'INVESTMENT', trades: 1, skipped: 1 })
    expect(ctx.client.createAccount).toHaveBeenCalledWith(expect.objectContaining({ name: '楽天証券', accountSubtype: 'SECURITIES' }))
    expect(ctx.client.commitImport).toHaveBeenCalledWith('run', [], null)
  })
  it('does not count a trade twice when histories overlap', async () => {
    const first = context(all)
    await addFile(await file(TRADES, 'a.csv'), first)
    const [{ events }] = vi.mocked(first.securities!.importEvents).mock.calls[0]
    const second = context(all, { queryHistory: vi.fn(async () => ({ events, totalsByCurrency: [] })) })
    expect(await addFile(await file(`${TRADES}\n`, 'b.csv'), second)).toEqual({ kind: 'KNOWN' })
    expect(second.client.startImport).not.toHaveBeenCalled()
  })
  it('takes the file back when the investments refuse it', async () => {
    const ctx = context(all, { importEvents: vi.fn(async () => { throw new Error('no') }) })
    expect(await addFile(await file(TRADES, 'a.csv'), ctx)).toEqual({ kind: 'FAILED' })
    expect(ctx.client.rollbackImport).toHaveBeenCalledWith('run')
  })
  it('reads holdings', async () => {
    const text = '■資産合計欄\n資産合計,"110,000",,\n■ 保有商品詳細 (すべて）\n種別,銘柄コード・ティッカー,銘柄,口座,保有数量,時価評価額[円],評価損益[円]\n国内株式,1234,テスト工業,特定,100,"110,000","+10,000"'
    const ctx = context(all)
    expect(await addFile(await file(text, 'assetbalance(all)_20260701_120000.csv'), ctx)).toMatchObject({ kind: 'INVESTMENT', holdings: 1, valueJpy: 110000 })
  })
  it('opens a securities account when the bank statement shows one, and keeps two banks apart', async () => {
    const ctx = context(base)
    await addFile(await file('取引日,入出金(円),取引後残高(円),入出金先内容\n20260701,-1000,9000,楽天証券', 'bank.csv'), ctx)
    expect(ctx.client.createAccount).toHaveBeenCalledWith(expect.objectContaining({ name: '楽天証券' }))
    const plain = [account('b', '銀行口座', 'ASSET', 'BANK')]
    expect(pickAccount('common-bank-statement-v1:SMBC_BANK', plain, undefined)).toEqual({ kind: 'ACCOUNT', accountId: 'b' })
    expect(pickAccount('common-bank-statement-v1:SMBC_BANK', plain, undefined, new Set(['b']))).toMatchObject({ kind: 'CREATE', name: '三井住友銀行' })
  })
})
