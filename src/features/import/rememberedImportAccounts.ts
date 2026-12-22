// Remembers which account the user last picked for each statement format, per household, on this device.
// A remembered pick is the user's own earlier explicit choice; it only pre-fills the selector and stays editable.
const KEY_PREFIX = 'kakeflow.importAccounts.'

type Store = Pick<Storage, 'getItem' | 'setItem'>

function defaultStore(): Store | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

export function loadRememberedImportAccounts(householdId: string, store: Store | null = defaultStore()): Record<string, string> {
  if (!store) return {}
  try {
    const parsed: unknown = JSON.parse(store.getItem(KEY_PREFIX + householdId) ?? '{}')
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''))
  } catch { return {} }
}

export function rememberImportAccount(householdId: string, adapterId: string, accountId: string, store: Store | null = defaultStore()): void {
  if (!store || !accountId) return
  try {
    store.setItem(KEY_PREFIX + householdId, JSON.stringify({ ...loadRememberedImportAccounts(householdId, store), [adapterId]: accountId }))
  } catch { /* storage unavailable: nothing to remember */ }
}
