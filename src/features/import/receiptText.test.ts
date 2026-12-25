import { describe, expect, it } from 'vitest'
import { buildReceiptImport, parseReceiptText } from './receiptText'

describe('receipt text normalization', () => {
  it('extracts merchant, Japanese date and receipt total', () => {
    expect(parseReceiptText('セブンイレブン 新宿店\n2026年7月12日 18:42\n合計 ¥1,480')).toMatchObject({
      merchant: 'セブンイレブン 新宿店', occurredOn: '2026-07-12', amountJpy: 1480, confidenceBps: 10000,
    })
  })

  it('pairs PP-OCRv5 labels and amounts detected as separate lines', () => {
    expect(parseReceiptText([
      'Receipt Letter',
      '2015年11月22日',
      '餃子/鍋',
      '¥598',
      '税金8.00%',
      '¥218',
      '合計',
      '￥2,945',
      '現金',
      '￥3,000',
      'お釣',
      '￥55',
    ].join('\n'))).toMatchObject({
      occurredOn: '2015-11-22',
      amountJpy: 2945,
      taxes: [{ ratePercent: 8, taxAmountJpy: 218 }],
      items: [{ description: '餃子/鍋', amountJpy: 598 }],
      paymentMethod: '現金',
    })
  })

  it('compacts wide-spaced yen digits emitted by PP-OCRv5', () => {
    expect(parseReceiptText([
      '/EON STYLE',
      '2024/6/24（月）',
      'アサヒ富士山エコラベル',
      '98',
      'クーリッシュ x カルピス',
      '118',
      '小計',
      '￥216',
      '合計',
      '￥23 3',
      'AEONPay(チャージ払い)',
      '￥233',
    ].join('\n'))).toMatchObject({
      occurredOn: '2024-06-24',
      amountJpy: 233,
      issues: [],
      items: [
        expect.objectContaining({ description: 'アサヒ富士山エコラベル', amountJpy: 98 }),
        expect.objectContaining({ description: 'クーリッシュ x カルピス', amountJpy: 118 }),
      ],
      paymentMethod: 'AEONPay',
    })
  })

  it('treats a leading tax marker as part of a standalone item price', () => {
    expect(parseReceiptText([
      'セブンイレブン',
      '2022年09月06日（火）18:18',
      '7P挽きたて珈琲無糖900',
      '*138',
      '7Pロースハム',
      '*98',
      '小計（税抜8%）',
      '￥236',
      '合計',
      '￥254',
    ].join('\n'))).toMatchObject({
      occurredOn: '2022-09-06',
      amountJpy: 254,
      items: [
        expect.objectContaining({ description: '7P挽きたて珈琲無糖900', amountJpy: 138 }),
        expect.objectContaining({ description: '7Pロースハム', amountJpy: 98 }),
      ],
    })
  })

  it('refuses statement-like text instead of creating an aggregate expense', async () => {
    const extracted = { method: 'EMBEDDED_TEXT' as const, confidenceBps: 9000, issues: [], text: 'CARD\n2026/07/01 A\n2026/07/02 B\n2026/07/03 C\n2026/07/04 D\nTOTAL 20,000' }
    const result = await buildReceiptImport(extracted, {
      householdId: 'family', filename: 'statement.pdf', mediaType: 'application/pdf', byteSize: 100,
      sha256: 'a'.repeat(64), sourceModifiedAt: null, accountId: 'family-cash',
    }, () => 'id', async () => 'b'.repeat(64))
    expect(result.request).toBeNull()
    expect(result.fields.issues).toContain('STATEMENT_LIKELY')
  })

  it('preserves a multi-page OCR document and creates candidates only for independently parseable receipt pages', async () => {
    const lines = (pageNumber: number, text: string) => text.split('\n').map((line) => ({
      pageNumber, coordinateSpace: 'PIXELS' as const, boundingBox: { left: 0, top: 0, width: 100, height: 20 },
      text: line, confidenceBps: 9000, provenance: 'TESSERACT_LINE',
    }))
    const extracted = {
      method: 'OCR' as const,
      confidenceBps: 8600,
      issues: [],
      text: 'スーパーA\n2026/07/12\n合計 1,200\nCARD STATEMENT\n2026/07/01 A\n2026/07/02 B\n2026/07/03 C\n2026/07/04 D\nTOTAL 20,000\nOCRできないページ',
      pageCount: 3,
      pages: [
        { pageNumber: 1, widthPixels: 1000, heightPixels: 1400, confidenceBps: 9200, issues: [] },
        { pageNumber: 2, widthPixels: 1000, heightPixels: 1400, confidenceBps: 8700, issues: [] },
        { pageNumber: 3, widthPixels: 1000, heightPixels: 1400, confidenceBps: 3000, issues: ['NO_TEXT'] },
      ],
      regions: [
        ...lines(1, 'スーパーA\n2026/07/12\n合計 1,200'),
        ...lines(2, 'CARD STATEMENT\n2026/07/01 A\n2026/07/02 B\n2026/07/03 C\n2026/07/04 D\nTOTAL 20,000'),
        ...lines(3, 'OCRできないページ'),
      ],
    }
    let sequence = 0
    const result = await buildReceiptImport(extracted, {
      householdId: 'family', filename: 'mixed.pdf', mediaType: 'application/pdf', byteSize: 100,
      sha256: 'a'.repeat(64), sourceModifiedAt: null, accountId: 'family-cash',
    }, () => `id-${++sequence}`, async () => 'b'.repeat(64))

    expect(result.request).not.toBeNull()
    expect(result.request?.records).toHaveLength(2)
    expect(result.request?.candidates).toEqual([
      expect.objectContaining({ occurredOn: '2026-07-12', amountJpy: 1200, merchantRaw: 'スーパーA', descriptionRaw: 'Receipt document page 1' }),
    ])
    expect(result.pageResults.map(({ pageNumber, candidateCreated }) => ({ pageNumber, candidateCreated }))).toEqual([
      { pageNumber: 1, candidateCreated: true },
      { pageNumber: 2, candidateCreated: false },
      { pageNumber: 3, candidateCreated: false },
    ])
    const payload = JSON.parse(result.request!.records[0].payloadJson)
    expect(payload).toMatchObject({ evidenceVersion: 5, documentClassification: 'PAGE_WISE_RECEIPT_REVIEW' })
    expect(payload.extraction.pages).toHaveLength(3)
    expect(payload.receiptPages).toHaveLength(3)
    const pagePayload = JSON.parse(result.request!.records[1].payloadJson)
    expect(pagePayload).toMatchObject({ documentPageNumber: 1, receipt: { amountJpy: 1200 } })
    expect(result.request?.candidates[0].evidence).toEqual([
      { sourceRecordId: result.request?.records[1].id, role: 'PRIMARY' },
      { sourceRecordId: result.request?.records[0].id, role: 'SUPPORTING' },
    ])
  })

  it('preserves a multi-page statement OCR as source evidence without creating an aggregate expense', async () => {
    const statement = 'CARD STATEMENT\n2026/07/01 A\n2026/07/02 B\n2026/07/03 C\n2026/07/04 D\nTOTAL 20,000'
    const result = await buildReceiptImport({
      method: 'OCR', text: statement, confidenceBps: 9000, issues: [], pageCount: 2,
      pages: [
        { pageNumber: 1, widthPixels: 1000, heightPixels: 1400, confidenceBps: 9000, issues: [] },
        { pageNumber: 2, widthPixels: 1000, heightPixels: 1400, confidenceBps: 0, issues: ['NO_TEXT'] },
      ],
      regions: statement.split('\n').map((text) => ({ pageNumber: 1, coordinateSpace: 'PIXELS', boundingBox: null, text, confidenceBps: 9000, provenance: 'TESSERACT_LINE' })),
    }, {
      householdId: 'family', filename: 'statement.pdf', mediaType: 'application/pdf', byteSize: 100,
      sha256: 'a'.repeat(64), sourceModifiedAt: null, accountId: 'family-cash',
    }, () => globalThis.crypto.randomUUID(), async () => 'b'.repeat(64))

    expect(result.request?.records).toHaveLength(1)
    expect(result.request?.candidates).toEqual([])
    expect(result.pageResults.every((page) => !page.candidateCreated)).toBe(true)
  })

  it('keeps a complete but low-confidence OCR result pending for human review', async () => {
    const extracted = { method: 'OCR' as const, confidenceBps: 6200, issues: ['LOW_CONFIDENCE'], text: 'セブンイレブン\n2026/07/12\n合計 1,480' }
    const result = await buildReceiptImport(extracted, {
      householdId: 'family', filename: 'receipt.jpg', mediaType: 'image/jpeg', byteSize: 100,
      sha256: 'a'.repeat(64), sourceModifiedAt: null, accountId: 'family-cash',
    }, () => globalThis.crypto.randomUUID(), async () => 'b'.repeat(64))

    expect(result.request?.candidates[0]).toMatchObject({
      extractionConfidenceBps: 6200,
      normalizationConfidenceBps: 10000,
      reviewStatus: 'PENDING',
      attributionKind: 'HOUSEHOLD', attributedMemberId: null,
      audienceVisibility: 'SHARED', audienceMemberId: null,
    })
    expect(result.request).toMatchObject({ audienceVisibility: 'SHARED', audienceMemberId: null })
  })

  it('preserves a personal mobile capture scope through the review candidate', async () => {
    const extracted = { method: 'OCR' as const, confidenceBps: 9000, issues: [], text: 'スーパー\n2026/07/12\n合計 1,480' }
    const result = await buildReceiptImport(extracted, {
      householdId: 'family', filename: 'mobile.jpg', mediaType: 'image/jpeg', byteSize: 100,
      sha256: 'a'.repeat(64), sourceModifiedAt: '2026-07-12T10:00:00Z', accountId: 'family-cash',
      sourceType: 'CAMERA_SCAN', audienceVisibility: 'PERSONAL', audienceMemberId: 'member-a',
      attributionKind: 'MEMBER', attributedMemberId: 'member-a',
    }, () => globalThis.crypto.randomUUID(), async () => 'b'.repeat(64))

    expect(result.request).toMatchObject({
      sourceType: 'CAMERA_SCAN', audienceVisibility: 'PERSONAL', audienceMemberId: 'member-a',
      candidates: [expect.objectContaining({
        attributionKind: 'MEMBER', attributedMemberId: 'member-a',
        audienceVisibility: 'PERSONAL', audienceMemberId: 'member-a', reviewStatus: 'READY',
      })],
    })
  })

  it('preserves iCloud Drive provenance for a receipt imported from a synced folder', async () => {
    const extracted = { method: 'OCR' as const, confidenceBps: 9000, issues: [], text: 'スーパー\n2026/07/12\n合計 1,480' }
    const result = await buildReceiptImport(extracted, {
      householdId: 'family', filename: 'icloud-receipt.jpg', mediaType: 'image/jpeg', byteSize: 100,
      sha256: 'a'.repeat(64), sourceModifiedAt: '2026-07-12T10:00:00Z', accountId: 'family-cash',
      sourceType: 'ICLOUD_PICKER',
    }, () => globalThis.crypto.randomUUID(), async () => 'b'.repeat(64))

    expect(result.request?.sourceType).toBe('ICLOUD_PICKER')
  })

  it('extracts item, Japanese tax, coupon and points evidence with line provenance', () => {
    const receipt = parseReceiptText([
      'スーパー新宿店',
      '2026年7月12日',
      '牛乳 238',
      '洗剤 x2 760',
      '8%対象 238',
      '消費税10% 69',
      'クーポン -100',
      'ポイント利用 41',
      '合計 926',
    ].join('\n'))

    expect(receipt.items).toEqual([
      expect.objectContaining({ description: '牛乳', amountJpy: 238, quantity: null, provenance: expect.objectContaining({ lineNumber: 3 }) }),
      expect.objectContaining({ description: '洗剤', amountJpy: 760, quantity: 2, provenance: expect.objectContaining({ lineNumber: 4 }) }),
    ])
    expect(receipt.taxes).toEqual([
      expect.objectContaining({ ratePercent: 8, taxableAmountJpy: 238, provenance: expect.objectContaining({ lineNumber: 5 }) }),
      expect.objectContaining({ ratePercent: 10, taxAmountJpy: 69, provenance: expect.objectContaining({ lineNumber: 6 }) }),
    ])
    expect(receipt).toMatchObject({ couponAmountJpy: 100, pointsUsedJpy: 41 })
    expect(receipt.couponEvidence).toEqual([
      expect.objectContaining({ amountJpy: 100, confidenceBps: 8500, provenance: expect.objectContaining({ lineNumber: 7 }) }),
    ])
    expect(receipt.pointsUsedEvidence).toEqual([
      expect.objectContaining({ amountJpy: 41, confidenceBps: 8500, provenance: expect.objectContaining({ lineNumber: 8 }) }),
    ])
    expect(receipt.reconciliation).toEqual({ status: 'DELTA', itemTotalJpy: 998, totalAmountJpy: 926, deltaJpy: 72 })
  })

  it('separates quantity, subtotal, payment and change lines from Japanese items', () => {
    const receipt = parseReceiptText([
      'スーパー東京店',
      '2026/07/13',
      'りんご 2点 @120 240',
      '洗剤 @380 ×2 760',
      '小計 1,000',
      '10%対象(外税) 1,000',
      '消費税10% 100',
      '合計 1,100',
      'クレジット お支払 1,100',
      'お釣り 0',
    ].join('\n'))

    expect(receipt.items).toEqual([
      expect.objectContaining({ description: 'りんご', quantity: 2, amountJpy: 240 }),
      expect.objectContaining({ description: '洗剤', quantity: 2, amountJpy: 760 }),
    ])
    expect(receipt).toMatchObject({ subtotalJpy: 1000, changeJpy: 0, paymentMethod: 'クレジット', taxMode: 'EXCLUDED' })
  })

  it('normalizes full-width receipt text and Japanese era dates', () => {
    const receipt = parseReceiptText([
      'コンビニ東京店',
      '令和８年７月１３日',
      'おにぎり ２個 ３２０円',
      '税込合計 ￥３２０',
      'Ｓｕｉｃａ お支払額 ￥３２０',
    ].join('\n'))

    expect(receipt).toMatchObject({ occurredOn: '2026-07-13', amountJpy: 320, paymentMethod: 'Suica', taxMode: 'INCLUDED' })
    expect(receipt.items).toEqual([expect.objectContaining({ description: 'おにぎり', quantity: 2, amountJpy: 320 })])
    expect(receipt.reconciliation).toEqual({ status: 'EXACT', itemTotalJpy: 320, totalAmountJpy: 320, deltaJpy: 0 })
  })

  it('assigns tax rates only from explicit percentages, light-tax markers, or a marker legend', () => {
    const receipt = parseReceiptText([
      'スーパー東京店',
      '2026/07/14',
      '牛乳※ 238',
      '洗剤 10% 760',
      'パン 軽 200',
      '雑貨 * 100',
      '※は軽減税率対象商品',
      '合計 1,298',
    ].join('\n'))

    expect(receipt.items).toEqual([
      expect.objectContaining({ description: '牛乳', amountJpy: 238, taxRatePercent: 8 }),
      expect.objectContaining({ description: '洗剤', amountJpy: 760, taxRatePercent: 10 }),
      expect.objectContaining({ description: 'パン', amountJpy: 200, taxRatePercent: 8 }),
      expect.objectContaining({ description: '雑貨', amountJpy: 100, taxRatePercent: null }),
    ])
    expect(receipt.reconciliation).toEqual({ status: 'EXACT', itemTotalJpy: 1298, totalAmountJpy: 1298, deltaJpy: 0 })
  })

  it('retains every coupon and point line as evidence and sums only known amounts', () => {
    const receipt = parseReceiptText([
      'スーパー東京店',
      '2026/07/14',
      'クーポン -100',
      '会員値引 -20',
      'ポイント利用 41',
      'ポイント使用 読取不能',
      '合計 839',
    ].join('\n'))

    expect(receipt.couponAmountJpy).toBe(120)
    expect(receipt.pointsUsedJpy).toBe(41)
    expect(receipt.couponEvidence.map((item) => item.amountJpy)).toEqual([100, 20])
    expect(receipt.pointsUsedEvidence).toEqual([
      expect.objectContaining({ amountJpy: 41, confidenceBps: 8500, provenance: expect.objectContaining({ lineNumber: 5 }) }),
      expect.objectContaining({ amountJpy: null, confidenceBps: 5000, provenance: expect.objectContaining({ lineNumber: 6 }) }),
    ])
    expect(receipt.reconciliation).toEqual({ status: 'NO_ITEMS', itemTotalJpy: null, totalAmountJpy: 839, deltaJpy: null })
  })

  it.each([
    ['電子マネ', '電子マネー'],
    ['電子マネー', '電子マネー'],
    ['iD', 'iD'],
  ])('does not count the payment line %s as an item', (line, paymentMethod) => {
    const receipt = parseReceiptText(`匿名スーパー\n2024/06/24\n商品A\n¥98\n商品B\n¥118\n合計\n¥216\n${line}\n¥216`)
    expect(receipt.items.map((item) => item.amountJpy)).toEqual([98, 118])
    expect(receipt.reconciliation.status).toBe('EXACT')
    expect(receipt.paymentMethod).toBe(paymentMethod)
  })

  it('reads a coupon line whose long vowel mark OCR dropped as a coupon, not an item', () => {
    const receipt = parseReceiptText('匿名スーパー\n2024/06/24\n商品A\n¥98\nクポン\n¥10\n合計\n¥88')
    expect(receipt.items.map((item) => item.amountJpy)).toEqual([98])
    expect(receipt.couponAmountJpy).toBe(10)
  })

  it('keeps an item whose name only starts with the letters of iD', () => {
    const receipt = parseReceiptText('匿名スーパー\n2024/06/24\nIDケース ¥300\n合計 ¥300')
    expect(receipt.items).toMatchObject([{ description: 'IDケース', amountJpy: 300 }])
  })

  it('reads the consumption tax when OCR writes 費 as its simplified form', () => {
    const receipt = parseReceiptText('匿名コンビニ\n2022年09月06日\n商品\n*236\n消费税等(8%)\n¥18\n合計\n¥254')
    expect(receipt.taxes).toMatchObject([{ ratePercent: 8, taxAmountJpy: 18 }])
  })
})
