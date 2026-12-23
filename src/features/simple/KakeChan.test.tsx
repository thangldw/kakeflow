import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { KakeChan } from './KakeChan'
import { KAKE_CHAN_TIPS, kakeChanLine, kakeChanMood } from './kakeChanMood'
import type { RemainingToSpend } from './homeMath'

const base: RemainingToSpend = { basis: 'BUDGET', budgetMonth: '2026-12', totalBudgetJpy: 100_000, spentJpy: 30_000, unbudgetedSpentJpy: 0, remainingJpy: 70_000, overByJpy: 0, usedRatio: 0.3, perDayJpy: 3_000, mostOver: null, nearLimit: null }

describe('Kake-chan', () => {
  it('is happy with more than half left, calm when tighter, worried when over', () => {
    expect(kakeChanMood(base)).toBe('happy')
    expect(kakeChanMood({ ...base, usedRatio: 0.8, remainingJpy: 20_000 })).toBe('calm')
    expect(kakeChanMood({ ...base, usedRatio: 1.2, remainingJpy: 0, overByJpy: 20_000 })).toBe('worried')
    expect(kakeChanMood({ ...base, basis: 'INCOME_MINUS_EXPENSE', remainingJpy: -5 })).toBe('worried')
    expect(kakeChanMood({ ...base, basis: 'INCOME_MINUS_EXPENSE', spentJpy: 30_000, remainingJpy: -30_000, overByJpy: 30_000 })).toBe('calm')
  })

  it('says one line per day and labels itself as a note', () => {
    expect(kakeChanLine('happy', '2026-12-01')).toBe(kakeChanLine('happy', '2026-12-04'))
    expect(kakeChanLine('happy', '2026-12-01')).not.toBe(kakeChanLine('happy', '2026-12-02'))
    render(<KakeChan remaining={{ ...base, overByJpy: 1, remainingJpy: -1 }} today="2026-12-10" />)
    expect(screen.getByRole('note', { name: 'カケちゃん' })).toHaveClass('kake-chan-worried')
    expect(screen.getByRole('note')).toHaveTextContent(kakeChanLine('worried', '2026-12-10'))
  })

  it('gives a habit tip on each tap and returns to the line of the day after the last one', () => {
    render(<KakeChan remaining={base} today="2026-12-10" />)
    const button = screen.getByRole('button', { name: 'カケちゃんのひとことヒント' })
    fireEvent.click(button)
    expect(screen.getByRole('note')).toHaveTextContent(KAKE_CHAN_TIPS[0])
    for (let k = 1; k < KAKE_CHAN_TIPS.length; k += 1) fireEvent.click(button)
    expect(screen.getByRole('note')).toHaveTextContent(KAKE_CHAN_TIPS.at(-1)!)
    fireEvent.click(button)
    expect(screen.getByRole('note')).toHaveTextContent(kakeChanLine('happy', '2026-12-10'))
  })
})
