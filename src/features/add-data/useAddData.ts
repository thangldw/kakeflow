import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PlatformClient, RecentImportDto, TransactionRowDto, WatchedFolderDto } from '../../platform/types'
import { previewImportFiles, type ImportPreview } from '../import/importService'
import { loadRememberedImportAccounts, rememberImportAccount } from '../import/rememberedImportAccounts'
import { loadAllRows } from '../tidy/tidyMerchants'
import { addFile, type AddDataClient, type AddFileContext, type DocumentReader, type FileOutcome } from './addData'
import { EMPTY_ADD_DATA, outcomeOf, type AddDataState, type FileRow } from './addDataState'
import { securitiesPlatform } from './securities'
import { readablePhoto } from './photo'
import { keepPayPayCardSeparate, type PayPayCardClient } from '../paypay/payPayCard'
import { settleCardDebt, type CardBillsClient } from '../card-bills/cardBills'

export type UseAddDataClient = AddDataClient & PayPayCardClient & CardBillsClient & Pick<PlatformClient, 'queryTransactions' | 'undoImport' | 'listRecentImports' | 'listWatchedFolders' | 'scanWatchedFolder' | 'readWatchedFile' | 'listWatchedFileInbox' | 'ignoreWatchedFileInboxItem' | 'selectIcloudFolder' | 'selectWatchedFolder'>

/** Marks the folder whose pictures are receipts. A stored value, never translated. */
export const RECEIPT_FOLDER_LABEL = 'レシート Inbox'
const FOLDER_INTERVAL_MS = 60_000

type Answer = Pick<AddFileContext, 'accountId' | 'password' | 'receipt' | 'ownMoney'>
interface Job extends Answer { readonly id: string; readonly source: ImportPreview }

export interface AddData {
  readonly state: AddDataState
  readonly rows: readonly FileRow[]
  readonly reading: boolean
  readonly recent: readonly RecentImportDto[]
  readonly receiptFolder: WatchedFolderDto | null
  readonly take: (files: FileList | readonly File[]) => Promise<void>
  readonly answer: (row: FileRow, answer?: Answer) => void
  readonly settle: (shopKey: string) => void
  readonly undo: (runId: string, rowId?: string) => Promise<void>
  readonly refreshRecent: () => Promise<void>
  readonly chooseReceiptFolder: (icloud: boolean) => Promise<void>
}

/** Lives in the shell, not on the page: files keep being booked, and photos keep arriving from the phone, whatever is on screen. */
export function useAddData({ householdId, client, pdf, onChanged }: { readonly householdId: string | null; readonly client: UseAddDataClient; readonly pdf: DocumentReader; readonly onChanged: () => void }): AddData {
  const [state, setState] = useState<AddDataState>(EMPTY_ADD_DATA)
  const [reading, setReading] = useState(false)
  const [recent, setRecent] = useState<readonly RecentImportDto[]>([])
  const [receiptFolder, setReceiptFolder] = useState<WatchedFolderDto | null>(null)
  // Files are booked strictly one after another: two at once could miss each other's duplicates.
  const queue = useRef<Promise<void>>(Promise.resolve())
  const household = useRef(householdId)
  household.current = householdId

  const refreshRecent = useCallback(async () => {
    if (!householdId) { setRecent([]); return }
    try { const next = await client.listRecentImports(householdId); if (household.current === householdId) setRecent(next) } catch { /* the list is a convenience */ }
  }, [client, householdId])

  const patch = useCallback((id: string, next: FileRow['state']) => setState((current) => ({ ...current, rows: current.rows.map((row) => row.id === id ? { ...row, state: next } : row) })), [])

  const book = useCallback(async (given: readonly Job[]): Promise<readonly FileOutcome[]> => {
    // A loan's history is compared with the bank's lines, so a bank file dropped together with it goes first.
    const isPdf = (job: Job) => job.source.mediaType === 'application/pdf'
    const jobs = [...given.filter((job) => !isPdf(job)), ...given.filter(isPdf)]
    if (!householdId) return []
    const outcomes: FileOutcome[] = []
    jobs.forEach((job) => patch(job.id, 'WAITING'))
    const work = queue.current.then(async () => {
      let history: readonly TransactionRowDto[]
      // Without the past the app could book a transfer a second time, so it books nothing and offers another try.
      try {
        // Card bills only show in the cash view; without them a bank file that overlaps would pay a card twice.
        const [ledger, cash] = await Promise.all([loadAllRows(client.queryTransactions, householdId), loadAllRows(client.queryTransactions, householdId, {}, 'CASH')])
        history = [...ledger, ...cash.filter((row) => row.transactionType === 'CARD_PAYMENT')]
      } catch { jobs.forEach((job) => patch(job.id, { kind: 'FAILED' })); return }
      let changed = false
      for (const { id, source, ...answer } of jobs) {
        patch(id, 'WORKING')
        const outcome = await addFile(source, {
          householdId, client, pdf, securities: securitiesPlatform, history, ...answer,
          remembered: loadRememberedImportAccounts(householdId),
          remember: (adapterId, accountId) => rememberImportAccount(householdId, adapterId, accountId),
        })
        patch(id, outcome)
        outcomes.push(outcome)
        changed ||= ['ADDED', 'RECEIPT', 'INVESTMENT', 'LOAN'].includes(outcome.kind) || (outcome.kind === 'KNOWN' && outcome.balance !== undefined)
      }
      // A file dropped again is also a way to have this put right.
      // New payments from PayPay's history, or older bills from the bank, belong with the card once it is separate.
      const aboutPayPay = jobs.some((job, index) => ['ADDED', 'KNOWN'].includes(outcomes[index]?.kind ?? '') && /^paypay-history|bank/.test(job.source.detectedAdapterId ?? ''))
      if (aboutPayPay && await keepPayPayCardSeparate(client, householdId).catch(() => false)) changed = true
      // What a card still owes follows from its statements and the bills at the bank.
      const aboutCards = jobs.some((job, index) => ['ADDED', 'KNOWN'].includes(outcomes[index]?.kind ?? '') && !/^paypay-history/.test(job.source.detectedAdapterId ?? ''))
      if (aboutCards && await settleCardDebt(client, householdId).catch(() => false)) changed = true
      if (changed) onChanged()
      await refreshRecent()
    }).catch(() => undefined)
    queue.current = work
    await work
    return outcomes
  }, [client, householdId, onChanged, patch, pdf, refreshRecent])

  /** Reads the files and puts them on the list. `fresh` starts a new list, keeping what still waits for an answer. */
  const enlist = useCallback(async (files: readonly File[], fresh: boolean): Promise<readonly Job[]> => {
    if (!householdId) return []
    const photos: File[] = []
    for (const file of files) photos.push(await readablePhoto(file))
    const jobs = (await previewImportFiles(photos)).map((source) => ({ id: globalThis.crypto.randomUUID(), source }))
    const open = (row: FileRow) => row.state === 'WAITING' || row.state === 'WORKING' || (outcomeOf(row)?.kind ?? '').startsWith('ASK_')
    setState((current) => ({
      settled: fresh ? [] : current.settled,
      rows: [...jobs.map((job): FileRow => ({ ...job, householdId, state: 'WAITING' })), ...fresh ? current.rows.filter(open) : current.rows],
    }))
    return jobs
  }, [householdId])

  const take = useCallback(async (files: FileList | readonly File[]) => {
    if (files.length === 0) return
    setReading(true)
    try { void book(await enlist(Array.from(files), true)) } finally { setReading(false) }
  }, [book, enlist])

  const undo = useCallback(async (runId: string, rowId?: string) => {
    const before = state.rows.find((row) => row.id === rowId)?.state
    if (rowId) patch(rowId, 'UNDOING')
    try {
      await client.undoImport(runId)
      if (rowId) patch(rowId, 'UNDONE')
      onChanged()
    } catch (error) {
      if (rowId && before) patch(rowId, before)
      throw error
    } finally { await refreshRecent() }
  }, [client, onChanged, patch, refreshRecent, state.rows])

  // Photos the phone put into the receipt folder.
  const collecting = useRef(false)
  const seen = useRef(new Set<string>())
  const collect = useCallback(async (folder: WatchedFolderDto) => {
    if (!householdId || collecting.current) return
    collecting.current = true
    try {
      await client.scanWatchedFolder(householdId, folder.id)
      const waiting = (await client.listWatchedFileInbox(householdId, undefined, 200))
        .filter((item) => item.watchedFolderId === folder.id && !['STAGED', 'IGNORED', 'REMOVED'].includes(item.state) && !seen.current.has(item.id))
      for (const item of waiting) {
        let loaded
        // Not downloaded from iCloud yet: the next round tries again.
        try { loaded = await client.readWatchedFile(householdId, folder.id, item.relativePath) } catch { continue }
        seen.current.add(item.id)
        const [job] = await enlist([new File([new Uint8Array(loaded.fileBytes)], loaded.fileName, { type: loaded.mediaType, lastModified: loaded.modifiedUnixMs ?? Date.now() })], false)
        if (!job) continue
        const [outcome] = await book([job])
        // Done with it for good, unless it still needs an answer: then it comes back after a restart.
        if (outcome && ['ADDED', 'RECEIPT', 'KNOWN', 'INVESTMENT', 'LOAN'].includes(outcome.kind)) await client.ignoreWatchedFileInboxItem(householdId, item.id).catch(() => undefined)
      }
    } catch { /* folder missing or offline: the next round tries again */ }
    finally { collecting.current = false }
  }, [book, client, enlist, householdId])

  useEffect(() => {
    void refreshRecent()
    setReceiptFolder(null)
    if (!householdId) return
    let active = true
    client.listWatchedFolders(householdId).then((folders) => { if (active) setReceiptFolder(folders.find((folder) => folder.label === RECEIPT_FOLDER_LABEL && folder.isEnabled) ?? null) }, () => undefined)
    return () => { active = false }
  }, [client, householdId, refreshRecent])

  useEffect(() => {
    if (!receiptFolder) return
    void collect(receiptFolder)
    const timer = globalThis.setInterval(() => void collect(receiptFolder), FOLDER_INTERVAL_MS)
    return () => globalThis.clearInterval(timer)
  }, [collect, receiptFolder])

  const chooseReceiptFolder = useCallback(async (icloud: boolean) => {
    if (!householdId) return
    const folder = await (icloud ? client.selectIcloudFolder : client.selectWatchedFolder)(householdId, RECEIPT_FOLDER_LABEL)
    if (folder) setReceiptFolder(folder)
  }, [client, householdId])

  const answer = useCallback((row: FileRow, given: Answer = {}) => {
    // Several months of one bank ask the same thing; one answer is enough.
    const same = state.rows.filter((other) => other.id !== row.id && other.householdId === row.householdId && given.ownMoney && outcomeOf(other)?.kind === 'ASK_OWN_MONEY' && (outcomeOf(other) as { name?: string }).name === given.ownMoney.name)
    void book([row, ...same].map(({ id, source }) => ({ id, source, ...given })))
  }, [book, state.rows])
  const settle = useCallback((key: string) => setState((current) => ({ ...current, settled: [...current.settled, key] })), [])
  const rows = useMemo(() => state.rows.filter((row) => row.householdId === householdId), [householdId, state.rows])
  return { state, rows, reading, recent, receiptFolder, take, answer, settle, undo, refreshRecent, chooseReceiptFolder }
}
