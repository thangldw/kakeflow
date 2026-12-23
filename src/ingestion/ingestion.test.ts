import { describe, expect, it } from 'vitest'
import { amazonMastercardAdapter, japaneseBankAdapter, payPayAdapter, rakutenEnaviAdapter, tokenizeCsv } from './index'

describe('CSV tokenizer', () => {
  it('preserves quoted commas, escaped quotes and quoted newlines', () => {
    const result = tokenizeCsv('a,b\n"shop, west","first\nsecond ""memo"""\n')
    expect(result.issues).toHaveLength(0)
    expect(result.rows[1].fields).toEqual(['shop, west', 'first\nsecond "memo"'])
    expect(result.rows[1].sourceRowEnd).toBe(3)
  })
})

describe('Japanese bank adapter', () => {
  it('normalizes amounts and proposes card payments', () => {
    const text = '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分\n2026/07/27,ラクテンカードサービス,,204987,,100000,,,出'
    const parsed = japaneseBankAdapter.parse({ text, accountHint: 'MUFG ****31' })
    expect(parsed.records[0]).toMatchObject({ transactionDate: '2026-07-27', outgoingAmount: 204987, suggestedType: 'CARD_PAYMENT', accountHint: 'MUFG ****31' })
  })
})

describe('PayPay adapter', () => {
  it('groups rows into events and extracts split funding', () => {
    const text = [
      'Date & Time,Amount Outgoing (Yen),Amount Incoming (Yen),Transaction Type,Payment Option,Transaction ID,Description',
      '2026/07/12 12:30,998,,Payment,"PayPay Point (41yen), Credit VISA 8106 (957yen)",P-1,"Shop, Tokyo"',
      '2026/07/12 12:30,,4,"Points, Balance Earned",,P-1,"Shop, Tokyo"',
    ].join('\n')
    const parsed = payPayAdapter.parse({ text })
    expect(parsed.records).toHaveLength(1)
    expect(parsed.records[0]).toMatchObject({ transactionId: 'P-1', totalOutgoing: 998, totalIncoming: 4 })
    expect(parsed.records[0].legs[0].funding).toEqual([
      { method: 'PayPay Point', amount: 41, currency: 'JPY' },
      { method: 'Credit VISA 8106', amount: 957, currency: 'JPY' },
    ])
  })
})

describe('PayPay adapter with the real 13-column export', () => {
  const header = 'Date & Time,Amount Outgoing (Yen),Amount Incoming (Yen),Amount Outgoing Overseas,Currency,Exchange Rate (Yen),Country Paid In,Transaction Type,Business Name,Method,Payment Option,User,Transaction ID'
  const text = [
    header,
    '2026/07/12 12:30:00,"1,000",-,-,-,-,-,Payment,Sample Mart - Sample Branch,"PayPay Point (40yen), Credit VISA 0000 (960yen)",-,-,P-1',
    '2026/07/12 12:30:00,-,5,-,-,-,-,"Points, Balance Earned",Sample Mart,PayPay Point,-,-,P-1',
    '2026/07/13 09:00:00,500,-,-,-,-,-,Payment,Sample Cafe,Credit VISA 0000,-,-,P-2',
  ].join('\n')

  it('names a PayPay payment after the row that moved the money, not after its points row', () => {
    const text = 'Date & Time,Amount Outgoing (Yen),Amount Incoming (Yen),Transaction Type,Business Name,Method,Transaction ID\n'
      + '2026/07/01 10:00:00,-,5,"Points, Balance Earned",Store,PayPay Points,1\n2026/07/01 10:00:00,"1,000",-,Payment,八百屋 本店,PayPay Balance,1\n'
      + '2026/07/02 10:00:00,3,-,"Points, Balance Removed",-,PayPay Points,2\n2026/07/02 10:00:00,-,300,Refund,八百屋 本店,PayPay Balance,2'
    expect(payPayAdapter.parse({ text }).records.map((record) => record.counterparty)).toEqual(['八百屋 本店', '八百屋 本店'])
  })

  it('is detected and keeps the business name', () => {
    expect(payPayAdapter.detect({ text }).score).toBe(1)
    const parsed = payPayAdapter.parse({ text })
    expect(parsed.issues).toEqual([])
    expect(parsed.records.map((record) => record.counterparty)).toEqual(['Sample Mart - Sample Branch', 'Sample Cafe'])
  })

  it('reads the funding split from the Method column', () => {
    const [split, single] = payPayAdapter.parse({ text }).records
    expect(split.legs[0].funding).toEqual([
      { method: 'PayPay Point', amount: 40, currency: 'JPY' },
      { method: 'Credit VISA 0000', amount: 960, currency: 'JPY' },
    ])
    expect(split).toMatchObject({ totalOutgoing: 1000, totalIncoming: 5 })
    expect(single.legs[0].paymentOption).toBe('Credit VISA 0000')
  })
})

describe('card statement adapters', () => {
  it('parses headerless Amazon statements without treating total as detail', () => {
    const text = 'Taro,****1234,Amazon Mastercard\n2026/07/01,AMAZON.CO.JP,本人,一括,2000,,\n2026/07/02,返品,本人,一括,-500,,\nご請求金額合計,,,,1500,,'
    const statement = amazonMastercardAdapter.parse({ text }).records[0]
    expect(statement.transactions).toHaveLength(2)
    expect(statement.transactions[1].isRefund).toBe(true)
    expect(statement.statementTotal).toBe(1500)
  })

  it('bills instalment lines at 今回請求額, not at the whole price, so the detail reconciles with the printed total', () => {
    const text = [
      'Taro,****1234,Amazon Mastercard',
      '2026/07/01,SHOP A,3000,１,１,3000,',
      '2026/06/10,SHOP B,4361,２,１,2181,4361\u3000 0',
      '2026/05/10,SHOP B,4361,２,２,2180,',
      '2026/07/03,SHOP C,-1000,１,１,-1000,返品',
      ',,,,,6361,',
    ].join('\n')
    const parsed = amazonMastercardAdapter.parse({ text })
    const statement = parsed.records[0]
    expect(statement.transactions.map((tx) => tx.billingAmount)).toEqual([3000, 2181, 2180, -1000])
    expect(statement.transactions.map((tx) => tx.paymentMethod)).toEqual(['１', '分割 1/2', '分割 2/2', '１'])
    expect(statement.statementTotal).toBe(6361)
    expect(parsed.issues.map((issue) => issue.code)).not.toContain('AMAZON_TOTAL_MISMATCH')
  })

  it('blocks an Amazon statement whose labelled total disagrees with the detail sum, but only warns on a guessed last-row total', () => {
    const head = 'Taro,****1234,Amazon Mastercard\n2026/07/01,AMAZON.CO.JP,本人,一括,2000,,\n2026/07/02,返品,本人,一括,-500,,\n'
    const labelled = amazonMastercardAdapter.parse({ text: `${head}ご請求金額合計,,,,1400,,` })
    expect(labelled.issues).toContainEqual(expect.objectContaining({ code: 'AMAZON_TOTAL_MISMATCH', severity: 'error' }))
    expect(labelled.metadata).toMatchObject({ statementTotalSource: 'LABELLED_TOTAL' })

    const guessed = amazonMastercardAdapter.parse({ text: `${head},,,,1400,,` })
    expect(guessed.issues).toContainEqual(expect.objectContaining({ code: 'AMAZON_TOTAL_MISMATCH', severity: 'warning' }))
    expect(guessed.metadata).toMatchObject({ statementTotalSource: 'LAST_ROW_HEURISTIC' })

    const proven = amazonMastercardAdapter.parse({ text: `${head}ご請求金額合計,,,,1500,,` })
    expect(proven.issues.filter((issue) => issue.severity === 'error')).toEqual([])
  })

  it('attaches Rakuten FX continuation rows to the preceding transaction', () => {
    const text = '利用日,利用店名・商品名,利用者,支払方法,利用金額,手数料/利息,支払総額,7月支払金額,当月請求額,8月繰越残高\n2026/06/12,ANTHROPIC* CLAUDE SU,本人,一括,3666,0,3666,3666,3666,0\n現地利用額 22.000 USD 変換レート 166.637円,,,,,,,,,'
    const transaction = rakutenEnaviAdapter.parse({ text }).records[0].transactions[0]
    expect(transaction).toMatchObject({ originalAmount: 22, originalCurrency: 'USD', exchangeRate: 166.637, billingAmount: 3666 })
    expect(transaction.lineage.sourceRowEnd).toBe(3)
  })
})
