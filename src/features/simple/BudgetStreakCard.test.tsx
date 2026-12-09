import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { MonthlyCategoryBudgetDto } from '../../platform/types'
import { BudgetStreakCard } from './BudgetStreakCard'
import { budgetStreak, goalMilestone } from './homeMath'

const row = (month: string, budgetJpy: number, actualJpy: number): MonthlyCategoryBudgetDto =>
  ({ householdId: 'h', month, categoryAccountId: 'food', categoryName: '食費', budgetJpy, actualJpy, remainingJpy: budgetJpy - actualJpy })

describe('budgetStreak and goalMilestone', () => {
  it('counts finished months within budget from the newest until the first miss', () => {
    const result = budgetStreak([
      { month: '2026-11', budgeted: true, budgetJpy: 100, actualJpy: 100 },
      { month: '2026-10', budgeted: true, budgetJpy: 100, actualJpy: 90 },
      { month: '2026-09', budgeted: true, budgetJpy: 100, actualJpy: 101 },
      { month: '2026-08', budgeted: true, budgetJpy: 100, actualJpy: 10 },
      { month: '2026-07', budgeted: false, budgetJpy: 0, actualJpy: 0 },
    ])
    expect(result.streak).toBe(2)
    expect(result.months.map((item) => item.within)).toEqual([null, true, false, true, true])
    expect(budgetStreak([{ month: '2026-11', budgeted: false, budgetJpy: 0, actualJpy: 5 }]).streak).toBe(0)
  })

  it('rounds goal progress down to the reached quarter', () => {
    expect([goalMilestone(0, 100), goalMilestone(24, 100), goalMilestone(25, 100), goalMilestone(99, 100), goalMilestone(150, 100), goalMilestone(1, 0)]).toEqual([0, 0, 0.25, 0.75, 1, 1])
  })
})

describe('BudgetStreakCard', () => {
  it('reads the six finished months before the shown one and shows the streak', async () => {
    const listBudgets = vi.fn(async (_h: string, month: string) => month === '2026-11' || month === '2026-10' || month === '2026-09' ? [row(month, 100_000, 80_000)] : month === '2026-08' ? [row(month, 100_000, 120_000)] : [])
    render(<BudgetStreakCard client={{ listBudgets }} householdId="h" month="2026-12" />)
    expect(await screen.findByText('予算内の連続月数')).toBeInTheDocument()
    expect(listBudgets.mock.calls.map((call) => call[1])).toEqual(['2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06'])
    expect(screen.getByText('連続で予算内の月数').parentElement).toHaveTextContent('3')
    expect(screen.getByText('いい調子です')).toBeInTheDocument()
    expect(screen.getAllByText('予算超過')).toHaveLength(1)
  })

  it('stays hidden when no earlier month had a budget or a read fails', async () => {
    const empty = render(<BudgetStreakCard client={{ listBudgets: vi.fn(async () => []) }} householdId="h" month="2026-12" />)
    await waitFor(() => expect(empty.container).toBeEmptyDOMElement())
    const failing = render(<BudgetStreakCard client={{ listBudgets: vi.fn(async () => { throw new Error('offline') }) }} householdId="h" month="2026-12" />)
    await waitFor(() => expect(failing.container).toBeEmptyDOMElement())
  })
})
