import type { DashboardExpenseCategoryDto, MonthlyCategoryBudgetDto, PlatformClient, SavingsGoalDto } from '../../platform/types'
import { computeRemainingToSpend, previousMonths, tokyoDate, type RemainingToSpend } from './homeMath'
import { isOtherExpenseId } from './quickAdd'

export type HomeClient = Pick<PlatformClient, 'listBudgets' | 'queryDashboard' | 'listSavingsGoals' | 'updateSavingsGoal'>

export interface SimpleHomeData {
  readonly remaining: RemainingToSpend
  readonly goal: SavingsGoalDto | null
  readonly breakdown: SpendingBreakdown
}

/** Where the month's money went, largest first. */
export interface SpendingBreakdown {
  readonly totalJpy: number
  readonly categories: readonly { readonly id: string; readonly name: string; readonly amountJpy: number; readonly ratio: number }[]
  /** The part still sitting in the catch-all category (0–1). */
  readonly uncategorisedRatio: number
}

export function spendingBreakdown(rows: readonly DashboardExpenseCategoryDto[]): SpendingBreakdown {
  const positive = rows.filter((row) => Number.isFinite(row.amountJpy) && row.amountJpy > 0).sort((left, right) => right.amountJpy - left.amountJpy)
  const totalJpy = positive.reduce((sum, row) => sum + row.amountJpy, 0)
  const ratio = (amountJpy: number) => totalJpy === 0 ? 0 : amountJpy / totalJpy
  return {
    totalJpy,
    categories: positive.map((row) => ({ id: row.accountId, name: row.name, amountJpy: row.amountJpy, ratio: ratio(row.amountJpy) })),
    uncategorisedRatio: ratio(positive.filter((row) => isOtherExpenseId(row.accountId)).reduce((sum, row) => sum + row.amountJpy, 0)),
  }
}

/** How many earlier months are searched for budgets when the month has none. */
const BUDGET_LOOKBACK_MONTHS = 12

/**
 * Budgets for `month`, or else for the nearest earlier month (up to twelve back) that has any.
 * Months are read one at a time so the search stops at the first hit. Nothing is written.
 * The Simple Home and the PWA Budget tab share this rule, so both show the same month.
 */
export async function findBudgetMonth<T>(month: string, listBudgets: (month: string) => Promise<readonly T[]>): Promise<{ month: string | null; budgets: readonly T[] }> {
  for (const candidate of [month, ...previousMonths(month, BUDGET_LOOKBACK_MONTHS)]) {
    const budgets = await listBudgets(candidate)
    if (budgets.length > 0) return { month: candidate, budgets }
  }
  return { month: null, budgets: [] }
}

/** The active goal with the nearest target date. */
function nearestActiveGoal(goals: readonly SavingsGoalDto[]): SavingsGoalDto | null {
  return goals
    .filter((goal) => goal.status === 'ACTIVE')
    .reduce<SavingsGoalDto | null>((nearest, goal) => nearest === null || goal.targetDate < nearest.targetDate ? goal : nearest, null)
}

/** Figures for the Simple Home: always the whole household, accrual basis. Rejects if any read fails. */
export async function loadSimpleHome(client: HomeClient, householdId: string, month: string, now: Date = new Date()): Promise<SimpleHomeData> {
  const [dashboard, found, goals] = await Promise.all([
    client.queryDashboard({ householdId, accountGroupId: null, attributionScope: { kind: 'ALL' }, month, accountingBasis: 'ACCRUAL' }),
    findBudgetMonth<MonthlyCategoryBudgetDto>(month, (candidate) => client.listBudgets(householdId, candidate)),
    client.listSavingsGoals(householdId),
  ])
  const remaining = computeRemainingToSpend({
    month,
    today: tokyoDate(now),
    budgetMonth: found.month,
    budgets: found.budgets,
    categoryActuals: dashboard.expenseCategories,
    expenseJpy: dashboard.expenseJpy,
    incomeJpy: dashboard.incomeJpy,
  })
  return { remaining, goal: nearestActiveGoal(goals), breakdown: spendingBreakdown(dashboard.expenseCategories) }
}

/** Spending of one row: expenses and card purchases count, refunds take away; everything else is not spending. */
export function spendingOf(row: { readonly transactionType: string; readonly amountJpy: number }): number {
  if (row.transactionType === 'EXPENSE' || row.transactionType === 'CARD_PURCHASE') return row.amountJpy
  if (row.transactionType === 'REFUND') return -row.amountJpy
  return 0
}

/** Total spending of the rows dated within `from`..`to` (inclusive, YYYY-MM-DD), never below zero. */
export function spendingBetween(rows: readonly { readonly occurredOn: string; readonly transactionType: string; readonly amountJpy: number }[], from: string, to: string): number {
  return Math.max(0, rows.reduce((sum, row) => row.occurredOn >= from && row.occurredOn <= to ? sum + spendingOf(row) : sum, 0))
}
