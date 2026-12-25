import type { ExtractedDocumentDto } from '../../platform/types'

export interface LoanPayment { readonly on: string; readonly borrowed: boolean; readonly amountJpy: number; readonly interestJpy: number }
export interface LoanHistory {
  /** Oldest first: every time money moved. */
  readonly moves: readonly (LoanPayment & { readonly balanceJpy: number })[]
  /** The first repayment has nothing before it to compare with, so its interest is not known. */
  readonly from: string
}

/** Matched without any spaces: PDF readers put some inside numbers too, as in 2026/1 1/02. */
const ROW = /(貸付|入金|預り金返却|利率変更)(\d{4})\/(\d{2})\/(\d{2})([-−]?[\d,]+)円([\d,]+)円/g

/**
 * Rakuten Bank's 取引履歴照会 page, saved as a PDF. Interest is not listed: it is what a repayment did not take off the
 * balance. Null when it is another document or when the balances do not follow from each other.
 */
export function parseLoanHistory(document: Pick<ExtractedDocumentDto, 'text' | 'regions'>): LoanHistory | null {
  for (const source of [document.text, (document.regions ?? []).map((region) => region.text).join('\n')]) {
    // Compatibility characters and drawn icons sit between the cells.
    const flat = source.normalize('NFKC').replace(/[\s\uE000-\uF8FF\uFFFC\uFFFD]/g, '')
    if (!/取引履歴照会/.test(flat) || !/楽天銀行|RakutenBank/i.test(flat) || !/借入利率/.test(flat)) continue
    const rows = [...flat.matchAll(ROW)].map((match) => ({
      kind: match[1], on: `${match[2]}-${match[3]}-${match[4]}`,
      amount: Number(match[5].replace(/[^\d]/g, '')), balance: Number(match[6].replace(/,/g, '')),
    }))
    const history = follow(rows.reverse())
    if (history) return history
  }
  return null
}

function follow(rows: readonly { readonly kind: string; readonly on: string; readonly amount: number; readonly balance: number }[]): LoanHistory | null {
  if (rows.length === 0) return null
  const moves: { on: string; borrowed: boolean; amountJpy: number; interestJpy: number; balanceJpy: number }[] = []
  let before: number | null = null
  let last = rows[0].on
  for (const { kind, on, amount, balance } of rows) {
    if (on < last) return null
    last = on
    if (kind === '貸付') {
      if (before !== null && balance !== before + amount) return null
      moves.push({ on, borrowed: true, amountJpy: amount, interestJpy: 0, balanceJpy: balance })
    } else if (kind === '入金') {
      const interestJpy = before === null ? 0 : amount - (before - balance)
      if (interestJpy < 0 || (before !== null && balance > before)) return null
      moves.push({ on, borrowed: false, amountJpy: amount, interestJpy, balanceJpy: balance })
    } else {
      if (before !== null && balance !== before) return null
      if (kind === '預り金返却') {
        // Paid too much and sent back: that part of the repayment was no interest.
        const paid = moves.filter((move) => !move.borrowed && move.interestJpy >= amount).at(-1)
        if (paid) paid.interestJpy -= amount
        moves.push({ on, borrowed: true, amountJpy: amount, interestJpy: 0, balanceJpy: balance })
      }
    }
    before = balance
  }
  return moves.length > 0 ? { moves, from: rows[0].on } : null
}
