import { expect, it } from 'vitest'
import { parseAccountBalances } from './parsers'

it('reads an account that is below zero: a wallet whose top-ups are not in the ledger yet', () => {
  const rows = [{ accountId: 'bank', name: 'Bank', subtype: 'BANK', balanceJpy: 1200 }, { accountId: 'wallet', name: 'Wallet', subtype: 'WALLET', balanceJpy: -300 }]
  expect(parseAccountBalances(rows)).toEqual(rows)
  expect(() => parseAccountBalances([{ ...rows[0], balanceJpy: 0.5 }])).toThrow(TypeError)
})
