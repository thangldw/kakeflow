import { describe, expect, it } from 'vitest'
import { loadRememberedImportAccounts, rememberImportAccount } from './rememberedImportAccounts'

function memoryStore() {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
}

describe('remembered import accounts', () => {
  it('stores one account per adapter and household', () => {
    const store = memoryStore()
    rememberImportAccount('h1', 'rakuten-enavi-v1', 'a1', store)
    rememberImportAccount('h1', 'paypay-history-v1', 'a2', store)
    rememberImportAccount('h1', 'rakuten-enavi-v1', 'a3', store)
    expect(loadRememberedImportAccounts('h1', store)).toEqual({ 'rakuten-enavi-v1': 'a3', 'paypay-history-v1': 'a2' })
    expect(loadRememberedImportAccounts('h2', store)).toEqual({})
  })
  it('ignores empty ids and corrupt data', () => {
    const store = memoryStore()
    rememberImportAccount('h1', 'x', '', store)
    expect(loadRememberedImportAccounts('h1', store)).toEqual({})
    store.setItem('kakeflow.importAccounts.h1', '[1,2')
    expect(loadRememberedImportAccounts('h1', store)).toEqual({})
  })
})
