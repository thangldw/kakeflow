import { describe, expect, it } from 'vitest'
import { jcbMyJcbAdapter, smbcVpassAdapter } from '../../ingestion'
import type { ParsedImport } from '../../ingestion/types'
import { mapParsedImportToStartImport, type HashFn, type IdFactory, type ImportMapperInput } from './importMapper'

function dependencies(): { ids: IdFactory; hash: HashFn } {
  let sequence = 0
  return {
    ids: { next: (kind) => `${kind}-${++sequence}` },
    hash: async (value) => `sha256:${value.length}:${Array.from(value).reduce((sum, char) => sum + char.charCodeAt(0), 0)}`.padEnd(64, '0').slice(0, 64),
  }
}

function input(parsed: ParsedImport<unknown>): ImportMapperInput {
  return {
    file: {
      householdId: 'household-1', sourceType: 'MANUAL_UPLOAD', originalFilename: 'history.csv', mediaType: 'text/csv',
      byteSize: 42, sha256: 'a'.repeat(64), sourceModifiedAt: '2026-07-12T10:00:00Z', accountId: 'account-1', adapterVersion: '1',
    },
    detectedAdapterId: parsed.adapterId,
    parsed,
  }
}

describe('import mapper', () => {
  it('maps a bank row to Rust StartImport camelCase without binary data', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'japanese-bank-ledger-v1', issues: [], metadata: {}, records: [{
      kind: 'bank-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['2026/07/27', 'ラクテンカード', '204987'] },
      transactionDate: '2026-07-27', description: 'ラクテンカード', descriptionDetail: '', outgoingAmount: 204987, incomingAmount: null,
      balance: 100000, memo: '', fundsAvailabilityCode: '', debitCreditCode: '出', suggestedType: 'CARD_PAYMENT',
    }] }
    const deps = dependencies()
    const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.issues).toEqual([])
    expect(result.request).toMatchObject({ householdId: 'household-1', adapterId: parsed.adapterId, byteSize: 42, audienceVisibility: 'SHARED', audienceMemberId: null })
    expect(result.request).not.toHaveProperty('fileBytes')
    expect(result.request.records).toHaveLength(1)
    expect(JSON.parse(result.request.records[0].payloadJson)).toEqual({ sourceRow: 2, sourceRowEnd: 2, rawFields: ['2026/07/27', 'ラクテンカード', '204987'] })
    expect(result.request.records[0].recordHash).toHaveLength(64)
    expect(result.request.candidates[0]).toMatchObject({ amountJpy: 204987, direction: 'OUT', occurredOn: '2026-07-27', accountId: 'account-1', reviewStatus: 'PENDING', attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null })
    expect(result.request.cardStatements).toEqual([])
  })

  it('preserves iCloud Drive provenance in the canonical import request', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'japanese-bank-ledger-v1', issues: [], metadata: {}, records: [] }
    const deps = dependencies()
    const base = input(parsed)
    const result = await mapParsedImportToStartImport({ ...base, file: { ...base.file, sourceType: 'ICLOUD_PICKER' } }, deps.ids, deps.hash)

    expect(result.request.sourceType).toBe('ICLOUD_PICKER')
  })

  it('persists the selected email attachment part beside the immutable email source row', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'japanese-bank-ledger-v1', issues: [], metadata: {}, records: [{
      kind: 'bank-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['2026/07/27', '給与'], sourcePart: 'bank.csv' },
      transactionDate: '2026-07-27', description: '給与', descriptionDetail: '', outgoingAmount: null, incomingAmount: 300000,
      balance: null, memo: '', fundsAvailabilityCode: '', debitCreditCode: 'IN', suggestedType: 'UNKNOWN',
    }] }
    const deps = dependencies()
    const result = await mapParsedImportToStartImport({
      ...input(parsed), file: { ...input(parsed).file, originalFilename: 'statement.eml', mediaType: 'message/rfc822' },
    }, deps.ids, deps.hash)

    expect(result.request).toMatchObject({ originalFilename: 'statement.eml', mediaType: 'message/rfc822' })
    expect(JSON.parse(result.request.records[0].payloadJson)).toMatchObject({ sourcePart: 'bank.csv', sourceRow: 2 })
  })

  it('preserves a custom parser external transaction ID on the review candidate', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'custom-delimited-v1', issues: [], metadata: { profileId: 'custom' }, records: [{
      kind: 'bank-transaction', lineage: { sourceRow: 8, sourceRowEnd: 8, rawFields: ['2026-07-12', 'Store', '-1200', 'bank-row-9'] },
      transactionDate: '2026-07-12', description: 'Store', descriptionDetail: '', outgoingAmount: 1200, incomingAmount: null,
      externalTransactionId: 'bank-row-9', balance: null, memo: '', fundsAvailabilityCode: '', debitCreditCode: 'OUT', suggestedType: 'UNKNOWN',
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)
    expect(result.request.candidates).toHaveLength(1)
    expect(result.request.candidates[0]).toMatchObject({ externalTransactionId: 'bank-row-9', reviewStatus: 'PENDING' })
    expect(result.request.records[0]).toMatchObject({ rowNumber: 8 })
  })

  it('carries every Money Forward semantic hint and named source field into staging', async () => {
    const sourceFields = { 計算対象: '1', 日付: '2026/07/12', 内容: 'カード引落', '金額(円)': '-1000', 保有金融機関: 'MUFG', 大項目: '振替', 中項目: 'カード', メモ: 'July', 振替: '1', ID: 'mf-1' }
    const parsed: ParsedImport<unknown> = { adapterId: 'money-forward-me-household-ledger-v1', issues: [], metadata: {}, records: [{
      kind: 'money-forward-household-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: Object.values(sourceFields) },
      sourceFields, calculationTarget: false, transactionDate: '2026-07-12', content: 'カード引落', signedAmountJpy: -1000,
      institution: 'MUFG', majorCategory: '振替', minorCategory: 'カード', memo: 'July', isTransfer: true, externalTransactionId: 'mf-1',
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport({ ...input(parsed), institutionAccountMappings: { MUFG: 'account-1' } }, deps.ids, deps.hash)
    expect(result.request.candidates[0]).toMatchObject({
      accountId: 'account-1', direction: 'OUT', amountJpy: 1000, calculationTarget: false,
      suggestedTransactionType: 'TRANSFER', externalSource: 'MONEY_FORWARD_ME', externalTransactionId: 'mf-1',
      institutionRaw: 'MUFG', categoryMajorRaw: '振替', categoryMinorRaw: 'カード', memoRaw: 'July',
    })
    expect(result.request.candidates[0].externalFactHash).toHaveLength(64)
    expect(JSON.parse(result.request.records[0].payloadJson)).toMatchObject({ fields: sourceFields })
  })

  it('maps each Money Forward institution independently and rejects incomplete or unknown mappings', async () => {
    const makeRecord = (sourceRow: number, institution: string, amount: number) => ({
      kind: 'money-forward-household-transaction' as const,
      lineage: { sourceRow, sourceRowEnd: sourceRow, rawFields: [institution, String(amount)] },
      sourceFields: { 保有金融機関: institution, '金額(円)': String(amount) }, calculationTarget: true,
      transactionDate: '2026-07-12', content: `${institution} item`, signedAmountJpy: amount,
      institution, majorCategory: '食費', minorCategory: '食料品', memo: '', isTransfer: false,
      externalTransactionId: `mf-${sourceRow}`,
    })
    const parsed: ParsedImport<unknown> = {
      adapterId: 'money-forward-me-household-ledger-v1', issues: [], metadata: { institutions: ['MUFG', '楽天銀行'] },
      records: [makeRecord(2, 'MUFG', -1000), makeRecord(3, '楽天銀行', 3000)],
    }
    const deps = dependencies()
    const mapped = await mapParsedImportToStartImport({ ...input(parsed), file: { ...input(parsed).file, accountId: null }, institutionAccountMappings: { MUFG: 'bank-1', 楽天銀行: 'bank-2' } }, deps.ids, deps.hash)
    expect(mapped.issues).toEqual([])
    expect(mapped.request.candidates.map((candidate) => [candidate.institutionRaw, candidate.accountId])).toEqual([['MUFG', 'bank-1'], ['楽天銀行', 'bank-2']])

    const incompleteDeps = dependencies()
    const incomplete = await mapParsedImportToStartImport({ ...input(parsed), institutionAccountMappings: { MUFG: 'bank-1', UNKNOWN: 'bank-9' } }, incompleteDeps.ids, incompleteDeps.hash)
    expect(incomplete.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'ACCOUNT_MAPPING_MISSING', message: expect.stringContaining('楽天銀行') }),
      expect.objectContaining({ code: 'ACCOUNT_MAPPING_UNKNOWN', message: expect.stringContaining('UNKNOWN') }),
    ]))
    expect(incomplete.request.records).toEqual([])
    expect(incomplete.request.candidates).toEqual([])

    const inheritedNameDeps = dependencies()
    const inheritedNameParsed = { ...parsed, metadata: { institutions: ['toString'] }, records: [makeRecord(4, 'toString', -500)] }
    const inheritedName = await mapParsedImportToStartImport({ ...input(inheritedNameParsed), institutionAccountMappings: {} }, inheritedNameDeps.ids, inheritedNameDeps.hash)
    expect(inheritedName.issues).toContainEqual(expect.objectContaining({ code: 'ACCOUNT_MAPPING_MISSING', message: expect.stringContaining('toString') }))
    expect(inheritedName.request.candidates).toEqual([])
  })

  it('groups PayPay legs while preserving primary, supporting, and split-funding evidence', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'paypay-history-v1', issues: [], metadata: {}, records: [{
      kind: 'wallet-event', transactionId: 'pay-1', occurredAt: '2026-07-10T12:30:00+09:00', counterparty: '店舗', eventType: 'Payment + Points, Balance Earned',
      totalOutgoing: 998, totalIncoming: 1, legs: [
        { lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['payment'] }, transactionType: 'Payment', outgoingAmount: 998, incomingAmount: null, paymentOption: 'Point (41yen), VISA (957yen)', funding: [{ method: 'Point', amount: 41, currency: 'JPY' }, { method: 'VISA', amount: 957, currency: 'JPY' }] },
        { lineage: { sourceRow: 3, sourceRowEnd: 3, rawFields: ['points'] }, transactionType: 'Points, Balance Earned', outgoingAmount: null, incomingAmount: 1, paymentOption: '', funding: [] },
      ],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.request.records).toHaveLength(2)
    expect(result.request.candidates).toHaveLength(1)
    expect(result.request.candidates[0].evidence.map(({ role }) => role)).toEqual(['FUNDING_LEG', 'SUPPORTING'])
    expect(result.request.candidates[0]).toMatchObject({ amountJpy: 998, direction: 'OUT', externalTransactionId: 'pay-1' })
    expect(result.request.cardStatements).toEqual([])
  })

  it('names the bank of a top-up, but not the method of a payment', async () => {
    const leg = (sourceRow: number, transactionType: string, paymentOption: string) => ({ lineage: { sourceRow, sourceRowEnd: sourceRow, rawFields: [transactionType] }, transactionType, outgoingAmount: transactionType === 'Payment' ? 500 : null, incomingAmount: transactionType === 'Payment' ? null : 500, paymentOption, funding: [] })
    const event = (transactionId: string, item: ReturnType<typeof leg>) => ({ kind: 'wallet-event', transactionId, occurredAt: '2026-07-10T12:30:00+09:00', counterparty: 'PayPay', eventType: item.transactionType, totalOutgoing: 0, totalIncoming: 0, legs: [item] })
    const parsed: ParsedImport<unknown> = { adapterId: 'paypay-history-v1', issues: [], metadata: {}, records: [event('a', leg(2, 'Top-Up', 'テスト銀行 *****02')), event('b', leg(3, 'Payment', 'テスト銀行 *****02')), event('c', leg(4, 'Top-Up', 'セブン ATM'))] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)
    expect(result.request.candidates.map((item) => item.merchantRaw)).toEqual(['テスト銀行', 'PayPay', 'PayPay'])
  })

  it('maps every PayPay v2 non-supporting leg once and keeps point rows as supporting evidence without invented semantics', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'paypay-history-v2', issues: [], metadata: {}, records: [{
      kind: 'wallet-event', transactionId: 'pay-v2-1', occurredAt: '2026-07-10T12:30:00+09:00', counterparty: '店舗',
      eventType: 'Payment + Unrecognized Future Event + Points, Balance Earned', totalOutgoing: 998, totalIncoming: 501,
      legs: [
        { lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['payment'] }, transactionType: 'Payment', outgoingAmount: 998, incomingAmount: null, paymentOption: 'Point (41yen), VISA (957yen)', funding: [{ method: 'Point', amount: 41, currency: 'JPY' }, { method: 'VISA', amount: 957, currency: 'JPY' }] },
        { lineage: { sourceRow: 3, sourceRowEnd: 3, rawFields: ['unknown'] }, transactionType: 'Unrecognized Future Event', outgoingAmount: null, incomingAmount: 500, paymentOption: '', funding: [] },
        { lineage: { sourceRow: 4, sourceRowEnd: 4, rawFields: ['points'] }, transactionType: 'Points, Balance Earned', outgoingAmount: null, incomingAmount: 1, paymentOption: '', funding: [] },
      ],
    }] }
    const deps = dependencies()
    const base = input(parsed)
    const result = await mapParsedImportToStartImport({ ...base, file: { ...base.file, adapterVersion: '2' } }, deps.ids, deps.hash)

    expect(result.issues).toEqual([])
    expect(result.request).toMatchObject({ adapterId: 'paypay-history-v2', adapterVersion: '2' })
    expect(result.request.records.map((record) => record.rowNumber)).toEqual([2, 3, 4])
    expect(result.request.candidates).toHaveLength(2)
    expect(result.request.candidates[0]).toMatchObject({ direction: 'OUT', amountJpy: 998, descriptionRaw: 'Payment', suggestedTransactionType: null })
    expect(result.request.candidates[0].evidence.map(({ role }) => role)).toEqual(['FUNDING_LEG', 'SUPPORTING'])
    expect(result.request.candidates[1]).toMatchObject({ direction: 'IN', amountJpy: 500, descriptionRaw: 'Unrecognized Future Event', suggestedTransactionType: null })
    expect(result.request.candidates[1].evidence.map(({ role }) => role)).toEqual(['PRIMARY', 'SUPPORTING'])
    expect(result.request.candidates.flatMap(({ evidence }) => evidence).filter(({ sourceRecordId }) => sourceRecordId === result.request.records[2].id)).toHaveLength(2)
  })

  it('maps card refunds and marks merged Rakuten lineage as continuation evidence', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'rakuten-enavi-v1', issues: [], metadata: {}, records: [{
      kind: 'card-statement', issuer: 'RAKUTEN_CARD', statementTotal: -3666, transactions: [{
        kind: 'card-transaction', lineage: { sourceRow: 4, sourceRowEnd: 5, rawFields: ['ANTHROPIC', '-3666', '現地利用額 22.000'] },
        usageDate: '2026-06-20', merchant: 'ANTHROPIC', userName: '', paymentMethod: '一括', billingAmount: -3666,
        feeOrInterest: 0, originalAmount: 22, originalCurrency: 'USD', exchangeRate: 166.637, isRefund: true, rawExtra: {},
      }],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.request.candidates[0]).toMatchObject({ amountJpy: 3666, direction: 'IN', merchantRaw: 'ANTHROPIC' })
    expect(result.request.candidates[0].evidence.map(({ role }) => role)).toEqual(['CONTINUATION'])
    expect(result.request.cardStatements).toEqual([])
  })

  it('retains card statement total and candidate line grouping', async () => {
    const sourceFields = {
      利用日: '2026/06/10', '利用店名・商品名': 'STORE', 利用者: '本人', 支払方法: '一括', 利用金額: '5000',
      '手数料/利息': '0', 支払総額: '5000', '7月支払金額': '5000', 当月請求額: '5000', '8月繰越残高': '0', 新規サイン: '*',
    }
    const parsed: ParsedImport<unknown> = { adapterId: 'rakuten-enavi-v1', issues: [], metadata: {}, records: [{
      kind: 'card-statement', issuer: 'RAKUTEN_CARD', statementTotal: 4000, transactions: [
        { kind: 'card-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['STORE', '5000'] }, sourceFields, usageDate: '2026-06-10', merchant: 'STORE', userName: '', paymentMethod: '一括', billingAmount: 5000, feeOrInterest: 0, isRefund: false, rawExtra: {} },
        { kind: 'card-transaction', lineage: { sourceRow: 3, sourceRowEnd: 3, rawFields: ['REFUND', '-1000'] }, usageDate: '2026-06-20', merchant: 'REFUND', userName: '', paymentMethod: '一括', billingAmount: -1000, feeOrInterest: 0, isRefund: true, rawExtra: {} },
      ],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.request.cardStatements).toHaveLength(1)
    expect(result.request.cardStatements[0]).toMatchObject({
      cardAccountId: 'account-1', issuer: 'RAKUTEN_CARD', periodStart: '2026-06-10', periodEnd: '2026-06-20', statementAmountJpy: 4000,
      paymentDueOn: null,
      lines: [{ statementLineNumber: 1, billedAmountJpy: 5000 }, { statementLineNumber: 2, billedAmountJpy: -1000 }],
    })
    expect(JSON.parse(result.request.records[0].payloadJson)).toMatchObject({ fields: sourceFields })
  })

  it('brings in the payments without a bill when points made the bill smaller than its lines', async () => {
    const sourceFields = {
      利用日: '2026/06/10', '利用店名・商品名': 'STORE', 利用者: '本人', 支払方法: '一括', 利用金額: '5000',
      '手数料/利息': '0', 支払総額: '5000', '7月支払金額': '5000', 当月請求額: '5000', '8月繰越残高': '0', 新規サイン: '*',
    }
    const parsed: ParsedImport<unknown> = { adapterId: 'rakuten-enavi-v1', issues: [], metadata: {}, records: [{
      kind: 'card-statement', issuer: 'RAKUTEN_CARD', statementTotal: 3500, transactions: [
        { kind: 'card-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['STORE', '5000'] }, sourceFields, usageDate: '2026-06-10', merchant: 'STORE', userName: '', paymentMethod: '一括', billingAmount: 5000, feeOrInterest: 0, isRefund: false, rawExtra: {} },
        { kind: 'card-transaction', lineage: { sourceRow: 3, sourceRowEnd: 3, rawFields: ['REFUND', '-1000'] }, usageDate: '2026-06-20', merchant: 'REFUND', userName: '', paymentMethod: '一括', billingAmount: -1000, feeOrInterest: 0, isRefund: true, rawExtra: {} },
      ],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.request.candidates.length).toBeGreaterThan(0)
    expect(result.request.cardStatements).toEqual([])
  })

  it('preserves the PayPay Card source payment date and issuer without inferring either value', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'paypay-card-finalized-statement-v1', issues: [], metadata: {}, records: [{
      kind: 'card-statement', issuer: 'PAYPAY_CARD', paymentDueOn: '2026-07-27', statementTotal: 1000, transactions: [
        { kind: 'card-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['2026/06/01', '架空ストア', '1200', '2026/07/27'] }, usageDate: '2026-06-01', merchant: '架空ストア', userName: '本人', paymentMethod: '一括', billingAmount: 1200, feeOrInterest: 0, isRefund: false, rawExtra: {} },
        { kind: 'card-transaction', lineage: { sourceRow: 3, sourceRowEnd: 3, rawFields: ['2026/06/03', '架空返金', '-200', '2026/07/27'] }, usageDate: '2026-06-03', merchant: '架空返金', userName: '本人', paymentMethod: '一括', billingAmount: -200, feeOrInterest: 0, isRefund: true, rawExtra: {} },
      ],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.issues).toEqual([])
    expect(result.request.cardStatements).toEqual([expect.objectContaining({
      cardAccountId: 'account-1', issuer: 'PAYPAY_CARD', statementAmountJpy: 1000,
      periodStart: '2026-06-01', periodEnd: '2026-06-03', paymentDueOn: '2026-07-27',
    })])
  })

  it('rejects a malformed source payment date instead of replacing it with an inferred due date', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'paypay-card-finalized-statement-v1', issues: [], metadata: {}, records: [{
      kind: 'card-statement', issuer: 'PAYPAY_CARD', paymentDueOn: '2026-07-32', statementTotal: 1200, transactions: [
        { kind: 'card-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['2026/06/01', '架空ストア', '1200'] }, usageDate: '2026-06-01', merchant: '架空ストア', userName: '本人', paymentMethod: '一括', billingAmount: 1200, feeOrInterest: 0, isRefund: false, rawExtra: {} },
      ],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.issues).toContainEqual(expect.objectContaining({ code: 'INVALID_DATE', severity: 'error', message: expect.stringContaining('source payment due date') }))
    expect(result.request.cardStatements).toEqual([])
  })

  it('maps a JCB statement into pending card purchases with exact source-row provenance', async () => {
    const text = [
      'JCBカードご利用代金明細',
      'ご利用先など,ご利用日,お支払い金額(円),支払区分',
      '架空ストア,2026/06/01,1200,ショッピング',
      '架空返金,2026/06/03,-200,ショッピング',
      'お支払い合計,,1000,',
    ].join('\n')
    const parsed = jcbMyJcbAdapter.parse({ text, filename: 'myjcb.csv' }) as ParsedImport<unknown>
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)
    expect(result.issues).toEqual([])
    expect(result.request.records.map((record) => record.rowNumber)).toEqual([3, 4])
    expect(result.request.candidates).toHaveLength(2)
    expect(result.request.candidates[0]).toMatchObject({ direction: 'OUT', amountJpy: 1200, reviewStatus: 'PENDING', merchantRaw: '架空ストア' })
    expect(result.request.candidates[1]).toMatchObject({ direction: 'IN', amountJpy: 200, reviewStatus: 'PENDING', merchantRaw: '架空返金', descriptionRaw: 'REFUND / ショッピング' })
    expect(result.request.cardStatements[0]).toMatchObject({
      cardAccountId: 'account-1', issuer: 'JCB', statementAmountJpy: 1000,
      periodStart: '2026-06-01', periodEnd: '2026-06-03',
      lines: [{ statementLineNumber: 1, billedAmountJpy: 1200 }, { statementLineNumber: 2, billedAmountJpy: -200 }],
    })
  })

  it('maps a Vpass statement using billed amounts, refunds, and the selected card liability', async () => {
    const text = [
      '架空 太郎 様,4980-****-****-1234,三井住友カード(NL)',
      '2026/06/01,架空ストア,1200,一括,,1200,,,,,日用品',
      '2026/06/03,架空ストア 返品,-200,1,1,-200,,,,,返品',
      'お支払い合計,,,,,1000,,,,,',
    ].join('\n')
    const parsed = smbcVpassAdapter.parse({ text, filename: 'vpass.csv' }) as ParsedImport<unknown>
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.issues).toEqual([])
    expect(result.request.records.map((record) => record.rowNumber)).toEqual([2, 3])
    expect(result.request.candidates).toEqual(expect.arrayContaining([
      expect.objectContaining({ accountId: 'account-1', direction: 'OUT', amountJpy: 1200, reviewStatus: 'PENDING', merchantRaw: '架空ストア' }),
      expect.objectContaining({ accountId: 'account-1', direction: 'IN', amountJpy: 200, reviewStatus: 'PENDING', merchantRaw: '架空ストア 返品', descriptionRaw: 'REFUND / 1 / 1' }),
    ]))
    expect(result.request.cardStatements[0]).toMatchObject({
      cardAccountId: 'account-1', issuer: 'SMBC_CARD', statementAmountJpy: 1000,
      periodStart: '2026-06-01', periodEnd: '2026-06-03',
      lines: [{ statementLineNumber: 1, billedAmountJpy: 1200 }, { statementLineNumber: 2, billedAmountJpy: -200 }],
    })
  })

  it('retains the AEON issuer while mapping finalized statement lines to the selected card liability', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'aeon-card-finalized-statement-v1', issues: [], metadata: {}, records: [{
      kind: 'card-statement', issuer: 'AEON_CARD', statementTotal: 1000, transactions: [
        { kind: 'card-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['2026/06/01', '架空ストア', '1200'] }, usageDate: '2026-06-01', merchant: '架空ストア', userName: '', paymentMethod: '一括', billingAmount: 1200, feeOrInterest: 0, isRefund: false, rawExtra: {} },
        { kind: 'card-transaction', lineage: { sourceRow: 3, sourceRowEnd: 3, rawFields: ['2026/06/03', '架空返金', '-200'] }, usageDate: '2026-06-03', merchant: '架空返金', userName: '', paymentMethod: '一括', billingAmount: -200, feeOrInterest: 0, isRefund: true, rawExtra: {} },
      ],
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)

    expect(result.issues).toEqual([])
    expect(result.request.candidates).toEqual(expect.arrayContaining([
      expect.objectContaining({ accountId: 'account-1', direction: 'OUT', amountJpy: 1200, merchantRaw: '架空ストア' }),
      expect.objectContaining({ accountId: 'account-1', direction: 'IN', amountJpy: 200, merchantRaw: '架空返金' }),
    ]))
    expect(result.request.cardStatements[0]).toMatchObject({
      cardAccountId: 'account-1', issuer: 'AEON_CARD', statementAmountJpy: 1000,
      periodStart: '2026-06-01', periodEnd: '2026-06-03',
      lines: [{ statementLineNumber: 1, billedAmountJpy: 1200 }, { statementLineNumber: 2, billedAmountJpy: -200 }],
    })
  })

  it.each([
    ['invalid date', { transactionDate: '2026-02-30', outgoingAmount: 500, incomingAmount: null }, 'INVALID_DATE'],
    ['fractional amount', { transactionDate: '2026-02-20', outgoingAmount: 1.5, incomingAmount: null }, 'INVALID_AMOUNT'],
    ['both directions', { transactionDate: '2026-02-20', outgoingAmount: 500, incomingAmount: 500 }, 'AMBIGUOUS_DIRECTION'],
  ])('rejects %s instead of fabricating a candidate', async (_name, values, issueCode) => {
    const parsed: ParsedImport<unknown> = { adapterId: 'japanese-bank-ledger-v1', issues: [], metadata: {}, records: [{
      kind: 'bank-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['bad'] }, description: '', descriptionDetail: '', balance: null,
      memo: '', fundsAvailabilityCode: '', debitCreditCode: '', suggestedType: 'UNKNOWN', ...values,
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)
    expect(result.request.candidates).toEqual([])
    expect(result.issues).toContainEqual(expect.objectContaining({ code: issueCode, severity: 'error', sourceRow: 2 }))
  })

  it('does not map records when the detected and parsed adapter IDs differ', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'paypay-history-v1', issues: [], metadata: {}, records: [] }
    const value = input(parsed); value.detectedAdapterId = 'japanese-bank-ledger-v1'
    const deps = dependencies(); const result = await mapParsedImportToStartImport(value, deps.ids, deps.hash)
    expect(result.issues[0].code).toBe('ADAPTER_MISMATCH')
    expect(result.request.records).toEqual([])
    expect(result.request.candidates).toEqual([])
  })

  it('caps source payload JSON and reports a structured issue', async () => {
    const parsed: ParsedImport<unknown> = { adapterId: 'japanese-bank-ledger-v1', issues: [], metadata: {}, records: [{
      kind: 'bank-transaction', lineage: { sourceRow: 2, sourceRowEnd: 2, rawFields: ['x'.repeat(1_048_576)] },
      transactionDate: '2026-07-01', description: '', descriptionDetail: '', outgoingAmount: 1, incomingAmount: null, balance: null,
      memo: '', fundsAvailabilityCode: '', debitCreditCode: '', suggestedType: 'UNKNOWN',
    }] }
    const deps = dependencies(); const result = await mapParsedImportToStartImport(input(parsed), deps.ids, deps.hash)
    expect(result.request.records).toEqual([])
    expect(result.request.candidates).toEqual([])
    expect(result.issues[0].code).toBe('PAYLOAD_TOO_LARGE')
  })
})
