import { describe, expect, it } from 'vitest'
import { FEATURE_PAGES, MAIN_PAGES, menuPageFor, navigation } from './navigation'

describe('sidebar', () => {
  it('offers three pages plus settings and lists every other page exactly once under Settings', () => {
    expect(MAIN_PAGES).toEqual(['overview', 'import', 'transactions'])
    expect([...MAIN_PAGES, ...FEATURE_PAGES].sort()).toEqual(navigation.map((item) => item.id).sort())
  })

  it('keeps the entry lit that leads to the open page', () => {
    expect(menuPageFor('transactions')).toBe('transactions')
    expect(menuPageFor('capture')).toBe('import')
    expect(menuPageFor('cards')).toBe('settings')
    expect(menuPageFor('settings')).toBe('settings')
  })
})
