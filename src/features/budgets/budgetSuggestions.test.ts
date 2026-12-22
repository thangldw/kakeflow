import { describe, expect, it } from 'vitest'
import { suggestBudgets } from './budgetSuggestions'

const row = (accountId: string, amountJpy: number) => ({ accountId, name: `n-${accountId}`, amountJpy })

describe('suggestBudgets', () => {
  it('averages over every month given and rounds up to 1,000 yen', () => {
    const result = suggestBudgets([[row('food', 40_000), row('fun', 3_000)], [row('food', 50_500)], [row('food', 30_000)]], new Set())
    expect(result).toEqual([
      { categoryAccountId: 'food', name: 'n-food', suggestedJpy: 41_000 },
      { categoryAccountId: 'fun', name: 'n-fun', suggestedJpy: 1_000 },
    ])
  })
  it('leaves out budgeted and non-positive categories, and handles no months', () => {
    expect(suggestBudgets([[row('food', 10_000), row('fun', 0), row('gas', -5)]], new Set(['food']))).toEqual([])
    expect(suggestBudgets([], new Set())).toEqual([])
  })
})
