import { localize } from '../../i18n'
import { parseFunding } from '../../ingestion/adapters/paypay'
import type { AccountDto, ManualJournalEntryInputDto, PlatformClient, TransactionDetailDto, TransactionRowDto } from '../../platform/types'
import { dayBefore, ensureEquityAccount } from '../add-data/openingBalance'
import { isPayPayCardBill, payPayWallet } from '../import/bankMovements'
import { sha256Text } from '../import/importService'
import { loadAllRows } from '../tidy/tidyMerchants'
import { updateInputFromDetail } from '../transactions/ledgerEdits'

export type PayPayCardClient = Pick<PlatformClient, 'listAccounts' | 'createAccount' | 'renameAccount' | 'queryTransactions' | 'querySourceDocumentRecords' | 'getTransactionDetail' | 'createManualTransaction' | 'updateTransaction'>

const PAYPAY = /paypay|ペイペイ/i
/** Where PayPay's own export has the day, the method and the number of a payment, in every language. */
const COLUMNS = { day: 0, method: 9, number: 12 }
const ON_CARD = /VISA|MASTER|JCB|AMEX|CREDIT|クレジット|PAYPAY\s*(?:CARD|カード)/i
const NOT_MONEY = /POINT|ポイント|VOUCHER|商品券|ギフト/i
const AT_ONCE = 8
const MAX_SKIPPED = 20

const isCard = (account: AccountDto) => account.accountKind === 'LIABILITY' && account.accountSubtype === 'CREDIT_CARD'
const touches = (row: TransactionRowDto, id: string) => row.debitAccountId === id || row.creditAccountId === id
const change = (entries: readonly Pick<ManualJournalEntryInputDto, 'accountId' | 'side' | 'amountJpy'>[], id: string) => entries.reduce((sum, entry) => entry.accountId !== id ? sum : sum + (entry.side === 'DEBIT' ? entry.amountJpy : -entry.amountJpy), 0)

/** Card bills are only listed by payment day, purchases only by the day they were made. */
async function loadBooks(client: Pick<PayPayCardClient, 'queryTransactions'>, householdId: string): Promise<readonly TransactionRowDto[]> {
  const [rows, cash] = await Promise.all([loadAllRows(client.queryTransactions, householdId), loadAllRows(client.queryTransactions, householdId, {}, 'CASH')])
  return [...rows, ...cash.filter((row) => row.transactionType === 'CARD_PAYMENT')]
}

const isBill = (row: TransactionRowDto) => row.transactionType === 'CARD_PAYMENT' && isPayPayCardBill(row.payee ?? '')

const startId = async (accountId: string) => `paypay-open-${(await sha256Text(accountId)).slice(0, 40)}`
/** What PayPay's history calls a payment or a refund. */
const FROM_HISTORY = /^(?:payment|bill payment|refund|支払い|請求書払い|返金)$/i

/**
 * The account the bills already pay off. A card with payments from anywhere else, such as its own statements, is left
 * alone, because the same payments would then be on it twice. Once separated, it stays the card.
 */
async function cardOfBills(rows: readonly TransactionRowDto[], accounts: readonly AccountDto[], wallet: AccountDto): Promise<{ readonly card: AccountDto; readonly separated: boolean } | null> {
  const paid = new Set(rows.filter(isBill).map((row) => row.debitAccountId))
  const cards = accounts.filter((account) => isCard(account) && paid.has(account.id))
  if (paid.size !== 1 || cards.length !== 1) return null
  const [card] = cards
  const walletStart = await startId(wallet.id)
  const separated = rows.some((row) => row.id === walletStart)
  const alone = rows.every((row) => !touches(row, card.id) || isBill(row) || row.transactionType === 'ADJUSTMENT' || FROM_HISTORY.test((row.description ?? '').normalize('NFKC').trim()))
  return separated || alone ? { card, separated } : null
}

/** Whether the wallet carries what the PayPay Card paid, seen from bills at the bank that no account is named for. */
export async function walletHidesCard(client: Pick<PayPayCardClient, 'queryTransactions' | 'listAccounts'>, householdId: string): Promise<{ readonly billedJpy: number; readonly bills: number } | null> {
  const [rows, accounts] = await Promise.all([loadBooks(client, householdId), client.listAccounts(householdId)])
  const wallet = payPayWallet(accounts)
  const found = wallet && await cardOfBills(rows, accounts, wallet)
  if (!wallet || !found || found.separated || !rows.some((row) => row.transactionType === 'EXPENSE' && row.creditAccountId === wallet.id)) return null
  const bills = rows.filter(isBill)
  return { bills: bills.length, billedJpy: bills.reduce((sum, row) => sum + row.amountJpy, 0) }
}

interface FileRow { readonly on: string; readonly method: string; readonly number: string }

/** The rows of the files the payments came from. */
function rowReader(client: Pick<PayPayCardClient, 'querySourceDocumentRecords'>, householdId: string) {
  const documents = new Map<string, Promise<ReadonlyMap<number, FileRow>>>()
  const read = async (sourceDocumentId: string) => {
    const rows = new Map<number, FileRow>()
    for (let page = 1; ; page += 1) {
      const result = await client.querySourceDocumentRecords({ householdId, sourceDocumentId, page, pageSize: 100 })
      for (const item of result.items) {
        const raw = (JSON.parse(item.payloadJson) as { rawFields?: unknown }).rawFields
        const text = (column: number) => Array.isArray(raw) && typeof raw[column] === 'string' ? raw[column].trim() : ''
        rows.set(item.rowNumber, { on: text(COLUMNS.day).slice(0, 10).replace(/\//g, '-'), method: text(COLUMNS.method), number: text(COLUMNS.number) })
      }
      if (page >= result.totalPages) return rows
    }
  }
  return async (detail: TransactionDetailDto): Promise<{ readonly method: string; readonly on: string }> => {
    const evidence = detail.sourceEvidence.find((item) => item.evidenceRole !== 'SUPPORTING')
    if (!evidence) return { method: '', on: detail.occurredOn }
    if (!documents.has(evidence.sourceDocumentId)) documents.set(evidence.sourceDocumentId, read(evidence.sourceDocumentId))
    const rows = await documents.get(evidence.sourceDocumentId)!
    const own = rows.get(evidence.rowNumber)
    if (!own) return { method: '', on: detail.occurredOn }
    // A refund has the number of its purchase, and both used to be booked on one day. A day the user chose stays.
    const mixedUp = own.on !== detail.occurredOn && own.number !== '' && [...rows.values()].some((row) => row.number === own.number && row.on === detail.occurredOn)
    return { method: own.method, on: mixedUp && /^\d{4}-\d{2}-\d{2}$/.test(own.on) ? own.on : detail.occurredOn }
  }
}

/** The part of a payment that a kind of method paid. A lone method has no amount of its own. */
function partOf(method: string, total: number, kind: RegExp): number {
  const legs = parseFunding(method)
  if (legs.length === 0) return kind.test(method.normalize('NFKC')) ? total : 0
  return Math.min(total, legs.filter((leg) => kind.test(leg.method)).reduce((sum, leg) => sum + leg.amount, 0))
}

export interface PayPayCardResult { readonly moved: number; readonly skipped: number; readonly owedJpy: number; readonly walletJpy: number }

/**
 * PayPay's history lists what was paid with the PayPay Card next to what the wallet paid. Booked all from the wallet, the
 * wallet sinks and the bills at the bank look like a card paid for nothing. This moves the card's payments to the card,
 * then writes down what the files cannot show: bills paid before the first one, and what the wallet and points held.
 * It can run again at any time; only new payments move.
 */
export async function separatePayPayCard(client: PayPayCardClient, householdId: string, onProgress: (done: number, total: number) => void = () => undefined): Promise<PayPayCardResult | null> {
  const [rows, accounts] = await Promise.all([loadBooks(client, householdId), client.listAccounts(householdId)])
  const wallet = payPayWallet(accounts)
  const found = wallet && await cardOfBills(rows, accounts, wallet)
  if (!wallet || !found) return null
  const { card } = found
  const [cardId, walletId] = await Promise.all([startId(card.id), startId(wallet.id)])
  const readRow = rowReader(client, householdId)
  const bills = rows.filter((row) => isBill(row) && touches(row, card.id)).sort((left, right) => left.occurredOn.localeCompare(right.occurredOn))
  const work = rows.filter((row) => !isBill(row) && (touches(row, wallet.id) || touches(row, card.id)) && row.id !== cardId && row.id !== walletId)
  const cardMoves: { on: string; owed: number }[] = []
  const walletMoves: { on: string; change: number }[] = []
  let moved = 0, skipped = 0, points = 0

  const handle = async (row: TransactionRowDto) => {
    const detail = await client.getTransactionDetail(householdId, row.id)
    let entries: readonly ManualJournalEntryInputDto[] = detail.entries
    const total = Math.abs(change(entries, wallet.id) + change(entries, card.id))
    const { method, on } = total > 0 ? await readRow(detail) : { method: '', on: detail.occurredOn }
    let bookedOn = detail.occurredOn
    const onWallet = entries.find((entry) => entry.accountId === wallet.id)
    const byCard = partOf(method, total, ON_CARD)
    const toCard = onWallet !== undefined && byCard > 0 && entries.length === 2 && (detail.transactionType === 'EXPENSE' || detail.transactionType === 'REFUND')
    if (toCard || on !== bookedOn) {
      const input = updateInputFromDetail(detail, {})
      const next = !toCard ? input.entries : input.entries.flatMap((entry) => entry.id !== onWallet.id ? [entry] : [
        { ...entry, accountId: card.id, amountJpy: byCard },
        ...byCard < entry.amountJpy ? [{ ...entry, id: globalThis.crypto.randomUUID(), amountJpy: entry.amountJpy - byCard }] : [],
      ])
      try {
        await client.updateTransaction({ ...input, occurredOn: on, transactionType: toCard && detail.transactionType === 'EXPENSE' ? 'CARD_PURCHASE' : input.transactionType, entries: next })
        entries = next; bookedOn = on
        if (toCard) moved += 1
      } catch {
        // One odd payment may stay; a ledger that refuses them all, say on a full disk, must not go on.
        if (++skipped > MAX_SKIPPED) throw new Error('LEDGER_REFUSES')
      }
    }
    cardMoves.push({ on: bookedOn, owed: -change(entries, card.id) })
    const inWallet = change(entries, wallet.id)
    // Points and vouchers are spending, but not money that was ever in the wallet.
    const byPoints = Math.sign(inWallet) * Math.min(Math.abs(inWallet), partOf(method, total, NOT_MONEY))
    points -= byPoints
    walletMoves.push({ on: bookedOn, change: inWallet - byPoints })
  }
  for (let start = 0; start < work.length; start += AT_ONCE) {
    const results = await Promise.allSettled(work.slice(start, start + AT_ONCE).map(handle))
    // A payment that cannot be read would make both balances wrong: stop, and the next run goes on from here.
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) throw failed.reason
    onProgress(Math.min(work.length, start + AT_ONCE), work.length)
  }

  const equity = await ensureEquityAccount(client, householdId, accounts)
  const adjust = async (id: string, account: string, occurredOn: string, amount: number) => {
    const exists = rows.some((row) => row.id === id)
    // Nothing can be worth zero in the ledger: then an entry that moves nothing stays.
    const [debit, credit] = amount === 0 ? [equity, equity] : amount > 0 ? [account, equity] : [equity, account]
    const entry = (side: 'DEBIT' | 'CREDIT', accountId: string): ManualJournalEntryInputDto => ({ id: globalThis.crypto.randomUUID(), accountId, side, amountJpy: Math.abs(amount) || 1 })
    const booking = {
      householdId, occurredOn, postedOn: null, transactionType: 'ADJUSTMENT' as const, payee: localize("開始残高"), description: null,
      attributionKind: 'HOUSEHOLD' as const, attributedMemberId: null, audienceVisibility: 'SHARED' as const, audienceMemberId: null,
      entries: [entry('DEBIT', debit), entry('CREDIT', credit)],
    }
    if (!exists) await client.createManualTransaction({ ...booking, id })
    // New entries always count at first; only an update can take them out of the month's figures.
    await client.updateTransaction({ ...booking, transactionId: id, calculationTarget: false })
  }

  // A bill covers the month before it, so only what was bought since the month of the last bill is still owed.
  const bought = cardMoves.reduce((sum, item) => sum + item.owed, 0)
  const lastBill = bills.at(-1)
  const owedJpy = lastBill ? cardMoves.filter((item) => item.on.slice(0, 7) >= lastBill.occurredOn.slice(0, 7)).reduce((sum, item) => sum + item.owed, 0) : bought
  if (lastBill) await adjust(cardId, card.id, dayBefore(`${bills[0].occurredOn.slice(0, 7)}-01`), bought - bills.reduce((sum, row) => sum + row.amountJpy, 0) - owedJpy)

  if (!PAYPAY.test(card.name)) await client.renameAccount({ householdId, accountId: card.id, name: localize("PayPayカード") })

  // Money in the wallet can never have been below zero, so it started with at least what was missing.
  const byDay = new Map<string, number>()
  for (const item of walletMoves) byDay.set(item.on, (byDay.get(item.on) ?? 0) + item.change)
  let held = 0, lowest = 0
  for (const day of [...byDay.keys()].sort()) { held += byDay.get(day)!; lowest = Math.min(lowest, held) }
  // Written last: this entry says that the card has been separated.
  if (walletMoves.length > 0) await adjust(walletId, wallet.id, dayBefore([...byDay.keys()].sort()[0]), points - lowest)

  return { moved, skipped, owedJpy, walletJpy: held - lowest }
}

/** For new files: sorts them when the card has been separated before, and otherwise changes nothing. */
export async function keepPayPayCardSeparate(client: PayPayCardClient, householdId: string): Promise<boolean> {
  const [rows, accounts] = await Promise.all([loadBooks(client, householdId), client.listAccounts(householdId)])
  const wallet = payPayWallet(accounts)
  if (wallet && (await cardOfBills(rows, accounts, wallet))?.separated) return await separatePayPayCard(client, householdId) !== null
  return false
}
