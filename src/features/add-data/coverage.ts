import type { AccountCoverageDto, AccountDto } from '../../platform/types'
import { shiftMonth } from '../simple/homeMath'
import { statementDay } from '../overview/statements'

export const COVERAGE_MONTHS = 12

/**
 * FULL: a file of this account covers the month to its end. PARTIAL: only some of it. MISSING: it could be downloaded by
 * now. LATER: the statement is not out yet. NONE: before the account was in use.
 */
export type CoverageStatus = 'FULL' | 'PARTIAL' | 'MISSING' | 'LATER' | 'NONE'
export interface CoverageCell { readonly month: string; readonly status: CoverageStatus; readonly lastOn: string | null }
export interface CoverageRow { readonly account: AccountDto; readonly cells: readonly CoverageCell[] }

const lastDayOf = (month: string) => `${month}-${new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()}`

type File = AccountCoverageDto['files'][number]

/** A card statement may bring a purchase or two the shop sent late. Those do not make it that earlier month's statement. */
function firstRealMonth(file: File, account: AccountDto): string {
  if (account.accountSubtype !== 'CREDIT_CARD') return file.months[0].month
  const most = Math.max(...file.months.map((item) => item.rows))
  return file.months.find((item) => item.rows * 5 >= most)!.month
}

function cell(item: AccountCoverageDto, account: AccountDto, month: string, start: string, today: string): CoverageCell {
  const lastOn = item.files.flatMap((file) => file.months).filter((part) => part.month === month).reduce<string | null>((latest, part) => latest === null || part.lastOn > latest ? part.lastOn : latest, null)
  if (month < start) return { month, status: 'NONE', lastOn }
  const full = item.files.some((file) => {
    const last = file.months[file.months.length - 1].month
    // A month without payments inside the file's range is known to be empty. The last one is only known in full when it was already over.
    return firstRealMonth(file, account) <= month && (month < last || (month === last && file.importedOn > lastDayOf(month)))
  })
  if (full) return { month, status: 'FULL', lastOn }
  if (lastOn !== null) return { month, status: 'PARTIAL', lastOn }
  const current = today.slice(0, 7)
  const due = month < shiftMonth(current, -1) || (month < current && Number(today.slice(8, 10)) >= statementDay(account))
  return { month, status: due ? 'MISSING' : 'LATER', lastOn }
}

/** One line per bank, card and wallet in use, one cell per month, oldest first. */
export function coverageRows(items: readonly AccountCoverageDto[], accounts: readonly AccountDto[], today: string): readonly CoverageRow[] {
  const current = today.slice(0, 7)
  const months = Array.from({ length: COVERAGE_MONTHS }, (_, index) => shiftMonth(current, index - COVERAGE_MONTHS + 1))
  return accounts.flatMap((account) => {
    const item = items.find((entry) => entry.accountId === account.id)
    if (!item) return []
    const starts = [...item.files.map((file) => firstRealMonth(file, account)), ...(item.firstPostedOn === null ? [] : [item.firstPostedOn.slice(0, 7)])].sort()
    if (starts.length === 0) return []
    return [{ account, cells: months.map((month) => cell(item, account, month, starts[0], today)) }]
  })
}

export const missingCount = (rows: readonly CoverageRow[]) => rows.reduce((sum, row) => sum + row.cells.filter((item) => item.status === 'MISSING').length, 0)
