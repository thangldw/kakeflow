import { localize } from '../../i18n'
import type { AccountDto, StartImportDto } from '../../platform/types'
import { mentionsRakutenBank, mentionsSecurities, ownAccountFor, ownBankFor, rakutenBroker, rakutenLoan } from '../import/bankMovements'

type Candidate = StartImportDto['candidates'][number]
/** Transfers this large to one person are worth a question even when nothing came back. */
const LARGE_JPY = 300_000

export interface OwnMoneyQuestion {
  /** The line names Rakuten Bank: a loan, or money it only passed on to Rakuten Securities. */
  readonly maybeBroker?: true
  readonly name: string; readonly outJpy: number; readonly inJpy: number
}

/** What the answer "not mine" is remembered under; an account made for "mine" is remembered there too, so no other bank's file is put into it. */
export const ownMoneyKey = (name: string) => `own:${name}`

/**
 * A bank line names who was paid, not whose account it is. Money sent to oneself would show up as spending, and as income
 * when it returns, so the app asks once about another bank and about a person money goes back and forth with.
 */
export function ownMoneyQuestion(candidates: readonly Candidate[], accounts: readonly AccountDto[], settled: ReadonlySet<string>): OwnMoneyQuestion | null {
  const groups = new Map<string, { name: string; outJpy: number; inJpy: number; sure: boolean }>()
  for (const candidate of candidates) {
    const payee = (candidate.merchantRaw ?? '').normalize('NFKC').trim()
    const words = `${payee} ${candidate.descriptionRaw ?? ''}`
    const anotherBank = mentionsRakutenBank(payee)
    const person = /^振込/.test((candidate.descriptionRaw ?? '').normalize('NFKC')) && !/^振込/.test(payee) && !/[()]/.test(payee)
    if (!payee || !(anotherBank || person) || mentionsSecurities(words) || ownAccountFor(words, accounts) || ownBankFor(payee, accounts)) continue
    if (anotherBank && rakutenLoan(accounts)) continue
    const name = anotherBank ? localize("楽天銀行") : payee
    if (settled.has(ownMoneyKey(name))) continue
    const group = groups.get(name) ?? { name, outJpy: 0, inJpy: 0, sure: anotherBank }
    if (candidate.direction === 'OUT') group.outJpy += candidate.amountJpy
    else group.inJpy += candidate.amountJpy
    groups.set(name, group)
  }
  const [first] = [...groups.values()]
    .filter((group) => group.sure || (group.outJpy > 0 && group.inJpy > 0) || group.outJpy >= LARGE_JPY)
    .sort((left, right) => right.outJpy + right.inJpy - left.outJpy - left.inJpy)
  return first ? { name: first.name, outJpy: first.outJpy, inJpy: first.inJpy, ...first.sure ? { maybeBroker: true as const } : {} } : null
}

/** Money that went through Rakuten Bank to the securities account, or that it lent, is a transfer. The ledger refuses a transfer that counts. */
export function markRakutenMoney(candidates: readonly Candidate[], accounts: readonly AccountDto[], answers: Readonly<Record<string, string>>): readonly Candidate[] {
  const broker = rakutenBroker(accounts)
  if (!rakutenLoan(accounts) && (!broker || answers[ownMoneyKey(localize("楽天銀行"))] !== broker.id)) return candidates
  return candidates.map((item) => mentionsRakutenBank(item.merchantRaw ?? '') ? { ...item, suggestedTransactionType: 'TRANSFER' as const, calculationTarget: false } : item)
}
