import { describe, expect, it, vi } from 'vitest'
import type { DashboardMonthlyTotalsDto } from '../../platform/types'
import { withSecurities } from './securitiesValue'

const dashboard = { netWorthAsOf: '2026-07-31', assetsJpy: 1000, liabilitiesJpy: 200, netWorthJpy: 800 } as DashboardMonthlyTotalsDto
const snapshot = (asOf: string, marketValueJpy: number) => ({ accountId: 'broker', asOf, marketValueJpy })
const row = (occurredOn: string, amountJpy: number, debitAccountId: string, creditAccountId: string) => ({ occurredOn, amountJpy, debitAccountId, creditAccountId })

describe('withSecurities', () => {
  it('replaces the money sent to the broker by what the holdings are worth, and counts later transfers on top', async () => {
    const rows = [row('2026-07-01', 300, 'broker', 'bank'), row('2026-07-05', 100, 'bank', 'broker'), row('2026-07-30', 50, 'broker', 'bank')]
    const result = await withSecurities(dashboard, async () => [snapshot('2026-07-10T09:00:00', 400), snapshot('2026-07-20T09:00:00', 500), snapshot('2026-08-01T09:00:00', 900)], async () => rows)
    expect(result).toMatchObject({ assetsJpy: 1300, netWorthJpy: 1100, liabilitiesJpy: 200 })
  })
  it('leaves the figures alone without holdings or when they cannot be read', async () => {
    const load = vi.fn(async () => [])
    expect(await withSecurities(dashboard, async () => [snapshot('2026-08-01', 900)], load)).toBe(dashboard)
    expect(load).not.toHaveBeenCalled()
    expect(await withSecurities(dashboard, async () => { throw new Error('no') }, load)).toBe(dashboard)
  })
})
