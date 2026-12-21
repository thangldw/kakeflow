import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FixedCostReviewView } from './FixedCostReviewView'
import { fixedCostReviewFixture } from './testFixture'
import { payeePriceRise, type FixedCostReviewDto } from './platform'

describe('FixedCostReviewView', () => {
  it('shows the six-month comparison, limitations and transaction drill-down', () => {
    const open = vi.fn()
    render(<FixedCostReviewView data={fixedCostReviewFixture as FixedCostReviewDto} onOpenTransactions={open} />)
    expect(screen.getByText('直近3か月平均')).toBeInTheDocument()
    expect(screen.getAllByText('+¥3,000 (+30.0%)')).toHaveLength(2)
    expect(screen.getByText('¥156,000')).toBeInTheDocument()
    expect(screen.getByText(/現在の未完了月は除外/)).toBeInTheDocument()
    expect(screen.getByText(/市場相場に基づく節約可能額は算出していません/)).toBeInTheDocument()
    expect(screen.getAllByText(/Mobile Co/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /Mobile Co/ }))
    expect(open).toHaveBeenCalledOnce()
  })

  it('lists payees whose latest payment is above the usual amount', () => {
    render(<FixedCostReviewView data={fixedCostReviewFixture as FixedCostReviewDto} onOpenTransactions={vi.fn()} />)
    const panel = screen.getByRole('status')
    expect(panel).toHaveTextContent('値上がりした支払い')
    expect(panel).toHaveTextContent('Mobile Co')
    expect(panel).toHaveTextContent('¥13,000 → ¥14,000')
    expect(panel).toHaveTextContent('+¥1,000 (+7.7%)')
  })

  it('ignores small, rare or lower payments when looking for price rises', () => {
    const payee = { typicalAmountJpy: 10000, latestAmountJpy: 10200, occurrenceCount: 6 } as Parameters<typeof payeePriceRise>[0]
    expect(payeePriceRise(payee)).toBeNull()
    expect(payeePriceRise({ ...payee, latestAmountJpy: 10500, occurrenceCount: 2 })).toBeNull()
    expect(payeePriceRise({ ...payee, latestAmountJpy: 9000 })).toBeNull()
    expect(payeePriceRise({ ...payee, latestAmountJpy: 10500 })).toEqual({ diffJpy: 500, rate: 0.05 })
  })
})
