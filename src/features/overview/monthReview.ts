import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { normalizeMerchant } from '../classification/localCategorySuggestion'
import { previousMonths } from '../simple/homeMath'
import { isOtherExpenseId } from '../simple/quickAdd'
import { shopName } from '../tidy/tidyMerchants'

/** How far back "normal" looks. */
export const HISTORY_MONTHS = 6
const MAX_ITEMS = 3

export interface CategoryLine { readonly id: string; readonly name: string; readonly amountJpy: number; readonly usualJpy: number | null; readonly unsorted: boolean }
export type Unusual =
  | { readonly kind: 'BIGGER'; readonly id: string; readonly name: string; readonly occurredOn: string; readonly amountJpy: number; readonly usualJpy: number }
  | { readonly kind: 'NEW_SHOP' | 'TWICE'; readonly id: string; readonly name: string; readonly occurredOn: string; readonly amountJpy: number }
export type Advice =
  | { readonly kind: 'CATEGORY'; readonly name: string; readonly topShop: string | null; readonly perMonthJpy: number }
  | { readonly kind: 'FREQUENT'; readonly name: string; readonly count: number; readonly totalJpy: number; readonly perMonthJpy: number }
  | { readonly kind: 'FIXED'; readonly names: readonly string[]; readonly count: number; readonly totalJpy: number; readonly perYearJpy: number }

export interface MonthReview {
  readonly spentJpy: number
  readonly incomeJpy: number
  /** Last day of the month that has data; "normal" is measured up to the same day. */
  readonly throughDay: number
  readonly complete: boolean
  /** Cards and wallets normally used that have nothing this month: probably a statement still to come. Left out of every comparison. */
  readonly missingSources: readonly string[]
  /** Median of the earlier months up to the same day; null with fewer than two of them. */
  readonly usualJpy: number | null
  readonly verdict: 'MORE' | 'LESS' | 'NORMAL' | null
  readonly categories: readonly CategoryLine[]
  readonly unusual: readonly Unusual[]
  readonly advice: readonly Advice[]
  readonly unsortedJpy: number
  readonly incomeKnown: boolean
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

function spending(row: TransactionRowDto): number {
  if (row.transactionType === 'EXPENSE' || row.transactionType === 'CARD_PURCHASE' || row.transactionType === 'FEE') return row.amountJpy
  return row.transactionType === 'REFUND' ? -row.amountJpy : 0
}

const monthOf = (row: TransactionRowDto) => row.occurredOn.slice(0, 7)
const dayOf = (row: TransactionRowDto) => Number(row.occurredOn.slice(8, 10))
const lastDayOf = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
const sum = (rows: readonly TransactionRowDto[]) => rows.reduce((total, row) => total + spending(row), 0)
const UNSORTED = 'unsorted'
/** The card, wallet or bank the money left from (a refund goes back to it). */
const sourceOf = (row: TransactionRowDto) => row.transactionType === 'REFUND' ? { id: row.debitAccountId, name: row.debitAccountName } : { id: row.creditAccountId, name: row.creditAccountName }

function groupBy(rows: readonly TransactionRowDto[], keyOf: (row: TransactionRowDto) => string): Map<string, TransactionRowDto[]> {
  const groups = new Map<string, TransactionRowDto[]>()
  for (const row of rows) { const key = keyOf(row); const group = groups.get(key); if (group) group.push(row); else groups.set(key, [row]) }
  return groups
}

/** Cards and wallets used in at least two of the last three known months and not at all in this one. */
export function missingSources(rows: readonly TransactionRowDto[], month: string): ReadonlyMap<string, string> {
  const spent = rows.filter((row) => row.calculationTarget && spending(row) !== 0)
  const byMonth = groupBy(spent, monthOf)
  const present = new Set((byMonth.get(month) ?? []).map((row) => sourceOf(row).id))
  const recentMonths = previousMonths(month, HISTORY_MONTHS).filter((item) => byMonth.has(item)).slice(0, 3)
  const missing = new Map<string, string>()
  for (const row of recentMonths.flatMap((item) => byMonth.get(item)!)) {
    const source = sourceOf(row)
    if (source.id === null || source.name === null || present.has(source.id) || missing.has(source.id)) continue
    if (recentMonths.filter((item) => byMonth.get(item)!.some((other) => sourceOf(other).id === source.id)).length >= 2) missing.set(source.id, source.name)
  }
  return missing
}

/** Reads one month against the household's own past. `rows` covers the month and the ones before it. */
export function reviewMonth(rows: readonly TransactionRowDto[], month: string, today: string, accounts: readonly AccountDto[]): MonthReview {
  const counted = rows.filter((row) => row.calculationTarget)
  const spent = counted.filter((row) => spending(row) !== 0)
  const current = spent.filter((row) => monthOf(row) === month)
  const months = previousMonths(month, HISTORY_MONTHS)
  const complete = month < today.slice(0, 7)
  // Statements arrive late, so a running month is only known up to its newest payment.
  const throughDay = complete ? lastDayOf(month) : Math.max(0, ...current.map(dayOf))
  const byMonth = groupBy(spent, monthOf)
  const knownMonths = months.filter((item) => (byMonth.get(item)?.length ?? 0) > 0)
  const missing = missingSources(rows, month)
  // Days beyond a shorter month's end simply do not exist there; the whole month counts then.
  const sameDays = new Map(knownMonths.map((item) => [item, byMonth.get(item)!.filter((row) => (complete || dayOf(row) <= throughDay) && !missing.has(sourceOf(row).id ?? ''))]))
  const comparable = knownMonths.length >= 2 && current.length > 0
  const spentJpy = sum(current)
  const usualJpy = comparable ? median(knownMonths.map((item) => sum(sameDays.get(item)!))) : null
  const verdict = usualJpy === null || usualJpy <= 0 ? null : spentJpy > usualJpy * 1.1 ? 'MORE' : spentJpy < usualJpy * 0.9 ? 'LESS' : 'NORMAL'

  const isUnsorted = (row: TransactionRowDto) => row.categoryAccountId === null || isOtherExpenseId(row.categoryAccountId)
  const categoryKey = (row: TransactionRowDto) => isUnsorted(row) ? UNSORTED : row.categoryAccountId!
  const pastByCategory = new Map(knownMonths.map((item) => [item, groupBy(sameDays.get(item)!, categoryKey)]))
  const categories = [...groupBy(current, categoryKey)].map(([id, items]): CategoryLine => ({
    id, name: items[0].categoryName ?? 'その他', amountJpy: sum(items), unsorted: id === UNSORTED,
    usualJpy: comparable ? median(knownMonths.map((item) => sum(pastByCategory.get(item)!.get(id) ?? []))) : null,
  })).filter((line) => line.amountJpy > 0).sort((left, right) => right.amountJpy - left.amountJpy)

  const names = new Map<string, string>()
  const shopOf = (row: TransactionRowDto) => {
    const raw = row.payee?.trim() || row.description?.trim() || ''
    let name = names.get(raw)
    if (name === undefined) { name = shopName(raw, accounts); names.set(raw, name) }
    return name
  }
  const shopKey = (row: TransactionRowDto) => normalizeMerchant(shopOf(row))
  const past = spent.filter((row) => monthOf(row) < month && spending(row) > 0)
  const pastShops = groupBy(past, shopKey)
  const bought = current.filter((row) => spending(row) > 0 && shopKey(row) !== '')

  return {
    spentJpy, incomeJpy: counted.filter((row) => monthOf(row) === month && row.transactionType === 'INCOME').reduce((total, row) => total + row.amountJpy, 0),
    incomeKnown: counted.some((row) => row.transactionType === 'INCOME'),
    missingSources: current.length > 0 ? [...missing.values()] : [], throughDay, complete, usualJpy, verdict, categories,
    unsortedJpy: categories.find((line) => line.unsorted)?.amountJpy ?? 0,
    unusual: findUnusual(bought, pastShops, shopKey, shopOf, knownMonths.length),
    advice: findAdvice(bought, categories, past, months, categoryKey, shopKey, shopOf),
  }
}

type ByRow = (row: TransactionRowDto) => string

function findUnusual(bought: readonly TransactionRowDto[], pastShops: ReadonlyMap<string, readonly TransactionRowDto[]>, shopKey: ByRow, shopOf: ByRow, knownMonths: number): readonly Unusual[] {
  const found = new Map<string, { readonly item: Unusual; readonly weight: number }>()
  const seen = new Set<string>()
  for (const row of bought) {
    const base = { id: row.id, name: shopOf(row), occurredOn: row.occurredOn, amountJpy: row.amountJpy }
    const same = `${shopKey(row)}|${row.occurredOn}|${row.amountJpy}`
    if (row.amountJpy >= 1000 && seen.has(same)) { found.set(row.id, { item: { ...base, kind: 'TWICE' }, weight: row.amountJpy }); continue }
    seen.add(same)
    const before = pastShops.get(shopKey(row)) ?? []
    if (before.length >= 3) {
      const usualJpy = median(before.map((item) => item.amountJpy))
      if (row.amountJpy >= usualJpy * 2 && row.amountJpy - usualJpy >= 3000) found.set(row.id, { item: { ...base, kind: 'BIGGER', usualJpy }, weight: row.amountJpy - usualJpy })
    } else if (before.length === 0 && knownMonths >= 2 && row.amountJpy >= 10_000) found.set(row.id, { item: { ...base, kind: 'NEW_SHOP' }, weight: row.amountJpy })
  }
  return [...found.values()].sort((left, right) => right.weight - left.weight).slice(0, MAX_ITEMS).map(({ item }) => item)
}

function findAdvice(bought: readonly TransactionRowDto[], categories: readonly CategoryLine[], past: readonly TransactionRowDto[], months: readonly string[], categoryKey: ByRow, shopKey: ByRow, shopOf: ByRow): readonly Advice[] {
  const savings: Exclude<Advice, { kind: 'FIXED' }>[] = []
  const over = categories.filter((line) => !line.unsorted && line.usualJpy !== null && line.usualJpy > 0 && line.amountJpy - line.usualJpy >= 3000 && line.amountJpy >= line.usualJpy * 1.2)
    .sort((left, right) => (right.amountJpy - right.usualJpy!) - (left.amountJpy - left.usualJpy!))[0]
  if (over) {
    const top = [...groupBy(bought.filter((row) => categoryKey(row) === over.id), shopKey).values()].sort((left, right) => sum(right) - sum(left))[0]
    savings.push({ kind: 'CATEGORY', name: over.name, topShop: top ? shopOf(top[0]) : null, perMonthJpy: over.amountJpy - over.usualJpy! })
  }
  const frequent = [...groupBy(bought, shopKey).values()].filter((rows) => rows.length >= 8 && sum(rows) / rows.length <= 2000).sort((left, right) => sum(right) - sum(left))[0]
  if (frequent) savings.push({ kind: 'FREQUENT', name: shopOf(frequent[0]), count: frequent.length, totalJpy: sum(frequent), perMonthJpy: Math.round(sum(frequent) / 2) })
  const advice: Advice[] = savings.sort((left, right) => right.perMonthJpy - left.perMonthJpy)

  // One payment a month at a steady price, still running: a subscription or a fixed bill.
  const recent = months.slice(0, 4)
  const fixed = [...groupBy(past.filter((row) => recent.includes(monthOf(row)) && shopKey(row) !== ''), shopKey).values()].flatMap((rows) => {
    const active = new Set(rows.map(monthOf))
    const usual = median(rows.map((row) => row.amountJpy))
    const steady = rows.every((row) => Math.abs(row.amountJpy - usual) <= usual * 0.15)
    return rows.length === active.size && active.size >= 3 && steady && (active.has(recent[0]) || active.has(recent[1])) ? [{ name: shopOf(rows[0]), usual }] : []
  }).sort((left, right) => right.usual - left.usual)
  if (fixed.length > 0) {
    const totalJpy = fixed.reduce((total, item) => total + item.usual, 0)
    advice.push({ kind: 'FIXED', names: fixed.slice(0, 3).map((item) => item.name), count: fixed.length, totalJpy, perYearJpy: totalJpy * 12 })
  }
  return advice.slice(0, MAX_ITEMS)
}
