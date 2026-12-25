import { describe, expect, it, vi } from 'vitest'

import { createActionCenterPlatform, parseActionCenter } from './actionCenterPlatform'
import type { ActionCenterInvoke } from './actionCenterPlatform'

const response = {
  asOf: '2026-07-13', cashJpy: 500_000,
  actions: [{
    id: 'card:s1', kind: 'CARD_PAYMENT_DUE', priority: 'HIGH', title: 'Upcoming card payment',
    detail: 'Statement is due', dueOn: '2026-08-27', amountJpy: 50_000, entityId: 's1', reasons: ['Known statement'],
  }],
}

describe('action center platform', () => {
  it('invokes the household-scoped command and validates the response', async () => {
    const invoke = vi.fn(async () => response) as unknown as ActionCenterInvoke
    const result = await createActionCenterPlatform(invoke).query({ householdId: 'family', accountGroupId: 'daily', attributionScope: { kind: 'MEMBER', memberId: 'taro' }, asOf: '2026-07-13' })
    expect(invoke).toHaveBeenCalledWith('action_center_query', { request: { householdId: 'family', accountGroupId: 'daily', attributionScope: { kind: 'MEMBER', memberId: 'taro' }, asOf: '2026-07-13' } })
    expect(result.cashJpy).toBe(500_000)
    expect(result.actions[0].kind).toBe('CARD_PAYMENT_DUE')
  })

  it('rejects malformed nested financial values and enum drift', () => {
    expect(() => parseActionCenter({ ...response, cashJpy: 1.5 })).toThrow('cashJpy')
    expect(() => parseActionCenter({ ...response, actions: [{ ...response.actions[0], priority: 'URGENT' }] })).toThrow('priority')
    expect(() => parseActionCenter({ ...response, actions: [{ ...response.actions[0], amountJpy: -1 }] })).toThrow('amountJpy')
  })
})
