import { describe, expect, it } from 'vitest'
import { payment, testAccounts } from './fixtures'
import { median, reviewMonth } from './monthReview'

const review = (rows: Parameters<typeof reviewMonth>[0], month = '2026-07', today = '2026-08-10') => reviewMonth(rows, month, today, testAccounts)

describe('reviewMonth', () => {
  it('takes the middle month as normal, so one odd month does not move it', () => {
    expect(median([1, 100, 3])).toBe(3)
    const result = review([payment('2026-04-10', 'A', 10000), payment('2026-05-10', 'A', 12000), payment('2026-06-10', 'A', 90000), payment('2026-07-10', 'A', 20000)])
    expect(result).toMatchObject({ spentJpy: 20000, usualJpy: 12000, verdict: 'MORE', complete: true })
  })

  it('compares a running month only up to the last day that has data', () => {
    const result = review([payment('2026-05-05', 'A', 1000), payment('2026-05-25', 'A', 9000), payment('2026-06-05', 'A', 1000), payment('2026-06-25', 'A', 9000), payment('2026-07-10', 'A', 1050)], '2026-07', '2026-07-31')
    expect(result).toMatchObject({ throughDay: 10, usualJpy: 1000, verdict: 'NORMAL', complete: false })
  })

  it('leaves a card without a statement this month out of the comparison and names it', () => {
    const card = { creditAccountId: 'card', creditAccountName: 'Rakuten' }
    const result = review([payment('2026-05-10', 'A', 1000), payment('2026-05-11', 'B', 50000, 'family-food', card), payment('2026-06-10', 'A', 1000), payment('2026-06-11', 'B', 50000, 'family-food', card), payment('2026-07-10', 'A', 1000)])
    expect(result).toMatchObject({ missingSources: ['Rakuten'], usualJpy: 1000, verdict: 'NORMAL' })
  })

  it('says nothing about normal with a single earlier month', () => {
    expect(review([payment('2026-06-10', 'A', 1000), payment('2026-07-10', 'A', 5000)])).toMatchObject({ usualJpy: null, verdict: null })
  })

  it('subtracts refunds, skips excluded payments and transfers, and counts income apart', () => {
    const result = review([payment('2026-07-01', 'A', 5000), payment('2026-07-02', 'A', 1000, 'family-food', { transactionType: 'REFUND' }), payment('2026-07-03', 'A', 700, 'family-food', { calculationTarget: false }), payment('2026-07-04', 'B', 800, 'family-food', { transactionType: 'TRANSFER' }), payment('2026-07-05', 'C', 300000, 'family-food', { transactionType: 'INCOME' })])
    expect(result).toMatchObject({ spentJpy: 4000, incomeJpy: 300000, incomeKnown: true })
  })

  it('points out a payment far above the shop’s usual, a big new shop and a possible double charge', () => {
    const past = ['04', '05', '06'].map((month) => payment(`2026-${month}-10`, 'Clinic', 2000))
    const result = review([...past, payment('2026-07-01', 'Clinic', 9000), payment('2026-07-02', 'New', 15000), payment('2026-07-03', 'Hotel', 12000), payment('2026-07-03', 'Hotel', 12000), payment('2026-07-04', 'Tiny', 500)])
    expect(result.unusual.map((item) => [item.kind, item.name])).toEqual([['NEW_SHOP', 'New'], ['NEW_SHOP', 'Hotel'], ['TWICE', 'Hotel']])
    expect(review([...past, payment('2026-07-01', 'Clinic', 9000)]).unusual).toMatchObject([{ kind: 'BIGGER', usualJpy: 2000 }])
  })

  it('gives at most three pieces of advice with amounts, savings first', () => {
    const rows = ['04', '05', '06'].flatMap((month) => [payment(`2026-${month}-10`, 'Super', 10000), payment(`2026-${month}-15`, 'Video', 1490, 'family-daily')])
    const result = review([...rows, payment('2026-07-10', 'Super', 20000), ...Array.from({ length: 10 }, (_, index) => payment(`2026-07-${11 + index}`, 'Conbini', 500))])
    expect(result.advice).toEqual([
      { kind: 'CATEGORY', name: '食費', topShop: 'Super', perMonthJpy: 15000 },
      { kind: 'FREQUENT', name: 'Conbini', count: 10, totalJpy: 5000, perMonthJpy: 2500 },
      { kind: 'FIXED', names: ['Super', 'Video'], count: 2, totalJpy: 11490, perYearJpy: 137880 },
    ])
  })

  it('never advises on the catch-all category, but reports how much sits there', () => {
    const result = review([payment('2026-05-10', 'A', 1000, 'family-other-expense'), payment('2026-06-12', 'A', 1000, 'family-other-expense'), payment('2026-07-10', 'B', 50000, 'family-other-expense')])
    expect(result.advice).toEqual([])
    expect(result.unsortedJpy).toBe(50000)
  })
})
