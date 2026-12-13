import type { CardStatementCandidate, ParsedImport, ParseIssue } from '../../ingestion'

/**
 * Totals some adapters compute from the detail lines themselves. They prove nothing about
 * completeness, so the statement is treated as having no printed total to reconcile against.
 */
const DERIVED_TOTAL_SOURCES = new Set(['DETAIL_SUM', 'CURRENT_PAYMENT_SUM', 'MISSING'])

/** Adapter-specific mismatch issues superseded by the single STATEMENT_TOTAL_MISMATCH issue. */
const ADAPTER_TOTAL_MISMATCH_CODES = new Set([
  'AMAZON_TOTAL_MISMATCH', 'JCB_TOTAL_MISMATCH', 'VPASS_TOTAL_MISMATCH', 'AEON_TOTAL_MISMATCH', 'RAKUTEN_PDF_TOTAL_MISMATCH',
])

export type StatementTotalStatus = 'MATCHED' | 'MISMATCH' | 'NO_PRINTED_TOTAL'

export interface StatementTotalCheck {
  status: StatementTotalStatus
  issuer: CardStatementCandidate['issuer']
  /** Total printed on the source statement, or null when the format does not carry one. */
  printedTotal: number | null
  /** Sum of the non-zero billed amounts that will become statement lines. */
  detailTotal: number
  detailCount: number
  /** printedTotal - detailTotal; null without a printed total. */
  difference: number | null
}

function isCardStatement(value: unknown): value is CardStatementCandidate {
  return typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'card-statement'
}

export function checkStatementTotal(record: CardStatementCandidate, metadata: Readonly<Record<string, unknown>>): StatementTotalCheck {
  const lines = record.transactions.filter((transaction) => transaction.billingAmount != null && transaction.billingAmount !== 0)
  const detailTotal = lines.reduce((sum, transaction) => sum + (transaction.billingAmount ?? 0), 0)
  const source = typeof metadata.statementTotalSource === 'string' ? metadata.statementTotalSource : null
  const printedTotal = record.statementTotal != null && Number.isSafeInteger(record.statementTotal) && !(source && DERIVED_TOTAL_SOURCES.has(source))
    ? record.statementTotal : null
  const base = { issuer: record.issuer, printedTotal, detailTotal, detailCount: lines.length }
  if (printedTotal == null) return { ...base, status: 'NO_PRINTED_TOTAL', difference: null }
  const difference = printedTotal - detailTotal
  return { ...base, status: difference === 0 ? 'MATCHED' : 'MISMATCH', difference }
}

export function checkStatementTotals(parsed: Pick<ParsedImport<unknown>, 'records' | 'metadata'>): StatementTotalCheck[] {
  return parsed.records.filter(isCardStatement).map((record) => checkStatementTotal(record, parsed.metadata))
}

const amount = (value: number) => value.toLocaleString('ja-JP')

// Template pieces are whole phrases so the interpolating i18n catalog can translate them.
export function statementTotalMismatchMessage(check: StatementTotalCheck): string {
  const difference = check.difference ?? 0
  const direction = difference > 0
    ? '明細が請求額より少ないため、抜けている行がある可能性があります。'
    : '明細が請求額より多いため、余分な行が含まれている可能性があります。'
  return `請求額と明細合計が一致しません（請求額 ${amount(check.printedTotal ?? 0)}円、明細合計 ${amount(check.detailTotal)}円・${check.detailCount}件、差額 ${amount(Math.abs(difference))}円）。${direction}一致するまで台帳へ転記しません。原本と行を見比べ、カード会社から取り直したファイルで再取込してください。`
}

export function statementTotalSummary(check: StatementTotalCheck): string {
  if (check.status === 'MATCHED') return `請求額 ${amount(check.printedTotal ?? 0)}円と明細合計 ${check.detailCount}件が一致しました。`
  if (check.status === 'NO_PRINTED_TOTAL') return `この形式には請求額の記載がないため、明細合計 ${amount(check.detailTotal)}円（${check.detailCount}件）を照合できません。カード会社の請求額と一致するか確認してください。`
  return statementTotalMismatchMessage(check)
}

/**
 * Preview issues with one blocking, amount-bearing mismatch issue in front. Adapter-specific
 * duplicates are dropped from the preview list only; the parsed import keeps them for lineage.
 */
export function withStatementTotalIssues(parsed: ParsedImport<unknown>): ParseIssue[] {
  const mismatches = checkStatementTotals(parsed).filter((check) => check.status === 'MISMATCH')
  if (mismatches.length === 0) return [...parsed.issues]
  return [
    ...mismatches.map((check): ParseIssue => ({ code: 'STATEMENT_TOTAL_MISMATCH', message: statementTotalMismatchMessage(check), severity: 'error' })),
    ...parsed.issues.filter((issue) => !ADAPTER_TOTAL_MISMATCH_CODES.has(issue.code)),
  ]
}
