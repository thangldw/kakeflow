import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { shiftMonth } from '../simple/homeMath'
import { missingSources } from './monthReview'

export interface DueStatement { readonly accountId: string; readonly name: string; readonly month: string; readonly url: string | null }

/** Card companies close a month in the middle of the next one; wallets and banks can be saved at once. */
const CARD_DAY = 15
const OTHER_DAY = 3

/** Sign-in pages of the companies themselves. Every address here is also allowed in `capabilities/default.json`. */
const SITES: readonly { readonly name: RegExp; readonly subtype?: AccountDto['accountSubtype']; readonly url: string }[] = [
  { name: /rakuten|楽天/i, subtype: 'CREDIT_CARD', url: 'https://www.rakuten-card.co.jp/e-navi/' },
  { name: /rakuten|楽天/i, subtype: 'BANK', url: 'https://www.rakuten-bank.co.jp/' },
  { name: /amazon|アマゾン|smbc|三井住友/i, subtype: 'CREDIT_CARD', url: 'https://www.smbc-card.com/' },
  { name: /smbc|三井住友/i, subtype: 'BANK', url: 'https://www.smbc.co.jp/' },
]

/** The day of the following month by which a statement can be downloaded. */
export const statementDay = (account: Pick<AccountDto, 'accountSubtype'>) => account.accountSubtype === 'CREDIT_CARD' ? CARD_DAY : OTHER_DAY
export const statementSite = (account: Pick<AccountDto, 'accountSubtype' | 'name'>): string | null => SITES.find((item) => item.name.test(account.name) && (!item.subtype || item.subtype === account.accountSubtype))?.url ?? null

/** What last month still lacks and can be downloaded by now. */
export function dueStatements(rows: readonly TransactionRowDto[], accounts: readonly AccountDto[], today: string): readonly DueStatement[] {
  const month = shiftMonth(today.slice(0, 7), -1)
  const day = Number(today.slice(8, 10))
  return [...missingSources(rows, month)].flatMap(([accountId, name]) => {
    const account = accounts.find((item) => item.id === accountId)
    // Cash has no statement.
    if (!account || account.accountSubtype === 'CASH' || day < statementDay(account)) return []
    return [{ accountId, name, month, url: statementSite(account) }]
  })
}

const KEY = 'kakeflow.statementNotice.'
/** At most twice a month: once for wallets and banks, once for cards. Remembered on this device. */
export function claimNotice(householdId: string, due: readonly DueStatement[], today: string, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): boolean {
  if (due.length === 0) return false
  const round = `${today.slice(0, 7)}-${Number(today.slice(8, 10)) >= CARD_DAY ? 2 : 1}`
  if (store.getItem(KEY + householdId) === round) return false
  store.setItem(KEY + householdId, round)
  return true
}
