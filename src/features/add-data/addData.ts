import { localize } from '../../i18n'
import type { AccountDto, ExtractedDocumentDto, PlatformClient, PostingDecisionDto, PreviewCandidateDto, TransactionRowDto } from '../../platform/types'
import { HIGH_CONFIDENCE_CATEGORY_BPS, normalizeMerchant, suggestLocalCategory, type LocalCategorySuggestion } from '../classification/localCategorySuggestion'
import { builtInAdapterVersion, STANDARD_IMPORT_ACCOUNT_REQUIREMENTS } from '../import/importAccountRequirements'
import { mapParsedImportToStartImport } from '../import/importMapper'
import { sha256Text, type ImportPreview } from '../import/importService'
import { applyClassificationRuleToDecision, applyLocalCategorySuggestionToDecision, eligibleClassificationDecision, matchingClassificationRule, suggestedPosting } from '../import/postingDecisions'
import { parseRakutenStatementPdf } from '../import/rakutenStatementPdf'
import { addReceipt, type ReceiptFacts } from './receipts'
import { addSecurities, isSecuritiesFile, type SecuritiesClient } from './securities'
import { markWalletCardBills } from './walletCardBills'
import { withoutKnownTransfers } from './knownTransfers'
import { settleOpeningBalance, statementBalance, type OpeningBalanceClient } from './openingBalance'
import { markRakutenMoney, ownMoneyKey, ownMoneyQuestion, type OwnMoneyQuestion } from './ownMoney'
import { mentionsSecurities, rakutenBroker } from '../import/bankMovements'
import { ensureLoan, settleLoanHistory } from '../loans/loans'
import { parseLoanHistory, type LoanHistory } from '../loans/loanHistory'
import { isOtherExpenseId } from '../simple/quickAdd'

export type AddDataClient = Pick<PlatformClient, 'queryTransactions' | 'listAccounts' | 'createAccount' | 'listClassificationRules' | 'startImport' | 'previewImport' | 'commitImport' | 'rollbackImport' | 'suggestReceiptMatches' | 'confirmReceiptMatch'> & OpeningBalanceClient

/** Who issued the file: the words to look for in account names, and the name of a new account when there is none. */
const ISSUERS: readonly { readonly adapter: RegExp; readonly name: RegExp; readonly newAccount: () => string }[] = [
  { adapter: /^paypay-history/, name: /paypay/i, newAccount: () => 'PayPay' },
  { adapter: /^paypay-card/, name: /paypay/i, newAccount: () => localize("PayPayカード") },
  { adapter: /^rakuten-enavi/, name: /rakuten|楽天/i, newAccount: () => localize("楽天カード") },
  { adapter: /^amazon/, name: /amazon|アマゾン/i, newAccount: () => 'Amazon Mastercard' },
  { adapter: /^smbc/, name: /smbc|三井住友|amazon/i, newAccount: () => localize("三井住友カード") },
  { adapter: /^jcb/, name: /jcb/i, newAccount: () => 'JCB' },
  { adapter: /^aeon/, name: /aeon|イオン/i, newAccount: () => localize("イオンカード") },
  { adapter: /^mizuho/, name: /mizuho|みずほ/i, newAccount: () => localize("みずほ銀行") },
  { adapter: /^resona/, name: /resona|りそな/i, newAccount: () => localize("りそな銀行") },
  { adapter: /^mufg/, name: /mufg|三菱/i, newAccount: () => localize("三菱UFJ銀行") },
  { adapter: /RAKUTEN_BANK$/, name: /rakuten|楽天/i, newAccount: () => localize("楽天銀行") },
  { adapter: /SMBC_BANK$/, name: /smbc|三井住友/i, newAccount: () => localize("三井住友銀行") },
  { adapter: /PAYPAY_BANK$/, name: /paypay/i, newAccount: () => localize("PayPay銀行") },
  // The holdings overview is a Rakuten Securities file too.
  { adapter: /^(?:rakuten-securities|securities-asset)/, name: /rakuten|楽天/i, newAccount: () => localize("楽天証券") },
  { adapter: /^sbi-securities/, name: /sbi/i, newAccount: () => localize("SBI証券") },
  { adapter: /^monex/, name: /monex|マネックス/i, newAccount: () => localize("マネックス証券") },
  { adapter: /^yucho/, name: /yucho|ゆうちょ/i, newAccount: () => localize("ゆうちょ銀行") },
]

/** One reader serves several banks, so what is remembered names the bank as well. */
export function sourceKey(item: Pick<ImportPreview, 'detectedAdapterId' | 'parsed'>): string {
  const institution = item.parsed?.metadata?.institution
  return item.detectedAdapterId === 'common-bank-statement-v1' && typeof institution === 'string' ? `${item.detectedAdapterId}:${institution}` : item.detectedAdapterId ?? ''
}

function requirementOf(source: string): { readonly kind: AccountDto['accountKind']; readonly subtype: AccountDto['accountSubtype'] } | null {
  const adapterId = source.split(':')[0]
  if (adapterId === 'yucho-direct-ledger-v1') return { kind: 'ASSET', subtype: 'BANK' }
  if (isSecuritiesFile(adapterId)) return { kind: 'ASSET', subtype: 'SECURITIES' }
  return STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[adapterId as keyof typeof STANDARD_IMPORT_ACCOUNT_REQUIREMENTS] ?? null
}

export type AccountPick =
  | { readonly kind: 'ACCOUNT'; readonly accountId: string }
  | { readonly kind: 'CREATE'; readonly name: string; readonly accountKind: AccountDto['accountKind']; readonly accountSubtype: AccountDto['accountSubtype'] }
  | { readonly kind: 'ASK'; readonly options: readonly AccountDto[] }
  | { readonly kind: 'UNSUPPORTED' }

/** Finds the account a file belongs to, and only asks when the answer really is open. */
export function pickAccount(adapterId: string, accounts: readonly AccountDto[], rememberedId: string | undefined, taken: ReadonlySet<string> = new Set()): AccountPick {
  const requirement = requirementOf(adapterId)
  if (!requirement) return { kind: 'UNSUPPORTED' }
  const options = accounts.filter((account) => account.accountKind === requirement.kind && account.accountSubtype === requirement.subtype)
  if (options.some((account) => account.id === rememberedId)) return { kind: 'ACCOUNT', accountId: rememberedId! }
  const issuer = ISSUERS.find((item) => item.adapter.test(adapterId))
  const named = issuer ? options.filter((account) => issuer.name.test(account.name)) : []
  if (named.length === 1) return { kind: 'ACCOUNT', accountId: named[0].id }
  if (named.length > 1) return { kind: 'ASK', options: named }
  // An account that carries another company's name cannot be meant.
  // Nor one that already receives another source's files.
  const open = issuer ? options.filter((account) => !taken.has(account.id) && !ISSUERS.some((item) => item.name.test(account.name))) : options
  if (open.length === 1) return { kind: 'ACCOUNT', accountId: open[0].id }
  if (open.length > 1) return { kind: 'ASK', options: open }
  return { kind: 'CREATE', name: issuer?.newAccount() ?? (requirement.subtype === 'SECURITIES' ? localize("証券口座") : localize("銀行口座")), accountKind: requirement.kind, accountSubtype: requirement.subtype }
}

/** A payment filed under a guess, grouped by shop so one answer settles all of them. */
export interface UnsureShop {
  readonly key: string
  readonly name: string
  readonly transactionIds: readonly string[]
  readonly totalJpy: number
  readonly categoryAccountId: string
}

/** The bank's own closing balance, which the ledger was just made to agree with. */
export interface SettledBalance { readonly on: string; readonly amountJpy: number }

export type FileOutcome =
  | { readonly kind: 'ADDED'; readonly runId: string; readonly accountId: string; readonly added: number; readonly alreadyThere: number; readonly unsure: readonly UnsureShop[]; readonly balance?: SettledBalance }
  | { readonly kind: 'KNOWN'; readonly balance?: SettledBalance }
  /** A securities file: holdings on a day, or trades. `skipped` rows were read but cannot be kept. */
  | { readonly kind: 'INVESTMENT'; readonly accountId: string; readonly holdings: number; readonly valueJpy: number | null; readonly trades: number; readonly skipped: number }
  /** The lender's own history of a loan. `NEEDS_BANK`: the money itself has to come from the bank's file first. */
  | { readonly kind: 'LOAN'; readonly on: string; readonly owedJpy: number; readonly interestJpy: number }
  | { readonly kind: 'NEEDS_BANK' }
  | { readonly kind: 'ASK_ACCOUNT'; readonly options: readonly AccountDto[] }
  /** Is this another account of the household? Nothing is booked before the answer. */
  | ({ readonly kind: 'ASK_OWN_MONEY' } & OwnMoneyQuestion)
  | { readonly kind: 'ASK_PASSWORD'; readonly wrong: boolean }
  /** `linked`: the payment was already there, the photo is now its proof. */
  | { readonly kind: 'RECEIPT'; readonly runId: string; readonly merchant: string; readonly occurredOn: string; readonly amountJpy: number; readonly linked: boolean; readonly unsure: readonly UnsureShop[] }
  | { readonly kind: 'ASK_RECEIPT'; readonly merchant: string; readonly occurredOn: string; readonly amountJpy: number | null }
  | { readonly kind: 'UNREADABLE' }
  /** `partly`: it stopped halfway, and trying again goes on from there. Otherwise nothing changed. */
  | { readonly kind: 'FAILED'; readonly partly?: boolean }

export interface DocumentReader {
  /** Reads the text of a photo on this device. */
  readonly image: (bytes: Uint8Array, mediaType: string) => Promise<ExtractedDocumentDto>
  readonly extract: (bytes: Uint8Array, password?: string) => Promise<{ readonly status: 'SUCCESS'; readonly document: ExtractedDocumentDto } | { readonly status: 'PASSWORD_REQUIRED' | 'PASSWORD_INVALID' | 'PASSWORD_UNSUPPORTED' }>
  /** Reads a scanned PDF page by page; null when it is too long or cannot be drawn. */
  readonly ocr: (bytes: Uint8Array, password?: string) => Promise<ExtractedDocumentDto | null>
}

export interface AddFileContext {
  readonly householdId: string
  readonly client: AddDataClient
  readonly pdf: DocumentReader
  readonly securities?: SecuritiesClient
  /** Past payments, the best evidence of where a shop belongs. */
  readonly history: readonly TransactionRowDto[]
  readonly remembered: Readonly<Record<string, string>>
  readonly remember: (adapterId: string, accountId: string) => void
  readonly accountId?: string
  readonly password?: string
  readonly ownMoney?: { readonly name: string; readonly own: boolean | 'BROKER' | 'LOAN' }
  /** What the user read off a receipt the app could not read. */
  readonly receipt?: ReceiptFacts
}

/** Same day, same amount, same shop is the same payment; anything weaker is kept, because dropping a real payment is the worse mistake. */
function duplicateResolution(candidate: PreviewCandidateDto): PostingDecisionDto['duplicateResolution'] {
  const match = candidate.duplicateMatch
  if (!match) return undefined
  if (match.decision !== 'UNRESOLVED') return match.decision
  return match.confidence === 'LIKELY' && match.matchedTransactionId ? 'LINK' : 'KEEP_BOTH'
}

export interface Decided { readonly decision: PostingDecisionDto; readonly unsure: boolean }

/** Books one line of a statement: a rule of the household first, then the shop's own past, then what the shop sells. */
export function decideCandidates(candidates: readonly PreviewCandidateDto[], accounts: readonly AccountDto[], householdId: string, rules: Awaited<ReturnType<AddDataClient['listClassificationRules']>>, history: readonly TransactionRowDto[]): readonly Decided[] {
  const targets = accounts.filter((account) => !isOtherExpenseId(account.id))
  const targetIds = new Set(targets.map((account) => account.id))
  const sorted = history.filter((row) => row.categoryAccountId !== null && targetIds.has(row.categoryAccountId))
  const known = new Map<string, LocalCategorySuggestion | null>()
  return candidates.map((candidate) => {
    const base = suggestedPosting(candidate, accounts, householdId)
    const posting = { ...base, duplicateResolution: duplicateResolution(candidate) }
    if (!eligibleClassificationDecision(posting, accounts)) return { decision: posting, unsure: false }
    const rule = matchingClassificationRule(rules, candidate.merchantRaw, candidate.descriptionRaw)
    const ruled = rule && applyClassificationRuleToDecision(posting, rule, accounts)
    if (ruled) return { decision: ruled, unsure: false }
    const key = normalizeMerchant(candidate.merchantRaw?.trim() || candidate.descriptionRaw)
    let suggestion = known.get(key)
    if (suggestion === undefined) {
      suggestion = suggestLocalCategory({ merchant: candidate.merchantRaw, description: candidate.descriptionRaw, transactionType: posting.transactionType }, sorted, targets)
      known.set(key, suggestion)
    }
    const suggested = suggestion && applyLocalCategorySuggestionToDecision(posting, suggestion, accounts)
    return suggested
      ? { decision: suggested, unsure: suggestion!.source === 'KEYWORD' && suggestion!.confidenceBps < HIGH_CONFIDENCE_CATEGORY_BPS }
      : { decision: posting, unsure: true }
  })
}

export function groupUnsure(decided: readonly Decided[], accounts: readonly AccountDto[]): readonly UnsureShop[] {
  const expenses = new Set(accounts.filter((account) => account.accountKind === 'EXPENSE').map((account) => account.id))
  const shops = new Map<string, { name: string; ids: string[]; total: number; categoryAccountId: string }>()
  for (const { decision, unsure } of decided) {
    if (!unsure || decision.duplicateResolution === 'LINK' || decision.duplicateResolution === 'EXCLUDE') continue
    const name = decision.payee?.trim() || decision.description?.trim() || ''
    const entry = decision.entries.find((item) => expenses.has(item.accountId))
    const key = normalizeMerchant(name)
    if (!key || !entry) continue
    const shop = shops.get(key) ?? { name, ids: [], total: 0, categoryAccountId: entry.accountId }
    shop.ids.push(decision.transactionId)
    shop.total += decision.transactionType === 'REFUND' ? -entry.amountJpy : entry.amountJpy
    shops.set(key, shop)
  }
  return mergeUnsure([...shops].map(([key, shop]) => ({ key, name: shop.name, transactionIds: shop.ids, totalJpy: shop.total, categoryAccountId: shop.categoryAccountId })))
}

/** Joins the open questions of several files, most money first. */
export function mergeUnsure(shops: readonly UnsureShop[]): readonly UnsureShop[] {
  const merged = new Map<string, UnsureShop>()
  for (const shop of shops) {
    const same = merged.get(shop.key)
    merged.set(shop.key, same ? { ...same, transactionIds: [...same.transactionIds, ...shop.transactionIds], totalJpy: same.totalJpy + shop.totalJpy } : shop)
  }
  return [...merged.values()].sort((left, right) => right.totalJpy - left.totalJpy)
}

async function addLoan(history: LoanHistory, { client, householdId, remember }: AddFileContext): Promise<FileOutcome> {
  let result: Awaited<ReturnType<typeof settleLoanHistory>>
  try { result = await settleLoanHistory(client, householdId, history) } catch { return { kind: 'FAILED', partly: true } }
  if (!result) return { kind: 'NEEDS_BANK' }
  // Later bank files need not ask what lines from the lender are.
  remember(ownMoneyKey(localize("楽天銀行")), result.loan)
  return { kind: 'LOAN', on: result.on, owedJpy: result.owedJpy, interestJpy: result.interestJpy }
}

/** PDFs carry no table: only a card bill the app knows how to read becomes a statement. */
async function readPdf(item: ImportPreview, context: AddFileContext): Promise<ImportPreview | FileOutcome> {
  const attempt = await context.pdf.extract(item.fileBytes!, context.password)
  if (attempt.status === 'PASSWORD_UNSUPPORTED') return { kind: 'UNREADABLE' }
  if (attempt.status !== 'SUCCESS') return { kind: 'ASK_PASSWORD', wrong: attempt.status === 'PASSWORD_INVALID' }
  // The text may be complete although a page looks empty to the reader; the history checks its own sums.
  const embedded = parseLoanHistory(attempt.document)
  if (embedded) return addLoan(embedded, context)
  const document = attempt.document.issues.includes('OCR_REQUIRED') ? await context.pdf.ocr(item.fileBytes!, context.password) : attempt.document
  const loan = document && parseLoanHistory(document)
  if (loan) return addLoan(loan, context)
  const statement = document && parseRakutenStatementPdf(document)
  if (!statement || statement.parsed.issues.some((issue) => issue.severity === 'error')) return { kind: 'UNREADABLE' }
  return { ...item, status: 'ready', detectedAdapterId: statement.parsed.adapterId, parsed: statement.parsed }
}

/** Takes one file from bytes to booked payments. Whatever fails leaves nothing behind. */
export async function addFile(source: ImportPreview, context: AddFileContext): Promise<FileOutcome> {
  const { client, householdId } = context
  if (!source.fileBytes) return { kind: 'UNREADABLE' }
  if (source.mediaType?.startsWith('image/')) return addReceipt(source, context)
  let openRun: string | null = null
  try {
    let item = source
    if (item.status === 'extractable') {
      const read = await readPdf(item, context)
      if ('kind' in read) return read
      item = read
    }
    if (item.status !== 'ready' || !item.parsed || !item.detectedAdapterId) return { kind: 'UNREADABLE' }
    const adapterId = item.detectedAdapterId
    const key = sourceKey(item)
    let accounts = await client.listAccounts(householdId)
    const create = async (pick: Extract<AccountPick, { kind: 'CREATE' }>) => {
      const id = globalThis.crypto.randomUUID()
      await client.createAccount({ id, householdId, name: pick.name, accountKind: pick.accountKind, accountSubtype: pick.accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' })
      accounts = await client.listAccounts(householdId)
      return id
    }
    let accountId = context.accountId
    if (!accountId) {
      const pick = pickAccount(key, accounts, context.remembered[key], new Set(Object.values(context.remembered)))
      if (pick.kind === 'UNSUPPORTED') return { kind: 'UNREADABLE' }
      if (pick.kind === 'ASK') return { kind: 'ASK_ACCOUNT', options: pick.options }
      if (pick.kind === 'CREATE') {
        accountId = await create(pick)
      } else accountId = pick.accountId
    }
    if (isSecuritiesFile(adapterId)) {
      if (!context.securities) return { kind: 'UNREADABLE' }
      const outcome = await addSecurities(item, source.fileBytes, accountId, householdId, client, context.securities)
      if (outcome.kind === 'INVESTMENT') context.remember(key, accountId)
      return outcome
    }
    const mapping = await mapParsedImportToStartImport({
      file: {
        householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename, mediaType: item.mediaType ?? 'text/csv',
        byteSize: source.fileBytes.byteLength, sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, accountId, adapterVersion: builtInAdapterVersion(adapterId),
      },
      detectedAdapterId: adapterId, parsed: item.parsed,
    }, { next: () => globalThis.crypto.randomUUID() }, sha256Text)
    if (mapping.issues.some((issue) => issue.severity === 'error') || mapping.request.candidates.length === 0) return { kind: 'UNREADABLE' }
    // Money moved to the securities account is no spending; the statement itself proves that there is one.
    if (adapterId.includes('bank') && !accounts.some((account) => account.accountSubtype === 'SECURITIES') && mapping.request.candidates.some((candidate) => mentionsSecurities(candidate.merchantRaw ?? ''))) {
      const pick = pickAccount(mapping.request.candidates.some((candidate) => mentionsSecurities(candidate.merchantRaw ?? '') && /楽天|ラクテン/.test((candidate.merchantRaw ?? '').normalize('NFKC'))) ? 'rakuten-securities-trade-history-v2' : 'japanese-brokerage-transactions-v1', accounts, undefined)
      if (pick.kind === 'CREATE') await create(pick)
    }
    const answers = { ...context.remembered }
    if (accounts.find((account) => account.id === accountId)?.accountSubtype === 'BANK') {
      // An answer that points to an account that is gone is no answer any more.
      const settled = new Set(Object.keys(answers).filter((item) => answers[item] === 'NO' || accounts.some((account) => account.id === answers[item])))
      if (context.ownMoney) {
        const { name, own } = context.ownMoney
        const there = accounts.find((account) => account.accountSubtype === 'BANK' && account.name === name)
        answers[ownMoneyKey(name)] = own === 'LOAN' ? (await ensureLoan(client, householdId)).id : own === 'BROKER' ? rakutenBroker(accounts)?.id ?? await create({ kind: 'CREATE', name: localize("楽天証券"), accountKind: 'ASSET', accountSubtype: 'SECURITIES' })
          : own ? there?.id ?? await create({ kind: 'CREATE', name, accountKind: 'ASSET', accountSubtype: 'BANK' }) : 'NO'
        if (own === 'LOAN') accounts = await client.listAccounts(householdId)
        context.remember(ownMoneyKey(name), answers[ownMoneyKey(name)])
        settled.add(ownMoneyKey(name))
      }
      const question = ownMoneyQuestion(mapping.request.candidates, accounts, settled)
      if (question) {
        // The next try must find the same account again, whatever accounts the answers add.
        context.remember(key, accountId)
        return { kind: 'ASK_OWN_MONEY', ...question }
      }
    }
    // The lines are the point; without a starting balance the file is still booked.
    const settle = async (): Promise<{ readonly balance?: SettledBalance }> => {
      if (accounts.find((account) => account.id === accountId)?.accountSubtype !== 'BANK') return {}
      const statement = statementBalance(item.parsed!.records)
      const changed = statement !== null && await settleOpeningBalance(client, householdId, accountId!, statement, accounts).catch(() => false)
      return changed ? { balance: { on: statement.to, amountJpy: statement.closingJpy } } : {}
    }
    const marked = markRakutenMoney(markWalletCardBills(mapping.request.candidates, accounts, context.history), accounts, answers)
    const candidates = withoutKnownTransfers(marked, accounts, householdId, context.history)
    if (candidates.length === 0) return { kind: 'KNOWN', ...await settle() }

    const started = await client.startImport({ ...mapping.request, candidates }, source.fileBytes)
    if (started.status === 'POSTED') return { kind: 'KNOWN', ...await settle() }
    // A file left waiting by the old review screen stays there if this attempt fails.
    if (!started.reusedExisting) openRun = started.runId
    const [preview, rules] = await Promise.all([client.previewImport(started.runId), client.listClassificationRules(householdId)])
    const open = preview.candidates.filter((candidate) => candidate.reviewStatus === 'PENDING' || candidate.reviewStatus === 'READY')
    const decided = decideCandidates(open, accounts, householdId, rules, context.history)
    const result = await client.commitImport(started.runId, decided.map((item) => item.decision), preview.expectedConnectorBinding)
    openRun = null
    context.remember(key, accountId)
    return {
      kind: 'ADDED', runId: started.runId, accountId, added: result.postedCount,
      alreadyThere: Math.max(0, mapping.request.candidates.length - result.postedCount),
      unsure: result.postedCount === 0 ? [] : groupUnsure(decided, accounts),
      ...await settle(),
    }
  } catch {
    if (openRun) await client.rollbackImport(openRun).catch(() => undefined)
    return { kind: 'FAILED' }
  }
}
