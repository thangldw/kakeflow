import type { AccountDto, ReceiptMatchSuggestionDto } from '../../platform/types'
import { localize } from '../../i18n'
import type { ImportPreview } from '../import/importService'
import { sha256Text } from '../import/importService'
import { buildReceiptImport, parseReceiptText } from '../import/receiptText'
import { tokyoDate } from '../simple/homeMath'
import { decideCandidates, groupUnsure, type AddFileContext, type FileOutcome } from './addData'

export interface ReceiptFacts { readonly merchant: string; readonly occurredOn: string; readonly amountJpy: number }

/** Below this the reading is shown to the user before anything is booked. */
const SURE_BPS = 7_500

/** Where the money came from, as far as the receipt says. Cash is the stand-in until a statement tells better. */
function paidFrom(method: string | null, accounts: readonly AccountDto[]): AccountDto | undefined {
  if (method && /paypay/i.test(method)) {
    const wallet = accounts.find((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'WALLET' && /paypay/i.test(account.name))
    if (wallet) return wallet
  }
  if (method === 'クレジット') {
    const cards = accounts.filter((account) => account.accountSubtype === 'CREDIT_CARD')
    if (cards.length === 1) return cards[0]
  }
  return accounts.find((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'CASH')
}

/** The payment this receipt already has in the books. Shop names rarely agree, so the day decides and a wider gap needs the name too. */
export function samePurchase(matches: readonly ReceiptMatchSuggestionDto[]): ReceiptMatchSuggestionDto | undefined {
  return matches.filter((match) => match.dayDifference <= 1 || match.merchantSimilarityBps >= 3_000).sort((left, right) => right.scoreBps - left.scoreBps)[0]
}

/** Photo to payment: read it, attach it to the payment if the statement was here first, book it otherwise. */
export async function addReceipt(source: ImportPreview, context: AddFileContext): Promise<FileOutcome> {
  const { client, householdId } = context
  let openRun: string | null = null
  try {
    const document = await context.pdf.image(source.fileBytes!, source.mediaType!)
    const read = parseReceiptText(document.text)
    const today = tokyoDate()
    const plausible = read.occurredOn !== null && read.occurredOn <= today && read.occurredOn >= `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`
    if (!context.receipt && (read.amountJpy === null || !plausible || read.issues.includes('STATEMENT_LIKELY') || Math.min(read.confidenceBps, document.confidenceBps) < SURE_BPS)) {
      return { kind: 'ASK_RECEIPT', merchant: read.merchant ?? '', occurredOn: plausible ? read.occurredOn! : '', amountJpy: read.amountJpy }
    }
    let accounts = await client.listAccounts(householdId)
    let account = paidFrom(read.paymentMethod, accounts)
    if (!account) {
      const id = `${householdId}-${globalThis.crypto.randomUUID()}`
      await client.createAccount({ id, householdId, name: localize("現金"), accountKind: 'ASSET', accountSubtype: 'CASH', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' })
      accounts = await client.listAccounts(householdId)
      account = accounts.find((item) => item.id === id)
      if (!account) return { kind: 'FAILED' }
    }
    const { request } = await buildReceiptImport(document, {
      householdId, filename: source.filename, mediaType: source.mediaType!, byteSize: source.fileBytes!.byteLength, sha256: source.id,
      sourceModifiedAt: source.sourceModifiedAt ?? null, accountId: account.id, sourceType: 'CAMERA_SCAN',
    }, () => globalThis.crypto.randomUUID(), sha256Text, context.receipt)
    if (!request) return { kind: 'FAILED' }
    const started = await client.startImport(request, source.fileBytes!)
    if (started.status === 'POSTED') return { kind: 'KNOWN' }
    if (!started.reusedExisting) openRun = started.runId
    const [preview, rules] = await Promise.all([client.previewImport(started.runId), client.listClassificationRules(householdId)])
    const candidate = preview.candidates.find((item) => item.reviewStatus === 'PENDING' || item.reviewStatus === 'READY')
    if (!candidate) return { kind: 'KNOWN' }
    const facts = { merchant: candidate.merchantRaw ?? '', occurredOn: candidate.occurredOn, amountJpy: candidate.amountJpy }
    // Cash never shows up on a statement, so an equal card payment nearby is another purchase.
    const match = read.paymentMethod === '現金' ? undefined : samePurchase(await client.suggestReceiptMatches(householdId, candidate.id))
    if (match) {
      await client.confirmReceiptMatch(householdId, candidate.id, match.transactionId)
      openRun = null
      return { kind: 'RECEIPT', runId: started.runId, ...facts, merchant: match.payee ?? facts.merchant, linked: true, unsure: [] }
    }
    const decided = decideCandidates([candidate], accounts, householdId, rules, context.history)
    await client.commitImport(started.runId, decided.map((item) => item.decision), preview.expectedConnectorBinding)
    openRun = null
    return { kind: 'RECEIPT', runId: started.runId, ...facts, linked: false, unsure: groupUnsure(decided, accounts) }
  } catch {
    if (openRun) await client.rollbackImport(openRun).catch(() => undefined)
    return { kind: 'FAILED' }
  }
}
