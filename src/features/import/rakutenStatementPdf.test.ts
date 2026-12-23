import { describe, expect, it } from 'vitest'
import type { ExtractedDocumentDto } from '../../platform'
import { parseRakutenStatementPdf } from './rakutenStatementPdf'

function extracted(lines: readonly string[]): ExtractedDocumentDto {
  return {
    method: 'EMBEDDED_TEXT', text: lines.join('\n'), confidenceBps: 9800, issues: [], pageCount: 1,
    pages: [{ pageNumber: 1, widthPixels: null, heightPixels: null, confidenceBps: 9800, issues: [] }],
    regions: lines.map((text) => ({ pageNumber: 1, coordinateSpace: 'UNLOCATED', boundingBox: null, text, confidenceBps: 9800, provenance: 'PDF_EMBEDDED_TEXT_RKSJ' })),
  }
}

const header = [
  'ご利用代金請求明細書',
  '山田 太郎\t様',
  '楽天カード株式会社',
  '2025\t年\t09\t月ご請求金額',
  '3,000\t円\t楽天\tカード\t(Visa) ****-****-****-9127',
  'お支払日\t返済方法\t引落口座',
  '2025/09/29\t口座振替\tテスト銀行',
  '利用日\t利用店名\t利用者\t支払方法\t利用金額\t手数料\t/\t利息\t支払総額\t当月請求額\t翌月繰越残高',
]

describe('parseRakutenStatementPdf', () => {
  it('turns positioned Rakuten PDF rows into a reconciled card statement', () => {
    const result = parseRakutenStatementPdf(extracted([
      ...header,
      '2025/08/30\tSHOP A\t本人\t*\t1\t回払い\t1,200\t0\t1,200\t1,200\t0',
      '2025/08/31\tSHOP B\t本人\t*\t1\t回払い\t1,800\t0\t1,800\t1,800\t0',
    ]))
    expect(result?.parsed.issues).toEqual([])
    expect(result?.detailCount).toBe(2)
    expect(result?.parsed.records[0]).toMatchObject({
      issuer: 'RAKUTEN_CARD', statementMonth: '2025-09', statementTotal: 3000,
      paymentDueOn: '2025-09-29', maskedCardNumber: '****-****-****-9127', holderName: '山田 太郎',
    })
    expect(result?.parsed.records[0].transactions[0]).toMatchObject({
      usageDate: '2025-08-30', merchant: 'SHOP A', paymentMethod: '1回払い', billingAmount: 1200,
      sourceFields: {
        利用日: '2025/08/30', '利用店名・商品名': 'SHOP A', 利用者: '本人', 支払方法: '1回払い',
        利用金額: '1,200', '手数料/利息': '0', 支払総額: '1,200', 当月請求額: '1,200',
        翌月繰越残高: '0', 新規サイン: '*',
      },
    })
  })

  it('reads which instalment a line is from the line printed above it', () => {
    const result = parseRakutenStatementPdf(extracted([
      ...header,
      '分割\t2\t回払い\t(1\t回目\t)',
      '2025/08/30\tSHOP A\t本人\t*\t2,000\t0\t2,000\t1,000\t1,000',
      '１回目\u3000\t25/09\t1,000\t円',
      '分割\t2\t回払い\t(2\t回目\t)',
      '2025/07/30\tSHOP B\t本人\t2,000\t0\t2,000\t1,000\t0',
      '2025/08/31\tSHOP C\t本人\t*\t1\t回払い\t1,000\t0\t1,000\t1,000\t0',
    ]))
    expect(result?.parsed.issues).toEqual([])
    expect(result?.parsed.records[0].transactions.map((item) => [item.merchant, item.paymentMethod, item.billingAmount])).toEqual([
      ['SHOP A', '分割2回払い(1回目)', 1000], ['SHOP B', '分割2回払い(2回目)', 1000], ['SHOP C', '1回払い', 1000],
    ])
  })

  it('keeps mismatched statement lines reviewable without treating the source PDF as editable', () => {
    const result = parseRakutenStatementPdf(extracted([
      ...header,
      '2025/08/30\tSHOP A\t本人\t*\t1\t回払い\t1,200\t0\t1,200\t1,200\t0',
    ]))
    expect(result?.parsed.issues).toContainEqual(expect.objectContaining({
      code: 'RAKUTEN_PDF_TOTAL_MISMATCH', severity: 'warning', message: expect.stringContaining('レビューで修正'),
    }))
    expect(result?.parsed.metadata).toMatchObject({ detailTotal: 1200, statementDifference: 1800 })
    expect(result?.parsed.records[0]).toMatchObject({ statementTotal: 3000, transactions: [expect.objectContaining({ billingAmount: 1200 })] })
  })

  describe('調整額 and point payments', () => {
    const withDueRow = (total: string, dueRow: string, ...details: string[]) => extracted([
      'ご利用代金請求明細書',
      '山田 太郎\t様',
      '楽天カード株式会社',
      '2026\t年\t11\t月ご請求金額',
      `${total}\t円\t楽天\tカード\t(Visa) ****-****-****-9127`,
      'お支払日\t返済方法\t引落口座\t請求確定日\t利用獲得ポイント\t調整額\t返金額',
      dueRow,
      '利用日\t利用店名\t利用者\t支払方法\t利用金額\t手数料\t/\t利息\t支払総額\t当月請求額\t翌月繰越残高',
      ...details,
    ])
    const shopA = '2026/10/28\tSHOP A\t本人\t*\t1\t回払い\t      1,000\t        0\t      1,000\t      1,000\t          0'
    const shopB = '2026/10/29\tSHOP B\t本人\t*\t1\t回払い\t      2,000\t        0\t      2,000\t      2,000\t          0'

    it('subtracts 調整額 (point payments) before comparing with the statement total', () => {
      const result = parseRakutenStatementPdf(withDueRow('2,773', '2026/11/27\t口座振替\tテスト銀行\t2026/11/23\t      227\tポイント\t       -227\t円\t          0\t円', shopA, shopB))
      expect(result?.parsed.issues).toEqual([])
      expect(result?.parsed.metadata).toMatchObject({ detailTotal: 3000, statementAdjustment: -227, pointsUsed: 227 })
    })

    it('also reconciles older statements that list points used separately from 調整額', () => {
      const result = parseRakutenStatementPdf(withDueRow('2,800', '2026/11/27\t口座振替\tテスト銀行\t2026/11/23\t      200\tポイント\t          0\t円\t          0\t円', shopA, shopB))
      expect(result?.parsed.issues).toEqual([])
    })

    it('still flags a statement that does not reconcile after the adjustment', () => {
      const result = parseRakutenStatementPdf(withDueRow('2,000', '2026/11/27\t口座振替\tテスト銀行\t2026/11/23\t      227\tポイント\t       -227\t円\t          0\t円', shopA, shopB))
      expect(result?.parsed.issues).toContainEqual(expect.objectContaining({ code: 'RAKUTEN_PDF_TOTAL_MISMATCH' }))
    })

    it('skips zero-billing lines with a warning instead of an error', () => {
      const fee = '2026/10/04\tETCカード年会費\t本人\t*\t1\t回払い\t        550\t        0\t          0\t          0\t          0\t          0'
      const result = parseRakutenStatementPdf(withDueRow('3,000', '2026/11/27\t口座振替\tテスト銀行\t2026/11/23\t        0\tポイント\t          0\t円\t          0\t円', shopA, shopB, fee))
      expect(result?.detailCount).toBe(2)
      expect(result?.parsed.issues).toEqual([expect.objectContaining({ code: 'RAKUTEN_PDF_DETAIL_ZERO_BILLING', severity: 'warning' })])
    })
  })

  describe('お支払予定表', () => {
    const dueRow = '2026/11/27\t口座振替\tテスト銀行\t2026/11/23\t      300\tポイント\t     -1,000\t円\t          0\t円'
    const shopA = '2026/10/28\tSHOP A\t本人\t*\t1\t回払い\t      4,000\t        0\t      4,000\t      4,000\t          0'
    const shopB = '2026/10/29\tSHOP B\t本人\t*\t1\t回払い\t      2,000\t        0\t      2,000\t      2,000\t          0'
    const statement = (total: string, scheduled: string | null, row = dueRow) => extracted([
      'ご利用代金請求明細書', '山田 太郎\t様', '楽天カード株式会社',
      '2026\t年\t11\t月ご請求金額',
      `${total}\t円\t楽天\tカード\t(Visa) ****-****-****-9127`,
      'お支払日\t返済方法\t引落口座\t請求確定日\t利用獲得ポイント\t調整額\t返金額', row,
      '利用日\t利用店名\t利用者\t支払方法\t利用金額\t手数料\t/\t利息\t支払総額\t当月請求額\t翌月繰越残高',
      shopA, shopB,
      'お支払予定表', 'ご請求年月\tご請求予定金額\tお支払い後残高',
      ...(scheduled === null ? [] : [`2026/11\t   ${scheduled}\t円\t   0\t円`, '2026/12\t   9,999\t円\t   0\t円']),
    ])

    it('explains a ご請求金額 below the schedule as the part settled with points or prepayment', () => {
      // 6,000 of lines − 1,000 調整額 = 5,000 scheduled; ご請求金額 4,100 is after 900 of points.
      const result = parseRakutenStatementPdf(statement('4,100', '5,000'))
      expect(result?.parsed.issues).toEqual([])
      expect(result?.parsed.metadata).toMatchObject({ scheduledBilling: 5000, paidOtherwiseJpy: 900 })
    })

    it('accepts a schedule printed without 調整額, as newer statements do', () => {
      const result = parseRakutenStatementPdf(statement('5,000', '6,000'))
      expect(result?.parsed.issues).toEqual([])
      expect(result?.parsed.metadata).toMatchObject({ scheduledBilling: 6000, paidOtherwiseJpy: 1000 })
    })

    it('warns when the schedule matches neither reading of the lines', () => {
      const result = parseRakutenStatementPdf(statement('5,000', '7,777'))
      expect(result?.parsed.issues).toContainEqual(expect.objectContaining({ code: 'RAKUTEN_PDF_SCHEDULE_MISMATCH', severity: 'warning' }))
    })

    it('downgrades a missing or 0円 ご請求金額 to a warning when the schedule confirms the lines', () => {
      const confirmed = parseRakutenStatementPdf(statement('0', '5,000'))
      expect(confirmed?.parsed.issues).toEqual([expect.objectContaining({ code: 'RAKUTEN_PDF_STATEMENT_TOTAL_MISSING', severity: 'warning' })])
      expect(confirmed?.parsed.records[0]).toMatchObject({ statementTotal: null })
      const unconfirmed = parseRakutenStatementPdf(statement('0', null))
      expect(unconfirmed?.parsed.issues).toContainEqual(expect.objectContaining({ code: 'RAKUTEN_PDF_STATEMENT_TOTAL_MISSING', severity: 'error' }))
    })
  })

  it('leaves unrelated PDFs to the receipt/source-only flow', () => {
    expect(parseRakutenStatementPdf(extracted(['領収書', '合計 1,200円']))).toBeNull()
  })
})
