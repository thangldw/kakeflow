import type { DashboardExpenseCategoryDto } from '../../platform/types'

export interface BudgetSuggestion {
  readonly categoryAccountId: string
  readonly name: string
  readonly suggestedJpy: number
}

/** Rounds up to the next ¥1,000 so a suggestion is never below what was usually spent. */
function roundUpThousand(value: number): number {
  return Math.ceil(value / 1000) * 1000
}

/**
 * Suggests a monthly limit per category from the months before: the average over the months given
 * (a month with no spending in a category counts as zero), rounded up to ¥1,000. Categories that
 * already have a budget are left out, as are categories with no spending at all.
 */
export function suggestBudgets(months: readonly (readonly DashboardExpenseCategoryDto[])[], alreadyBudgeted: ReadonlySet<string>): readonly BudgetSuggestion[] {
  if (months.length === 0) return []
  const totals = new Map<string, { name: string; sum: number }>()
  for (const month of months) {
    for (const row of month) {
      if (alreadyBudgeted.has(row.accountId) || !Number.isFinite(row.amountJpy) || row.amountJpy <= 0) continue
      const entry = totals.get(row.accountId) ?? { name: row.name, sum: 0 }
      entry.sum += row.amountJpy
      totals.set(row.accountId, entry)
    }
  }
  return [...totals.entries()]
    .map(([categoryAccountId, { name, sum }]) => ({ categoryAccountId, name, suggestedJpy: roundUpThousand(sum / months.length) }))
    .filter((suggestion) => suggestion.suggestedJpy > 0)
    .sort((left, right) => right.suggestedJpy - left.suggestedJpy)
}
