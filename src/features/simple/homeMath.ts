import type { DashboardExpenseCategoryDto, MonthlyCategoryBudgetDto } from '../../platform/types'

export interface RemainingToSpend {
  readonly basis: 'BUDGET' | 'INCOME_MINUS_EXPENSE'
  readonly budgetMonth: string | null
  readonly totalBudgetJpy: number
  readonly spentJpy: number
  readonly unbudgetedSpentJpy: number
  readonly remainingJpy: number
  readonly overByJpy: number
  readonly usedRatio: number
  readonly perDayJpy: number | null
  readonly mostOver: { readonly name: string; readonly overJpy: number } | null
  /** The category closest to (but not past) its limit, once 80 % of it is used. */
  readonly nearLimit: { readonly name: string; readonly usedPercent: number; readonly leftJpy: number } | null
}

/** Calendar date (YYYY-MM-DD) in Asia/Tokyo. */
export function tokyoDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const value = (type: 'year' | 'month' | 'day') => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

/** Days remaining in the month of `today` (YYYY-MM-DD), counting today. */
export function daysLeftInMonth(today: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today)
  if (!match) return 1
  const year = Number(match[1])
  const monthNumber = Number(match[2])
  const day = Number(match[3])
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return Math.max(1, lastDay - day + 1)
}

/** How far through its month `today` (YYYY-MM-DD) is, counting today as elapsed: 0 < ratio <= 1. */
export function monthElapsedRatio(today: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today)
  if (!match) return 1
  const lastDay = new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate()
  return Math.min(1, Math.max(1 / lastDay, Number(match[3]) / lastDay))
}

/** The `count` months before `month` (YYYY-MM), nearest first; `month` itself is excluded. */
export function previousMonths(month: string, count: number): readonly string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return []
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const months: string[] = []
  for (let step = 1; step <= count; step += 1) {
    const date = new Date(Date.UTC(year, monthIndex - step, 1))
    months.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  return months
}

/** `month` (YYYY-MM) moved by `delta` months; an unparsable month comes back unchanged. */
export function shiftMonth(month: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export interface WeekRanges {
  readonly from: string
  readonly to: string
  readonly previousFrom: string
  readonly previousTo: string
}

const addDays = (date: string, days: number) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + days)).toISOString().slice(0, 10)

/**
 * The weekly digest is shown on Monday and Tuesday (Tokyo): the Monday-to-Sunday week that just ended, and the one
 * before it. Any other day, or a malformed date, has none.
 */
export function digestWeeks(today: string): WeekRanges | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay() // 0 = Sunday
  if (weekday !== 1 && weekday !== 2) return null
  const thisMonday = addDays(today, weekday === 1 ? 0 : -1)
  return { from: addDays(thisMonday, -7), to: addDays(thisMonday, -1), previousFrom: addDays(thisMonday, -14), previousTo: addDays(thisMonday, -8) }
}

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0
}

export function computeRemainingToSpend(input: {
  month: string
  today: string
  budgetMonth: string | null
  budgets: readonly MonthlyCategoryBudgetDto[]
  categoryActuals: readonly DashboardExpenseCategoryDto[]
  expenseJpy: number
  incomeJpy: number
}): RemainingToSpend {
  const spentJpy = finite(input.expenseJpy)
  const incomeJpy = finite(input.incomeJpy)

  if (input.budgets.length === 0) {
    const remainingJpy = incomeJpy - spentJpy
    return {
      basis: 'INCOME_MINUS_EXPENSE',
      budgetMonth: null,
      totalBudgetJpy: 0,
      spentJpy,
      unbudgetedSpentJpy: 0,
      remainingJpy,
      overByJpy: Math.max(0, -remainingJpy),
      usedRatio: 0,
      perDayJpy: null,
      mostOver: null,
      nearLimit: null,
    }
  }

  // categoryActuals is the single source of per-category spending (not budgets[].actualJpy).
  const actualByCategory = new Map<string, number>()
  for (const item of input.categoryActuals) {
    actualByCategory.set(item.accountId, (actualByCategory.get(item.accountId) ?? 0) + finite(item.amountJpy))
  }

  let totalBudgetJpy = 0
  let budgetedActualJpy = 0
  let mostOver: { name: string; overJpy: number } | null = null
  let nearLimit: { name: string; usedPercent: number; leftJpy: number } | null = null
  const seen = new Set<string>()
  for (const row of input.budgets) {
    const budgetJpy = finite(row.budgetJpy)
    totalBudgetJpy += budgetJpy
    if (seen.has(row.categoryAccountId)) continue
    seen.add(row.categoryAccountId)
    const actualJpy = actualByCategory.get(row.categoryAccountId) ?? 0
    budgetedActualJpy += actualJpy
    const overJpy = actualJpy - budgetJpy
    if (overJpy > 0 && (mostOver === null || overJpy > mostOver.overJpy)) {
      mostOver = { name: row.categoryName, overJpy }
    }
    if (budgetJpy > 0 && overJpy <= 0 && actualJpy / budgetJpy >= 0.8 && (nearLimit === null || actualJpy / budgetJpy > nearLimit.usedPercent / 100)) {
      nearLimit = { name: row.categoryName, usedPercent: Math.floor(actualJpy / budgetJpy * 100), leftJpy: budgetJpy - actualJpy }
    }
  }

  const remainingJpy = totalBudgetJpy - spentJpy
  const usedRatio = totalBudgetJpy > 0 ? Math.min(1, Math.max(0, spentJpy / totalBudgetJpy)) : spentJpy > 0 ? 1 : 0
  // A daily allowance only makes sense for the month that is running now (not a past or a future one).
  const isCurrentMonth = input.month === input.today.slice(0, 7)
  const perDayJpy = isCurrentMonth && remainingJpy >= 0 ? Math.floor(remainingJpy / daysLeftInMonth(input.today)) : null

  return {
    basis: 'BUDGET',
    budgetMonth: input.budgetMonth ?? input.month,
    totalBudgetJpy,
    spentJpy,
    unbudgetedSpentJpy: Math.max(0, spentJpy - budgetedActualJpy),
    remainingJpy,
    overByJpy: Math.max(0, -remainingJpy),
    usedRatio,
    perDayJpy,
    mostOver,
    nearLimit,
  }
}

export interface BudgetMonthTotal {
  readonly month: string
  readonly budgetJpy: number
  readonly actualJpy: number
  /** false when the month had no budget rows */
  readonly budgeted: boolean
}

export interface BudgetStreak {
  /** Consecutive finished months, newest first, whose spending stayed within the budget. */
  readonly streak: number
  /** The months examined, oldest first: true within budget, false over, null not budgeted. */
  readonly months: readonly { readonly month: string; readonly within: boolean | null }[]
}

/** Streak of finished months kept within budget. `totals` is newest first. */
export function budgetStreak(totals: readonly BudgetMonthTotal[]): BudgetStreak {
  const marks = totals.map((total) => ({ month: total.month, within: total.budgeted ? finite(total.actualJpy) <= finite(total.budgetJpy) : null }))
  let streak = 0
  for (const mark of marks) { if (mark.within !== true) break; streak += 1 }
  return { streak, months: [...marks].reverse() }
}

/** Highest reached quarter of a goal (0, 0.25, 0.5, 0.75 or 1). */
export function goalMilestone(savedJpy: number, targetJpy: number): number {
  if (!(targetJpy > 0)) return 1
  return Math.min(4, Math.floor(Math.max(0, savedJpy) / targetJpy * 4)) / 4
}
