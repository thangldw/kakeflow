import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { payment, testAccounts } from './fixtures'
import { MonthOverview } from './MonthOverview'

function setup(loadRows: Parameters<typeof MonthOverview>[0]['loadRows']) {
  const actions = { onAddData: vi.fn(), onTidy: vi.fn(), onSearch: vi.fn(), onOpenFixed: vi.fn(), onPreviousMonth: vi.fn(), onOpenDetailed: vi.fn() }
  render(<MonthOverview month="2026-02" revision={0} accounts={testAccounts} loadRows={loadRows} {...actions} />)
  return actions
}

describe('MonthOverview', () => {
  it('answers how much, on what and what to do, and leads to the payments', async () => {
    const loadRows = vi.fn(async () => [payment('2025-12-10', 'Super', 10000), payment('2026-01-10', 'Super', 10000), payment('2026-02-10', 'Super', 25000), payment('2026-02-11', '？', 9000, 'family-other-expense')])
    const actions = setup(loadRows)
    expect(await screen.findByText('¥34,000')).toBeInTheDocument()
    expect(loadRows).toHaveBeenCalledWith('2025-08-01', '2026-02-28')
    expect(screen.getByText(/いつもより多い/)).toHaveTextContent('¥24,000')
    fireEvent.click(screen.getByRole('button', { name: 'いつもの金額に戻す: 食費' }))
    expect(actions.onSearch).toHaveBeenCalledWith('食費')
    fireEvent.click(screen.getByRole('button', { name: /まだ分類していない/ }))
    expect(actions.onTidy).toHaveBeenCalled()
  })

  it('leads to adding data when the month is empty', async () => {
    const actions = setup(async () => [payment('2026-01-10', 'Super', 10000)])
    fireEvent.click(await screen.findByRole('button', { name: 'データを追加' }))
    expect(actions.onAddData).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '前の月を見る' }))
    expect(actions.onPreviousMonth).toHaveBeenCalled()
  })

  it('offers another try when reading fails', async () => {
    const loadRows = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue([payment('2026-02-10', 'Super', 100)])
    setup(loadRows)
    fireEvent.click(await screen.findByRole('button', { name: '再読み込み' }))
    expect(await screen.findByText('使った金額')).toBeInTheDocument()
  })
})
