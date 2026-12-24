import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppearanceCard, FeatureTiles, SettingsHello } from './SettingsHome'

describe('Settings', () => {
  it('shows four features and folds the rest away', () => {
    const onOpen = vi.fn()
    render(<FeatureTiles pendingReceipts={2} onOpen={onOpen} />)
    const [tiles, rare] = within(screen.getByRole('region', { name: 'ほかの機能' })).getAllByRole('list', { hidden: true })
    expect(tiles.children).toHaveLength(4)
    expect(rare.children).toHaveLength(5)
    expect(rare.closest('details')).not.toHaveAttribute('open')
    fireEvent.click(screen.getByRole('button', { name: '予算・目標' }))
    expect(onOpen).toHaveBeenCalledWith('budgets')
  })

  it('greets, and gives a tip when the cat is tapped', () => {
    render(<SettingsHello name="田中家" />)
    expect(screen.getByText(/こんにちは, 田中家/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByText('ヒント')).toBeInTheDocument()
  })

  it('changes only what was picked', () => {
    const changed = vi.fn(), mode = vi.fn()
    render(<AppearanceCard preferences={{ theme: 'LIGHT', density: 'COMFORTABLE' }} onPreferencesChanged={changed} mode="full" onModeChange={mode} withDensity />)
    fireEvent.click(screen.getByRole('button', { name: 'ライト' }))
    expect(changed).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'ダーク' }))
    expect(changed).toHaveBeenCalledWith({ theme: 'DARK' })
    fireEvent.click(screen.getByRole('button', { name: 'かんたん' }))
    expect(mode).toHaveBeenCalledWith('simple')
  })
})
