import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ActionItemDto } from './actionCenterPlatform'
import { ActionCenter } from './ActionCenter'

const actions: readonly ActionItemDto[] = [
  { id: 'mismatch-1', kind: 'CARD_MISMATCH', priority: 'CRITICAL', title: '楽天カードの金額不一致', detail: '請求額と銀行引落額が一致しません。', dueOn: '2026-07-27', amountJpy: 204_987, entityId: 'statement-1', reasons: ['差額 ¥2,000'] },
  { id: 'shortfall-1', kind: 'CARD_BALANCE_SHORTFALL', priority: 'HIGH', title: '銀行残高が不足', detail: 'カード引落後に残高が不足します。', dueOn: '2026-07-27', amountJpy: 20_000, entityId: 'bank', reasons: ['明示設定した引落口座'] },
  { id: 'mapping-1', kind: 'CARD_MAPPING_REQUIRED', priority: 'HIGH', title: '引落口座を設定', detail: '支払余力を確認するには設定が必要です。', dueOn: null, amountJpy: null, entityId: 'card', reasons: ['銀行口座は推測しません'] },
]

describe('ActionCenter', () => {
  it('labels and routes an action with its full DTO', () => {
    const onAction = vi.fn()
    render(<ActionCenter actions={actions} onAction={onAction} />)
    expect(screen.getByText('カード不一致')).toBeInTheDocument()
    expect(screen.getByText('カード残高不足')).toBeInTheDocument()
    expect(screen.getByText('カード引落設定')).toBeInTheDocument()
    expect(screen.getByText('緊急')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '楽天カードの金額不一致を確認' }))
    expect(onAction).toHaveBeenCalledWith(actions[0])
  })

  it('uses deterministic priority and due-date ordering', () => {
    const unordered = [
      { ...actions[1], id: 'later', dueOn: '2026-08-01' },
      { ...actions[0], id: 'critical-z' },
      { ...actions[0], id: 'critical-a' },
    ]
    const { container } = render(<ActionCenter actions={unordered} />)
    expect([...container.querySelectorAll('.action-copy h3')].map((node) => node.textContent)).toEqual([unordered[2].title, unordered[1].title, unordered[0].title])
  })
})
