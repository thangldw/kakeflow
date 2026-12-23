import { CheckCircle2, CircleHelp, Clock3, FileText, FileWarning, Receipt, Undo2, Upload } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, PlatformClient, RecentImportDto, TransactionRowDto } from '../../platform/types'
import { previewImportFiles, type ImportPreview } from '../import/importService'
import { loadRememberedImportAccounts, rememberImportAccount } from '../import/rememberedImportAccounts'
import { IconTile } from '../simple/categoryLook'
import { isOtherExpenseId } from '../simple/quickAdd'
import { loadAllRows } from '../tidy/tidyMerchants'
import { changeTransactions } from '../transactions/ledgerEdits'
import { addFile, mergeUnsure, type AddDataClient, type PdfReader, type UnsureShop } from './addData'
import { openQuestions, outcomeOf, type AddDataState, type FileRow } from './addDataState'
import './addData.css'

export type AddDataPageClient = AddDataClient & Pick<PlatformClient, 'queryTransactions' | 'undoImport' | 'listRecentImports' | 'getTransactionDetail' | 'updateTransaction' | 'createClassificationRule'>

export interface AddDataPageProps {
  readonly householdId: string
  readonly client: AddDataPageClient
  readonly pdf: PdfReader
  readonly accounts: readonly AccountDto[]
  readonly state: AddDataState
  readonly setState: Dispatch<SetStateAction<AddDataState>>
  /** Files the old review screen left unfinished. */
  readonly waitingFiles: number
  readonly onChanged: () => void
  readonly onOpenDetailed: (files: readonly ImportPreview[]) => void
  readonly onOpenConnectors: () => void
  readonly onOpenReceipts: () => void
  readonly onOpenTransactions: () => void
  readonly onOpenTidy: () => void
}

const ACCEPT = '.csv,.tsv,.xlsx,.pdf,.png,.jpg,.jpeg,.zip,.eml,.ofx,.qfx,.qif'
const yen = (value: number) => `¥${Math.round(value).toLocaleString('ja-JP')}`

/** Files are booked strictly one after another, across visits to the page too: two at once could miss each other's duplicates. */
let queue: Promise<void> = Promise.resolve()

/** Drop the files and they are in the books. Everything that can be answered without the user is. */
export function AddDataPage(props: AddDataPageProps) {
  const { householdId, client, pdf, accounts, state, setState, waitingFiles, onChanged, onOpenDetailed, onOpenConnectors, onOpenReceipts, onOpenTransactions, onOpenTidy } = props
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [over, setOver] = useState(false)
  const [recent, setRecent] = useState<readonly RecentImportDto[]>([])
  const [problem, setProblem] = useState('')

  const rows = state.rows.filter((row) => row.householdId === householdId)
  const loadRecent = useCallback(() => client.listRecentImports(householdId).then(setRecent, () => undefined), [client, householdId])
  useEffect(() => { void loadRecent() }, [loadRecent])

  const patch = useCallback((id: string, next: FileRow['state']) => setState((current) => ({ ...current, rows: current.rows.map((row) => row.id === id ? { ...row, state: next } : row) })), [setState])

  const book = useCallback((batch: readonly { readonly id: string; readonly source: ImportPreview; readonly accountId?: string; readonly password?: string }[]) => {
    batch.forEach((row) => patch(row.id, 'WAITING'))
    queue = queue.then(async () => {
      let history: readonly TransactionRowDto[] = []
      // Without the past the app still books the file; it only guesses less well.
      try { history = await loadAllRows(client.queryTransactions, householdId) } catch { /* keep going */ }
      let changed = false
      for (const row of batch) {
        patch(row.id, 'WORKING')
        const outcome = await addFile(row.source, {
          householdId, client, pdf, history, accountId: row.accountId, password: row.password,
          remembered: loadRememberedImportAccounts(householdId),
          remember: (adapterId, accountId) => rememberImportAccount(householdId, adapterId, accountId),
        })
        patch(row.id, outcome)
        changed ||= outcome.kind === 'ADDED'
      }
      if (changed) onChanged()
      await loadRecent()
    }).catch(() => undefined)
  }, [client, householdId, loadRecent, onChanged, patch, pdf])

  const take = async (files: FileList | readonly File[]) => {
    if (files.length === 0) return
    setProblem('')
    setReading(true)
    try {
      const batch = (await previewImportFiles(files)).map((source) => ({ id: globalThis.crypto.randomUUID(), source }))
      setState((current) => ({
        settled: [],
        // A new batch starts a clean list; only files still waiting for something stay.
        rows: [...batch.map((row): FileRow => ({ ...row, householdId, state: 'WAITING' })), ...current.rows.filter((row) => row.state === 'WAITING' || row.state === 'WORKING' || outcomeOf(row)?.kind === 'ASK_ACCOUNT' || outcomeOf(row)?.kind === 'ASK_PASSWORD')],
      }))
      book(batch)
    } catch { setProblem(localize("ファイルを読み取れませんでした。もう一度お試しください。")) }
    finally { setReading(false) }
  }

  const undo = async (runId: string, rowId?: string) => {
    setProblem('')
    const before = state.rows.find((row) => row.id === rowId)?.state
    if (rowId) patch(rowId, 'UNDOING')
    try {
      await client.undoImport(runId)
      if (rowId) patch(rowId, 'UNDONE')
      onChanged()
    } catch {
      if (rowId && before) patch(rowId, before)
      setProblem(localize("取り消せませんでした。このファイルの支払いが、確定済みのカード引き落としに使われている可能性があります。"))
    }
    await loadRecent()
  }

  const shops = useMemo(() => mergeUnsure(state.rows.filter((row) => row.householdId === householdId).flatMap((row) => { const outcome = outcomeOf(row); return outcome?.kind === 'ADDED' ? outcome.unsure : [] })), [householdId, state.rows])
  const questions = openQuestions(shops, state.settled)
  const guessed = shops.length - questions.length - state.settled.length
  const settle = (key: string) => setState((current) => ({ ...current, settled: [...current.settled, key] }))
  const answer = async (shop: UnsureShop, categoryAccountId: string) => {
    const categoryAccount = accounts.find((account) => account.id === categoryAccountId)
    if (!categoryAccount) return
    setProblem('')
    try {
      // The rule comes first: even if a payment refuses the change, the next file gets it right.
      await client.createClassificationRule({ id: globalThis.crypto.randomUUID(), householdId, name: shop.name, priority: 100, isEnabled: true, merchantContains: shop.name, descriptionContains: null, categoryAccountId, labels: [], tags: [] })
      const result = categoryAccountId === shop.categoryAccountId ? { skipped: 0 } : await changeTransactions(client, householdId, shop.transactionIds, { categoryAccount })
      settle(shop.key)
      if (result.skipped > 0) setProblem(localize("一部の支払いは変更できませんでした。取引の画面で確認してください。"))
      onChanged()
    } catch { setProblem(localize("変更できませんでした。もう一度お試しください。")) }
  }

  const working = reading || rows.some((row) => row.state === 'WAITING' || row.state === 'WORKING')
  const added = rows.reduce((sum, row) => { const outcome = outcomeOf(row); return sum + (outcome?.kind === 'ADDED' ? outcome.added : 0) }, 0)
  const shown = new Set(rows.flatMap((row) => { const outcome = outcomeOf(row); return outcome?.kind === 'ADDED' ? [outcome.runId] : [] }))
  const earlier = recent.filter((run) => !shown.has(run.runId))

  return <div className="simple-page add-data">
    <header className="add-data-head"><h1>{localize("データを追加")}</h1><p>{localize("ファイルを置くだけ。口座も分類も重複の確認も、アプリが済ませます。")}</p></header>
    <input ref={input} className="visually-hidden" type="file" multiple accept={ACCEPT} aria-label={localize("明細ファイルを選ぶ")} onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void take(files) }} />
    <button type="button" className={`add-data-drop${over ? ' is-over' : ''}`} disabled={reading} onClick={() => input.current?.click()}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(event) => { event.preventDefault(); setOver(false); void take(event.dataTransfer.files) }}>
      <IconTile icon={Upload} tone="blue" />
      <strong>{localize("明細ファイルをここに置く")}</strong>
      <small>{localize("カード・PayPay・銀行のCSVやPDF。まとめて選べます。")}</small>
    </button>
    {problem && <p className="add-data-problem" role="alert">{problem}</p>}

    {rows.length > 0 && <section className="simple-card" aria-label={localize("今回のファイル")}>
      <div className="add-data-result" role="status">
        <h2>{working ? localize("取り込んでいます…") : added > 0 ? `${added.toLocaleString('ja-JP')}${localize("件を追加しました")}` : localize("新しく追加した支払いはありません")}</h2>
        {!working && added > 0 && <button type="button" className="secondary-btn" onClick={onOpenTransactions}>{localize("取引を見る")}</button>}
      </div>
      <ul className="add-data-files">{rows.map((row) => <FileLine key={row.id} row={row} accounts={accounts}
        onUndo={(runId) => void undo(runId, row.id)}
        onAccount={(accountId) => book([{ id: row.id, source: row.source, accountId }])}
        onPassword={(password) => book([{ id: row.id, source: row.source, password }])}
        onRetry={() => book([{ id: row.id, source: row.source }])}
        onOpenDetailed={() => onOpenDetailed([row.source])} onOpenReceipts={onOpenReceipts} />)}</ul>
    </section>}

    {!working && questions.length > 0 && <section className="simple-card" aria-label={localize("確認したいお店")}>
      <h2>{localize("これは何の支払いですか？")}</h2>
      <p className="add-data-note">{localize("一度選べば、次からは自動で分類します。")}</p>
      <ul className="add-data-files">{questions.map((shop) => <Question key={shop.key} shop={shop} accounts={accounts} onAnswer={(categoryAccountId) => answer(shop, categoryAccountId)} onSkip={() => settle(shop.key)} />)}</ul>
    </section>}
    {!working && guessed > 0 && <p className="add-data-note">{localize("金額の小さいお店はアプリの推測で分類しました。")} ({guessed}) <button type="button" className="text-btn" onClick={onOpenTidy}>{localize("お店を分類する")}</button></p>}

    {waitingFiles > 0 && <section className="simple-card add-data-line">
      <IconTile icon={Clock3} tone="mustard" />
      <div><strong>{localize("前に確認の途中で止まったファイルがあります")} ({waitingFiles})</strong><small>{localize("もう一度ここに置けば、自動で取り込みます。")}</small></div>
      <button type="button" className="secondary-btn" onClick={() => onOpenDetailed([])}>{localize("見る")}</button>
    </section>}

    {earlier.length > 0 && <details className="simple-card add-data-recent">
      <summary>{localize("これまでに取り込んだファイル")} ({earlier.length})</summary>
      <ul className="add-data-files">{earlier.map((run) => <li key={run.runId} className="add-data-line">
        <IconTile icon={FileText} tone="slate" />
        <div><strong>{run.originalFilename}</strong><small>{run.completedAt ? `${run.completedAt.slice(0, 10)} · ` : ''}{run.postedCount.toLocaleString('ja-JP')}{localize("件")}</small></div>
        <UndoButton count={run.postedCount} name={run.originalFilename} onUndo={() => void undo(run.runId)} />
      </li>)}</ul>
    </details>}

    <p className="add-data-note add-data-more">
      <button type="button" className="text-btn" onClick={onOpenReceipts}>{localize("レシートを撮って追加")}</button>
      <button type="button" className="text-btn" onClick={() => onOpenDetailed([])}>{localize("一件ずつ確認して取り込む")}</button>
      <button type="button" className="text-btn" onClick={onOpenConnectors}>{localize("フォルダーやメールから自動で受け取る")}</button>
    </p>
  </div>
}

function UndoButton({ count, name, onUndo }: { readonly count: number; readonly name: string; readonly onUndo: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <button type="button" className="text-btn" aria-label={`${localize("追加を取り消す")}: ${name}`} onClick={() => setAsking(true)}><Undo2 size={15} /> {localize("追加を取り消す")}</button>
  return <span className="add-data-confirm" role="group" aria-label={localize("取り消しの確認")}>
    <small>{localize("このファイルで追加した支払いを消しますか？")} ({count.toLocaleString('ja-JP')})</small>
    <button type="button" className="secondary-btn" onClick={() => { setAsking(false); onUndo() }}>{localize("消す")}</button>
    <button type="button" className="text-btn" onClick={() => setAsking(false)}>{localize("やめる")}</button>
  </span>
}

function FileLine({ row, accounts, onUndo, onAccount, onPassword, onRetry, onOpenDetailed, onOpenReceipts }: { readonly row: FileRow; readonly accounts: readonly AccountDto[]; readonly onUndo: (runId: string) => void; readonly onAccount: (accountId: string) => void; readonly onPassword: (password: string) => void; readonly onRetry: () => void; readonly onOpenDetailed: () => void; readonly onOpenReceipts: () => void }) {
  const [password, setPassword] = useState('')
  const submitPassword = (event: FormEvent) => { event.preventDefault(); if (password) { onPassword(password); setPassword('') } }
  const line = (icon: Parameters<typeof IconTile>[0]['icon'], tone: Parameters<typeof IconTile>[0]['tone'], detail: string, action?: React.ReactNode) => <li className="add-data-line">
    <IconTile icon={icon} tone={tone} /><div><strong>{row.source.filename}</strong><small>{detail}</small></div>{action}
  </li>
  if (row.state === 'WAITING') return line(Clock3, 'slate', localize("順番を待っています"))
  if (row.state === 'WORKING') return line(FileText, 'blue', localize("読み取っています…"))
  if (row.state === 'UNDOING') return line(Undo2, 'slate', localize("取り消しています…"))
  if (row.state === 'UNDONE') return line(Undo2, 'slate', localize("取り消しました"))
  const outcome = row.state
  switch (outcome.kind) {
    case 'ADDED': {
      const account = accounts.find((item) => item.id === outcome.accountId)
      const parts = [account && localizeName(account.name), `+${outcome.added.toLocaleString('ja-JP')}${localize("件")}`, outcome.alreadyThere > 0 && `${localize("すでにある支払い")} ${outcome.alreadyThere.toLocaleString('ja-JP')}`]
      return line(CheckCircle2, 'green', parts.filter(Boolean).join(' · '), <UndoButton count={outcome.added} name={row.source.filename} onUndo={() => onUndo(outcome.runId)} />)
    }
    case 'KNOWN': return line(CheckCircle2, 'slate', localize("このファイルはもう取り込んであります"))
    case 'ASK_ACCOUNT': return line(CircleHelp, 'mustard', localize("どの口座のファイルですか？"), <span className="add-data-choices">{outcome.options.map((account) => <button key={account.id} type="button" className="secondary-btn" onClick={() => onAccount(account.id)}>{localizeName(account.name)}</button>)}</span>)
    case 'ASK_PASSWORD': return line(CircleHelp, 'mustard', outcome.wrong ? localize("パスワードが違います") : localize("このPDFにはパスワードが必要です"), <form className="add-data-choices" onSubmit={submitPassword}>
      <input type="password" autoComplete="off" aria-label={localize("PDFのパスワード")} value={password} onChange={(event) => setPassword(event.target.value)} />
      <button type="submit" className="secondary-btn" disabled={!password}>{localize("開く")}</button>
    </form>)
    case 'RECEIPT': return line(Receipt, 'teal', localize("レシートの画像は、レシートの画面で読み取ります"), <button type="button" className="secondary-btn" onClick={onOpenReceipts}>{localize("レシートへ")}</button>)
    case 'UNREADABLE': return line(FileWarning, 'rose', row.source.issues.find((issue) => issue.severity === 'error')?.code === 'BATCH_TOO_LARGE' ? localize("一度に選択できるファイルは60件までです。") : localize("この形式は自動で読み取れません"), <button type="button" className="secondary-btn" onClick={onOpenDetailed}>{localize("手動で取り込む")}</button>)
    case 'FAILED': return line(FileWarning, 'rose', localize("取り込めませんでした。何も追加していません。"), <button type="button" className="secondary-btn" onClick={onRetry}>{localize("もう一度")}</button>)
  }
}

function Question({ shop, accounts, onAnswer, onSkip }: { readonly shop: UnsureShop; readonly accounts: readonly AccountDto[]; readonly onAnswer: (categoryAccountId: string) => Promise<void>; readonly onSkip: () => void }) {
  const [busy, setBusy] = useState(false)
  const kind = accounts.find((account) => account.id === shop.categoryAccountId)?.accountKind ?? 'EXPENSE'
  const choices = accounts.filter((account) => account.accountKind === kind)
  const guess = isOtherExpenseId(shop.categoryAccountId) ? undefined : choices.find((account) => account.id === shop.categoryAccountId)
  const choose = (categoryAccountId: string) => { setBusy(true); void onAnswer(categoryAccountId).finally(() => setBusy(false)) }
  return <li className="add-data-line">
    <IconTile icon={CircleHelp} tone="mustard" />
    <div><strong>{shop.name}</strong><small>{shop.transactionIds.length.toLocaleString('ja-JP')}{localize("件")} · {yen(shop.totalJpy)}</small></div>
    <span className="add-data-choices">
      {guess && <button type="button" className="secondary-btn" disabled={busy} onClick={() => choose(guess.id)}>{localizeName(guess.name)}</button>}
      <select aria-label={`${localize("カテゴリーを選ぶ")}: ${shop.name}`} value="" disabled={busy} onChange={(event) => choose(event.target.value)}>
        <option value="">{guess ? localize("ほかの分類") : localize("カテゴリーを選ぶ")}</option>
        {choices.filter((account) => account !== guess).map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}
      </select>
      <button type="button" className="text-btn" disabled={busy} onClick={onSkip}>{localize("あとで")}</button>
    </span>
  </li>
}

