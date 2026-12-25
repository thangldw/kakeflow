import type { AccountDto } from '../../platform/types'

/** Bank statements write names in half-width kana, full-width Latin or kanji. */
const PAYPAY = /PAYPAY|ペイペイ/i
const isAsset = (account: AccountDto, subtype: AccountDto['accountSubtype']) => account.accountKind === 'ASSET' && account.accountSubtype === subtype
const only = (accounts: readonly AccountDto[], name?: RegExp) => (name && accounts.find((account) => name.test(account.name))) ?? (accounts.length === 1 ? accounts[0] : undefined)
const plain = (text: string) => text.normalize('NFKC').replace(/[‐‑–—－-]/g, 'ー')

export const mentionsSecurities = (text: string) => /証券|シヨウケン|ショウケン/.test(plain(text))
export const mentionsWallet = (text: string) => PAYPAY.test(plain(text)) && !/カード|銀行|ギンコウ/.test(plain(text))

export const payPayWallet = (accounts: readonly AccountDto[]) => only(accounts.filter((account) => isAsset(account, 'WALLET')), PAYPAY) ?? null
export const isPayPayCardBill = (text: string) => PAYPAY.test(plain(text)) && looksLikeCardBill(text) && !/銀行|ギンコウ/.test(plain(text))

/** 摘要 words that only say how the money moved; who it went to is in 摘要内容. */
const HOW_IT_MOVED = /^(?:口座振替|振込|振込IB|デビット|PE\/IN|ことら送金|カードC)\d*$/i

/** The name to show for a bank line. Debit card lines put a six-digit number before the shop. */
export function bankPayee(description: string, detail: string): string {
  const who = detail.normalize('NFKC').trim().replace(/^\d{6}\s+/, '')
  return who && (!description || HOW_IT_MOVED.test(plain(description).trim())) ? who : description
}

/** A machine withdrawal or deposit: MUFG writes only カード, or カードC1 with the name of another bank's machine. */
const atMachine = (text: string) => /ATM|^(?:カード\s*)+$|^(?:現金\s*)+$|現金引出|現金預入/i.test(plain(text).trim())

/** Where money went when it only changed pockets: the wallet, the securities account or the purse. Null when it really came in or left. */
export function ownAccountFor(text: string, accounts: readonly AccountDto[]): AccountDto | null {
  const words = plain(text)
  if (/手数料|テスウリヨウ|テスウリョウ/.test(words)) return null
  if (mentionsWallet(words)) return payPayWallet(accounts)
  if (mentionsSecurities(words)) {
    const own = accounts.filter((account) => isAsset(account, 'SECURITIES'))
    return only(own, /楽天|ラクテン/.test(words) ? /楽天|rakuten/i : /SBI/i.test(words) ? /SBI/i : undefined) ?? null
  }
  if (atMachine(words)) return accounts.find((account) => isAsset(account, 'CASH')) ?? null
  return null
}

/** Only the bank's own name, cut short as statements do: with a branch or a person behind it, the money went to somebody. */
export const mentionsRakutenBank = (payee: string) => /^(?:MHF\))?(?:楽天銀行(?:株式会社)?|ラクテンギンコウ?(?:カブシキ\S*)?)$/.test(plain(payee).trim())

/** Rakuten Securities takes deposits through Rakuten Bank, so its customers see the bank's name too. */
export const rakutenBroker = (accounts: readonly AccountDto[]) => accounts.find((account) => isAsset(account, 'SECURITIES') && /楽天|rakuten/i.test(account.name)) ?? null

/** Money borrowed from Rakuten Bank: a debt, so lines that name the bank raise it or pay it back. */
export const rakutenLoan = (accounts: readonly AccountDto[]) => accounts.find((account) => account.accountKind === 'LIABILITY' && account.accountSubtype === 'OTHER' && /楽天銀行|rakuten bank/i.test(account.name)) ?? null

/** Another bank account of the household: Rakuten Bank, or the one opened under the name its owner transfers to. */
export function ownBankFor(payee: string, accounts: readonly AccountDto[]): AccountDto | null {
  const name = plain(payee).trim()
  if (!name) return null
  return accounts.find((account) => isAsset(account, 'BANK') && (mentionsRakutenBank(name) ? /楽天銀行|rakuten bank|ngân hàng rakuten/i.test(account.name) : plain(account.name).trim() === name)) ?? null
}

const CARD_ISSUERS: readonly { readonly text: RegExp; readonly name: RegExp }[] = [
  { text: /楽天|ラクテン|RAKUTEN/i, name: /楽天|rakuten/i },
  { text: PAYPAY, name: /paypay/i },
  // The Amazon card is billed by Sumitomo Mitsui Card.
  { text: /AMAZON|アマゾン|SMBC|三井住友|ミツイスミトモ/i, name: /amazon|アマゾン|smbc|三井住友/i },
  { text: /AEON|イオン/i, name: /aeon|イオン/i },
]

export const looksLikeCardBill = (text: string) => /カード|CARD|JCB|AMEX|アメックス/i.test(plain(text)) && !/デビット|DEBIT/i.test(plain(text)) && !atMachine(text)

/** The card a bank debit pays off. Null when it names an issuer whose card is not in the books: then the debit is all there is to see of that spending. */
export function cardFor(text: string, accounts: readonly AccountDto[]): AccountDto | null {
  const cards = accounts.filter((account) => account.accountKind === 'LIABILITY' && account.accountSubtype === 'CREDIT_CARD')
  const issuer = CARD_ISSUERS.find((item) => item.text.test(plain(text)))
  if (issuer) return cards.find((card) => issuer.name.test(card.name)) ?? cards.find((card) => card.id.endsWith('-card') && !CARD_ISSUERS.some((item) => item.name.test(card.name))) ?? null
  return cards.find((card) => card.id.endsWith('-card')) ?? cards[0] ?? null
}
