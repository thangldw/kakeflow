import { normalizeHeader, rowObject, tokenizeCsv, type CsvRow } from '../csv'
import { normalizeJapaneseText, parseJapaneseAmount, parseJapaneseDate } from '../normalize'
import type { BankTransactionCandidate, ImportAdapter, ParseIssue } from '../types'

/**
 * Personal bank statements that share one shape under different names: a date, money in and out (two columns or
 * one signed column), what it was for and the balance afterwards. The balance proves the columns were read right.
 */
const ALIASES = {
  date: ['取引日', '年月日', '日付', 'お取引日', '取引年月日'],
  signed: ['入出金', '入出金額', '入出金金額'],
  out: ['お引出し', 'お引き出し', 'お引出し額', '出金', '出金額', '出金金額', '支払金額', 'お支払金額', 'お支払い金額', '払出金額', '支払額'],
  in: ['お預入れ', 'お預け入れ', 'お預入れ額', '入金', '入金額', '入金金額', '預入金額', '預り金額', 'お預り金額', 'お預かり金額', '受入金額', '受取額'],
  text: ['入出金先内容', 'お取り扱い内容', 'お取扱内容', '摘要', '内容', '取引内容', 'お取引内容'],
  detail: ['摘要内容', '詳細', '参考情報'],
  balance: ['取引後残高', '残高', '差引残高', '差し引き残高', '現在残高'],
  memo: ['メモ'],
} as const
type Field = keyof typeof ALIASES

const MAX_PREAMBLE_ROWS = 20
const DATE_PARTS = ['操作日(年)', '操作日(月)', '操作日(日)'] as const

/** Names only their own bank uses; anything else stays a bank the user has to name once. */
const INSTITUTIONS: readonly (readonly [header: string, institution: string])[] = [
  ['入出金先内容', 'RAKUTEN_BANK'], ['お取り扱い内容', 'SMBC_BANK'], ['操作日(年)', 'PAYPAY_BANK'],
]

interface Layout { readonly index: number; readonly headers: readonly string[]; readonly fields: Partial<Record<Field, string>>; readonly institution: string | null }

const withoutUnit = (header: string) => header.replace(/[([［](?:円|¥)[)\]］]$/, '').trim()

function findLayout(rows: readonly CsvRow[]): Layout | null {
  for (let index = 0; index < Math.min(rows.length, MAX_PREAMBLE_ROWS); index += 1) {
    const headers = rows[index].fields.map(normalizeHeader)
    const fields: Partial<Record<Field, string>> = {}
    for (const field of Object.keys(ALIASES) as Field[]) {
      const found = headers.find((header) => (ALIASES[field] as readonly string[]).includes(withoutUnit(header)))
      if (found) fields[field] = found
    }
    const dated = fields.date !== undefined || DATE_PARTS.every((part) => headers.includes(part))
    const money = fields.signed !== undefined || (fields.in !== undefined && fields.out !== undefined)
    if (dated && money && fields.text && fields.balance) {
      return { index, headers, fields, institution: INSTITUTIONS.find(([header]) => headers.includes(header))?.[1] ?? null }
    }
  }
  return null
}

function readDate(values: Readonly<Record<string, string>>, layout: Layout): string | null {
  if (!layout.fields.date) return parseJapaneseDate(DATE_PARTS.map((part) => values[part] ?? '').join('-'))
  const raw = (values[layout.fields.date] ?? '').normalize('NFKC').trim()
  const compact = raw.match(/^(\d{4})(\d{2})(\d{2})$/)
  return parseJapaneseDate(compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : raw)
}

/** Share of neighbouring rows whose balances follow from the amounts, in whichever order the bank lists them. */
function balanceAgreement(records: readonly BankTransactionCandidate[]): number {
  const delta = (record: BankTransactionCandidate) => (record.incomingAmount ?? 0) - (record.outgoingAmount ?? 0)
  const pairs = records.slice(1).map((record, index) => [records[index], record] as const)
  if (pairs.length === 0) return 1
  const agreed = (older: 0 | 1) => pairs.filter((pair) => pair[1 - older].balance === (pair[older].balance ?? Number.NaN) + delta(pair[1 - older])).length
  return Math.max(agreed(0), agreed(1)) / pairs.length
}

export const commonBankStatementAdapter: ImportAdapter<BankTransactionCandidate> = {
  id: 'common-bank-statement-v1',
  detect(input) {
    const layout = findLayout(tokenizeCsv(input.text).rows)
    // Just under an exact match: a reader made for one bank keeps its own files.
    return { adapterId: this.id, score: layout ? 0.95 : 0, reasons: [layout ? 'Date, money in and out, description and balance columns found' : 'No bank statement columns found'] }
  },
  parse(input) {
    const csv = tokenizeCsv(input.text)
    const issues: ParseIssue[] = [...csv.issues]
    const layout = findLayout(csv.rows)
    if (!layout) return { adapterId: this.id, records: [], issues: [...issues, { code: 'COMMON_BANK_HEADER_MISSING', message: 'Bank statement columns were not found.', severity: 'error' }], metadata: {} }
    const records: BankTransactionCandidate[] = []
    for (const row of csv.rows.slice(layout.index + 1)) {
      const values = rowObject(layout.headers, row)
      const value = (field: Field) => layout.fields[field] ? values[layout.fields[field]] ?? '' : ''
      const date = readDate(values, layout)
      const signed = layout.fields.signed ? parseJapaneseAmount(value('signed')) : null
      const outgoing = layout.fields.signed ? (signed !== null && signed < 0 ? -signed : 0) : parseJapaneseAmount(value('out')) ?? 0
      const incoming = layout.fields.signed ? (signed !== null && signed > 0 ? signed : 0) : parseJapaneseAmount(value('in')) ?? 0
      if (!date) {
        // Banks close the table with totals and notes; a row that carries money without a date is a real problem.
        if (outgoing || incoming) issues.push({ code: 'COMMON_BANK_DATE_INVALID', message: 'A row with an amount has no valid date.', severity: 'warning', row: row.sourceRow })
        continue
      }
      if ((outgoing > 0) === (incoming > 0) || outgoing < 0 || incoming < 0 || !Number.isSafeInteger(outgoing + incoming)) {
        issues.push({ code: 'COMMON_BANK_AMOUNT_INVALID', message: 'A row needs exactly one positive whole-yen amount.', severity: 'warning', row: row.sourceRow })
        continue
      }
      records.push({
        kind: 'bank-transaction', lineage: row, ...(input.accountHint ? { accountHint: input.accountHint } : {}),
        transactionDate: date, description: normalizeJapaneseText(value('text')), descriptionDetail: normalizeJapaneseText(value('detail')),
        outgoingAmount: outgoing || null, incomingAmount: incoming || null, balance: parseJapaneseAmount(value('balance')),
        memo: value('memo'), fundsAvailabilityCode: '', debitCreditCode: outgoing ? 'OUT' : 'IN', suggestedType: 'UNKNOWN',
      })
    }
    if (records.length === 0) issues.push({ code: 'COMMON_BANK_ROWS_MISSING', message: 'No payment could be read.', severity: 'error' })
    if (balanceAgreement(records) < 0.5) issues.push({ code: 'COMMON_BANK_BALANCE_MISMATCH', message: 'The balances do not follow from the amounts, so the columns cannot be trusted.', severity: 'error' })
    return { adapterId: this.id, records, issues, metadata: { delimiter: csv.delimiter, headerRow: csv.rows[layout.index].sourceRow, institution: layout.institution } }
  },
}
