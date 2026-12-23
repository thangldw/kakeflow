import { tokenizeCsv } from '../csv'
import { clampScore, normalizeJapaneseText, parseJapaneseAmount, parseJapaneseDate } from '../normalize'
import type { CardStatementCandidate, CardTransactionCandidate, ImportAdapter, ParseIssue } from '../types'

export const amazonMastercardAdapter: ImportAdapter<CardStatementCandidate> = {
  id: 'amazon-mastercard-statement-v1',
  detect(input) {
    const csv = tokenizeCsv(input.text)
    const product = /Amazon\s*マスター|Amazon\s*Mastercard/i.test((csv.rows[0]?.fields[2] ?? '').normalize('NFKC'))
    const sample = input.text.slice(0, 2_000).normalize('NFKC')
    const headerless = !sample.includes('利用日,利用店名')
    return { adapterId: this.id, score: clampScore((product ? 0.85 : 0) + (product && headerless ? 0.15 : 0)), reasons: [product ? 'Amazon Mastercard product metadata found' : 'Product metadata not found', headerless ? 'Headerless layout detected' : 'Header-like row detected'] }
  },
  parse(input) {
    const csv = tokenizeCsv(input.text); const issues: ParseIssue[] = [...csv.issues]
    const metadata = csv.rows[0]
    if (!metadata || !(metadata.fields[2] ?? '').normalize('NFKC').match(/Amazon\s*マスター|Amazon\s*Mastercard/i)) return { adapterId: this.id, records: [], issues: [{ code: 'AMAZON_METADATA_MISSING', message: 'Amazon Mastercard product metadata was not found in column 3 of the first row.', severity: 'error' }], metadata: {} }
    const transactions: CardTransactionCandidate[] = []; let statementTotal: number | null = null; let labelledTotal = false
    for (const row of csv.rows.slice(1)) {
      const date = parseJapaneseDate(row.fields[0]); const amounts = row.fields.map(parseJapaneseAmount)
      if (!date) {
        const likelyTotal = amounts.slice().reverse().find((amount) => amount != null) ?? null
        const labelled = /合計|請求/.test(row.fields.join(' '))
        if (labelled || row === csv.rows[csv.rows.length - 1]) { statementTotal = likelyTotal; labelledTotal = labelled && likelyTotal != null }
        else issues.push({ code: 'AMAZON_ROW_SKIPPED', message: 'Non-detail row skipped.', severity: 'warning', row: row.sourceRow })
        continue
      }
      // The real export is 利用日,利用店名,利用金額,支払回数,今回回数,今回請求額,備考. For a payment in instalments 利用金額 is the whole
      // price and only 今回請求額 is billed this month, so it must win; layouts without the numeric 利用金額 keep the first amount.
      const billingAmount = amounts[2] != null && amounts[5] != null ? amounts[5] : amounts.slice(2).find((amount) => amount != null) ?? null
      // Keeps "1/2" and "2/2" of one purchase apart: same date, shop and often amount, but both are really billed.
      const [instalments, instalment] = amounts[2] != null && amounts[5] != null ? [amounts[3], amounts[4]] : [null, null]
      const paymentMethod = instalments != null && instalment != null && instalments > 1 ? `分割 ${instalment}/${instalments}` : row.fields[3] ?? ''
      const note = normalizeJapaneseText(row.fields.join(' '))
      transactions.push({ kind: 'card-transaction', lineage: row, usageDate: date, merchant: normalizeJapaneseText(row.fields[1] ?? ''), userName: '', paymentMethod, billingAmount, feeOrInterest: null, isRefund: (billingAmount ?? 0) < 0 || /返品|返金/.test(note), rawExtra: Object.fromEntries(row.fields.slice(2).map((value, index) => [`raw_col_${index + 3}`, value])) })
    }
    const sum = transactions.reduce((total, tx) => total + (tx.billingAmount ?? 0), 0)
    if (statementTotal != null && sum !== statementTotal) issues.push({ code: 'AMAZON_TOTAL_MISMATCH', message: `Detail sum (${sum}) does not match statement total (${statementTotal}).`, severity: labelledTotal ? 'error' : 'warning' })
    return { adapterId: this.id, records: [{ kind: 'card-statement', issuer: 'AMAZON_MASTERCARD', holderName: metadata.fields[0], maskedCardNumber: metadata.fields[1], productName: metadata.fields[2], statementTotal, transactions }], issues, metadata: { detailCount: transactions.length, statementTotalSource: statementTotal == null ? 'MISSING' : labelledTotal ? 'LABELLED_TOTAL' : 'LAST_ROW_HEURISTIC' } }
  },
}
