import type { AccountDto, TransactionPageDto, TransactionPageRequestDto, TransactionRowDto } from '../../platform/types'
import { normalizeMerchant, suggestLocalCategory, type LocalCategorySuggestion } from '../classification/localCategorySuggestion'
import { isOtherExpenseId } from '../simple/quickAdd'

/** One shop whose payments still sit in the catch-all category. */
export interface TidyMerchant {
  readonly key: string
  /** The most common spelling, shown to the person. */
  readonly name: string
  readonly transactionIds: readonly string[]
  readonly totalJpy: number
  readonly suggestion: LocalCategorySuggestion | null
}

const SPENDING_TYPES = ['EXPENSE', 'CARD_PURCHASE', 'REFUND']
/** The ledger returns at most this many rows per page. */
const PAGE_SIZE = 100
const MAX_PAGES = 200

/** First and last day of a `YYYY-MM` month. */
export function monthRange(month: string): { readonly fromDate: string; readonly toDate: string } {
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  return { fromDate: `${month}-01`, toDate: `${month}-${String(last).padStart(2, '0')}` }
}

/** Every posted row of the household (optionally within some dates), read page by page. */
export async function loadAllRows(query: (request: TransactionPageRequestDto) => Promise<TransactionPageDto>, householdId: string, range: { readonly fromDate?: string; readonly toDate?: string } = {}, accountingBasis: TransactionPageRequestDto['accountingBasis'] = 'ACCRUAL'): Promise<readonly TransactionRowDto[]> {
  const rows: TransactionRowDto[] = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await query({ householdId, attributionScope: { kind: 'ALL' }, accountingBasis, ...range, page, pageSize: PAGE_SIZE })
    rows.push(...result.items)
    if (page >= result.totalPages) break
  }
  return rows
}

/**
 * PayPay writes "Chain - Branch", but also "Mall - Shop". Only a chain may be merged across its branches:
 * one the app knows by itself, or one whose branch repeats its name.
 */
export function shopName(name: string, accounts: readonly AccountDto[]): string {
  const [brand, ...rest] = name.split(/\s+-\s+/)
  const branch = rest.join(' - ')
  if (!brand || !branch) return name
  const repeats = normalizeMerchant(branch).includes(normalizeMerchant(brand))
  const known = suggestLocalCategory({ merchant: brand, description: null, transactionType: 'EXPENSE' }, [], accounts) !== null
  return repeats || known ? brand : name
}

/** Groups the payments left in the catch-all category by shop, most frequent first, each with a suggested category. */
export function groupUncategorised(rows: readonly TransactionRowDto[], accounts: readonly AccountDto[]): readonly TidyMerchant[] {
  const otherIds = new Set(accounts.filter((account) => account.accountKind === 'EXPENSE' && isOtherExpenseId(account.id)).map((account) => account.id))
  const spending = rows.filter((row) => SPENDING_TYPES.includes(row.transactionType) && row.categoryAccountId !== null)
  const history = spending.filter((row) => !otherIds.has(row.categoryAccountId!))
  const targets = accounts.filter((account) => !otherIds.has(account.id))
  const shortNames = new Map<string, string>()
  const nameOf = (raw: string) => { const known = shortNames.get(raw); if (known !== undefined) return known; const short = shopName(raw, targets); shortNames.set(raw, short); return short }
  const groups = new Map<string, { names: Map<string, number>; rows: TransactionRowDto[] }>()
  for (const row of spending) {
    if (!otherIds.has(row.categoryAccountId!)) continue
    const name = nameOf(row.payee?.trim() || row.description?.trim() || '')
    const key = normalizeMerchant(name)
    if (!key) continue
    const group = groups.get(key) ?? { names: new Map<string, number>(), rows: [] }
    group.names.set(name, (group.names.get(name) ?? 0) + 1)
    group.rows.push(row)
    groups.set(key, group)
  }
  return [...groups.entries()].map(([key, group]) => {
    const name = [...group.names.entries()].sort((left, right) => right[1] - left[1])[0][0]
    return {
      key, name,
      transactionIds: group.rows.map((row) => row.id),
      totalJpy: group.rows.reduce((sum, row) => sum + (row.transactionType === 'REFUND' ? -row.amountJpy : row.amountJpy), 0),
      suggestion: suggestLocalCategory({ merchant: name, description: null, transactionType: 'EXPENSE' }, history, targets),
    }
  }).sort((left, right) => right.transactionIds.length - left.transactionIds.length || right.totalJpy - left.totalJpy)
}

export interface TidyGroup {
  readonly categoryAccountId: string
  readonly categoryName: string
  readonly merchants: readonly TidyMerchant[]
  readonly count: number
  readonly totalJpy: number
}

/** The suggested shops by category, most payments first, and the ones without a suggestion. */
export function groupByCategory(merchants: readonly TidyMerchant[]): { readonly groups: readonly TidyGroup[]; readonly unknown: readonly TidyMerchant[] } {
  const byCategory = new Map<string, TidyMerchant[]>()
  for (const merchant of merchants) if (merchant.suggestion) byCategory.set(merchant.suggestion.categoryAccountId, [...byCategory.get(merchant.suggestion.categoryAccountId) ?? [], merchant])
  const groups = [...byCategory].map(([categoryAccountId, items]) => ({
    categoryAccountId, categoryName: items[0].suggestion!.categoryName, merchants: items,
    count: items.reduce((sum, item) => sum + item.transactionIds.length, 0), totalJpy: items.reduce((sum, item) => sum + item.totalJpy, 0),
  })).sort((left, right) => right.count - left.count)
  return { groups, unknown: merchants.filter((merchant) => !merchant.suggestion) }
}
