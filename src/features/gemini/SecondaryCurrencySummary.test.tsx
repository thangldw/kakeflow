import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SecondaryCurrencySummary } from './GeminiFeatureSuite'

describe('SecondaryCurrencySummary', () => {
  it('states that the conversion uses a fixed reference rate and shows the rate in use', () => {
    render(<SecondaryCurrencySummary netWorth={1_580_000} income={158_000} expense={79_000} />)
    expect(screen.getByText(/参考レート（固定値・実勢とは異なります）/)).toHaveTextContent('1 USD = ¥158.0')
    expect(screen.getByText('$10,000.00')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'EUR' } })
    expect(screen.getByText(/参考レート/)).toHaveTextContent('1 EUR = ¥171.5')
  })
})

describe('SecondaryCurrencySummary custom rate', () => {
  it('saves a per-device rate per currency, converts with it, and resets to the fixed value', () => {
    localStorage.clear()
    render(<SecondaryCurrencySummary netWorth={1_500_000} income={0} expense={0} />)
    const input = screen.getByRole('spinbutton')
    fireEvent.change(input, { target: { value: '150' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    expect(screen.getByText(/参考レート（この端末で設定）/)).toHaveTextContent('1 USD = ¥150.00')
    expect(screen.getByText('$10,000.00')).toBeInTheDocument()
    expect(localStorage.getItem('kakeflow.fx-reference.USD')).toBe('150')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'EUR' } })
    expect(screen.getByText(/参考レート/)).toHaveTextContent('1 EUR = ¥171.5')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'USD' } })
    fireEvent.click(screen.getByRole('button', { name: '固定値に戻す' }))
    expect(screen.getByText(/参考レート（固定値/)).toHaveTextContent('1 USD = ¥158.0')
    expect(localStorage.getItem('kakeflow.fx-reference.USD')).toBeNull()
  })

  it('refuses zero, negative and empty rates', () => {
    localStorage.clear()
    render(<SecondaryCurrencySummary netWorth={1} income={0} expense={0} />)
    const input = screen.getByRole('spinbutton'), save = screen.getByRole('button', { name: '保存' })
    for (const value of ['', '0', '-5']) { fireEvent.change(input, { target: { value } }); expect(save).toBeDisabled() }
  })
})
