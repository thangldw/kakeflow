import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BudgetSuggestionPanel } from './BudgetSuggestionPanel'

const items = [{ categoryAccountId: 'food', name: '食費', suggestedJpy: 41_000 }]

describe('BudgetSuggestionPanel', () => {
  it('shows the suggestions and applies them on one click', async () => {
    const apply = vi.fn().mockResolvedValue(undefined)
    render(<BudgetSuggestionPanel load={async () => items} apply={apply} />)
    fireEvent.click(screen.getByRole('button', { name: '提案を見る' }))
    expect(await screen.findByText('¥41,000')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'この内容で予算を設定' }))
    await waitFor(() => expect(apply).toHaveBeenCalledWith(items))
    expect(await screen.findByText('提案した予算を保存しました。')).toBeTruthy()
  })
  it('says so when there is nothing to suggest', async () => {
    render(<BudgetSuggestionPanel load={async () => []} apply={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '提案を見る' }))
    expect(await screen.findByText('提案できる支出がまだありません。')).toBeTruthy()
  })
})
