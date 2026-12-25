import { CheckCircle2, CircleHelp, Clock3, FileText, FileWarning, Receipt, Smartphone, TrendingUp, Undo2, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, PlatformClient } from '../../platform/types'
import type { ImportPreview } from '../import/importService'
import { IconTile } from '../simple/categoryLook'
import { isOtherExpenseId } from '../simple/quickAdd'
import { changeTransactions } from '../transactions/ledgerEdits'
import { mergeUnsure, type SettledBalance, type UnsureShop } from './addData'
import { CoverageTable } from './CoverageTable'
import { openQuestions, outcomeOf, type FileRow } from './addDataState'
import type { ReceiptFacts } from './receipts'
import type { AddData } from './useAddData'
import './addData.css'

export type AddDataPageClient = Pick<PlatformClient, 'getTransactionDetail' | 'updateTransaction' | 'createClassificationRule' | 'queryStatementCoverage'>

export interface AddDataPageProps {
  readonly householdId: string
  readonly client: AddDataPageClient
  readonly data: AddData
  readonly accounts: readonly AccountDto[]
  readonly revision: number
  readonly openSite: (url: string) => Promise<void>
  /** Files the old review screen left unfinished. */
  readonly waitingFiles: number
  readonly onChanged: () => void
  readonly onOpenDetailed: (files: readonly ImportPreview[]) => void
  readonly onOpenConnectors: () => void
  readonly onOpenTransactions: () => void
  readonly onOpenTidy: () => void
}

const ACCEPT = '.csv,.tsv,.xlsx,.pdf,.png,.jpg,.jpeg,.heic,.heif,.zip,.eml,.ofx,.qfx,.qif'
const yen = (value: number) => `¥${Math.round(value).toLocaleString('ja-JP')}`
const shortDate = (date: string) => `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`

/** Drop the files and they are in the books. Everything that can be answered without the user is. */
export function AddDataPage({ householdId, client, data, accounts, revision, openSite, waitingFiles, onChanged, onOpenDetailed, onOpenConnectors, onOpenTransactions, onOpenTidy }: AddDataPageProps) {
  const { state, rows, reading, recent, settle } = data
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [problem, setProblem] = useState('')

  const take = async (files: FileList | readonly File[]) => {
    setProblem('')
    try { await data.take(files) } catch { setProblem(localize("ファイルを読み取れませんでした。もう一度お試しください。")) }
  }
  const undo = async (runId: string, rowId?: string) => {
    setProblem('')
    try { await data.undo(runId, rowId) } catch { setProblem(localize("取り消せませんでした。このファイルの支払いが、確定済みのカード引き落としに使われている可能性があります。")) }
  }

  const shops = useMemo(() => mergeUnsure(rows.flatMap((row) => { const outcome = outcomeOf(row); return outcome?.kind === 'ADDED' || outcome?.kind === 'RECEIPT' ? outcome.unsure : [] })), [rows])
  const questions = openQuestions(shops, state.settled)
  const guessed = shops.length - questions.length - state.settled.length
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
  const added = rows.reduce((sum, row) => { const outcome = outcomeOf(row); return sum + (outcome?.kind === 'ADDED' ? outcome.added : outcome?.kind === 'RECEIPT' && !outcome.linked ? 1 : 0) }, 0)
  const shown = new Set(rows.flatMap((row) => { const outcome = outcomeOf(row); return outcome?.kind === 'ADDED' || outcome?.kind === 'RECEIPT' ? [outcome.runId] : [] }))
  const earlier = recent.filter((run) => !shown.has(run.runId))

  return <div className="simple-page add-data">
    <p className="add-data-note">{localize("ファイルを置くだけ。口座も分類も重複の確認も、アプリが済ませます。")}</p>
    <input ref={input} className="visually-hidden" type="file" multiple accept={ACCEPT} aria-label={localize("明細ファイルを選ぶ")} onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void take(files) }} />
    <button type="button" className={`add-data-drop${over ? ' is-over' : ''}`} disabled={reading} onClick={() => input.current?.click()}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(event) => { event.preventDefault(); setOver(false); void take(event.dataTransfer.files) }}>
      <IconTile icon={Upload} tone="blue" />
      <strong>{localize("明細ファイルやレシートの写真をここに置く")}</strong>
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
        onAnswer={(answer) => data.answer(row, answer)} onOpenDetailed={() => onOpenDetailed([row.source])} />)}</ul>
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

    <CoverageTable householdId={householdId} client={client} accounts={accounts} revision={revision} openSite={openSite} onChooseFile={() => input.current?.click()} />

    {earlier.length > 0 && <details className="simple-card add-data-recent">
      <summary>{localize("これまでに取り込んだファイル")} ({earlier.length})</summary>
      <ul className="add-data-files">{earlier.map((run) => <li key={run.runId} className="add-data-line">
        <IconTile icon={FileText} tone="slate" />
        <div><strong>{run.originalFilename}</strong><small>{run.completedAt ? `${run.completedAt.slice(0, 10)} · ` : ''}{run.postedCount.toLocaleString('ja-JP')}{localize("件")}</small></div>
        <UndoButton count={run.postedCount} name={run.originalFilename} onUndo={() => void undo(run.runId)} />
      </li>)}</ul>
    </details>}

    <PhonePhotos data={data} onProblem={setProblem} />

    <p className="add-data-note add-data-more">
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

const balanceText = ({ balance }: { readonly balance?: SettledBalance }) => balance && `${localize("銀行の残高に合わせました")} ${yen(balance.amountJpy)} (${balance.on})`

function FileLine({ row, accounts, onUndo, onAnswer, onOpenDetailed }: { readonly row: FileRow; readonly accounts: readonly AccountDto[]; readonly onUndo: (runId: string) => void; readonly onAnswer: (answer?: Parameters<AddData['answer']>[1]) => void; readonly onOpenDetailed: () => void }) {
  const [password, setPassword] = useState('')
  const submitPassword = (event: FormEvent) => { event.preventDefault(); if (password) { onAnswer({ password }); setPassword('') } }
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
      const parts = [account && localizeName(account.name), `+${outcome.added.toLocaleString('ja-JP')}${localize("件")}`, outcome.alreadyThere > 0 && `${localize("すでにある支払い")} ${outcome.alreadyThere.toLocaleString('ja-JP')}`, balanceText(outcome)]
      return line(CheckCircle2, 'green', parts.filter(Boolean).join(' · '), <UndoButton count={outcome.added} name={row.source.filename} onUndo={() => onUndo(outcome.runId)} />)
    }
    case 'INVESTMENT': {
      const account = accounts.find((item) => item.id === outcome.accountId)
      const parts = [account && localizeName(account.name), outcome.trades > 0 ? `+${outcome.trades.toLocaleString('ja-JP')} ${localize("件の売買")}` : `${outcome.holdings.toLocaleString('ja-JP')} ${localize("銘柄")}`, outcome.valueJpy !== null && yen(outcome.valueJpy), outcome.skipped > 0 && `${localize("読み取れなかった行")} ${outcome.skipped.toLocaleString('ja-JP')}`]
      return line(TrendingUp, 'green', parts.filter(Boolean).join(' · '))
    }
    case 'LOAN': return line(CheckCircle2, 'green', [`${localize("借入残高を合わせました。")} ${yen(outcome.owedJpy)} (${outcome.on})`, outcome.interestJpy > 0 && `${localize("支払った利息")} ${yen(outcome.interestJpy)}`].filter(Boolean).join(' · '))
    case 'NEEDS_BANK': return line(CircleHelp, 'mustard', localize("先に銀行の明細を入れてから、このファイルをもう一度入れてください。"))
    case 'KNOWN': return line(CheckCircle2, 'slate', [localize("このファイルはもう取り込んであります"), balanceText(outcome)].filter(Boolean).join(' · '))
    case 'ASK_ACCOUNT': return line(CircleHelp, 'mustard', localize("どの口座のファイルですか？"), <span className="add-data-choices">{outcome.options.map((account) => <button key={account.id} type="button" className="secondary-btn" onClick={() => onAnswer({ accountId: account.id })}>{localizeName(account.name)}</button>)}</span>)
    case 'ASK_OWN_MONEY': return line(CircleHelp, 'mustard', `${outcome.name} · ${localize("これは自分の別の口座ですか？")}`, <span className="add-data-choices">
      <small>{[outcome.outJpy > 0 && `${localize("出金")} ${yen(outcome.outJpy)}`, outcome.inJpy > 0 && `${localize("入金")} ${yen(outcome.inJpy)}`].filter(Boolean).join(' · ')}</small>
      <button type="button" className="secondary-btn" onClick={() => onAnswer({ ownMoney: { name: outcome.name, own: true } })}>{localize("はい、自分の口座")}</button>
      {outcome.maybeBroker && <button type="button" className="secondary-btn" onClick={() => onAnswer({ ownMoney: { name: outcome.name, own: 'LOAN' } })}>{localize("ローンの借入と返済")}</button>}
      {outcome.maybeBroker && <button type="button" className="secondary-btn" onClick={() => onAnswer({ ownMoney: { name: outcome.name, own: 'BROKER' } })}>{localize("楽天証券への入出金")}</button>}
      <button type="button" className="secondary-btn" onClick={() => onAnswer({ ownMoney: { name: outcome.name, own: false } })}>{localize("いいえ、ほかの人")}</button>
    </span>)
    case 'ASK_PASSWORD': return line(CircleHelp, 'mustard', outcome.wrong ? localize("パスワードが違います") : localize("このPDFにはパスワードが必要です"), <form className="add-data-choices" onSubmit={submitPassword}>
      <input type="password" autoComplete="off" aria-label={localize("PDFのパスワード")} value={password} onChange={(event) => setPassword(event.target.value)} />
      <button type="submit" className="secondary-btn" disabled={!password}>{localize("開く")}</button>
    </form>)
    case 'RECEIPT': return <li className="add-data-line"><IconTile icon={Receipt} tone={outcome.linked ? 'slate' : 'green'} />
      <div><strong>{outcome.merchant || row.source.filename} · {yen(outcome.amountJpy)}</strong><small>{shortDate(outcome.occurredOn)} · {outcome.linked ? localize("すでに記録済みの支払いに写真を付けました") : localize("追加しました。カード明細が届いたら自動で1件にまとめます。")}</small></div>
      <UndoButton count={outcome.linked ? 0 : 1} name={row.source.filename} onUndo={() => onUndo(outcome.runId)} /></li>
    case 'ASK_RECEIPT': return line(Receipt, 'mustard', localize("読み取りに自信がありません。確認してください。"), <ReceiptForm facts={outcome} onSubmit={(receipt) => onAnswer({ receipt })} />)
    case 'UNREADABLE': return line(FileWarning, 'rose', row.source.issues.find((issue) => issue.severity === 'error')?.code === 'BATCH_TOO_LARGE' ? localize("一度に選択できるファイルは60件までです。") : localize("この形式は自動で読み取れません"), <button type="button" className="secondary-btn" onClick={onOpenDetailed}>{localize("手動で取り込む")}</button>)
    case 'FAILED': return line(FileWarning, 'rose', outcome.partly ? localize("途中で止まりました。もう一度押すと続きから始めます。") : localize("取り込めませんでした。何も追加していません。"), <button type="button" className="secondary-btn" onClick={() => onAnswer()}>{localize("もう一度")}</button>)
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

function ReceiptForm({ facts, onSubmit }: { readonly facts: { readonly merchant: string; readonly occurredOn: string; readonly amountJpy: number | null }; readonly onSubmit: (facts: ReceiptFacts) => void }) {
  const [merchant, setMerchant] = useState(facts.merchant)
  const [occurredOn, setOccurredOn] = useState(facts.occurredOn)
  const [amount, setAmount] = useState(facts.amountJpy === null ? '' : String(facts.amountJpy))
  const amountJpy = Number(amount.replace(/[^\d]/g, ''))
  const ready = merchant.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(occurredOn) && Number.isSafeInteger(amountJpy) && amountJpy > 0
  return <form className="add-data-choices" onSubmit={(event) => { event.preventDefault(); if (ready) onSubmit({ merchant: merchant.trim(), occurredOn, amountJpy }) }}>
    <input aria-label={localize("お店")} placeholder={localize("お店")} value={merchant} onChange={(event) => setMerchant(event.target.value)} />
    <input type="date" aria-label={localize("日付")} value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} />
    <input className="add-data-amount" inputMode="numeric" aria-label={localize("金額")} placeholder="¥" value={amount} onChange={(event) => setAmount(event.target.value)} />
    <button type="submit" className="secondary-btn" disabled={!ready}>{localize("追加する")}</button>
  </form>
}

/** One folder shared with the phone: whatever lands there is read by itself. */
function PhonePhotos({ data, onProblem }: { readonly data: AddData; readonly onProblem: (text: string) => void }) {
  const choose = (icloud: boolean) => { onProblem(''); data.chooseReceiptFolder(icloud).catch(() => onProblem(localize("フォルダーを設定できませんでした。別のフォルダーでお試しください。"))) }
  return <section className="simple-card add-data-line add-data-phone" aria-label={localize("スマホで撮ったレシート")}>
    <IconTile icon={Smartphone} tone="teal" />
    <div><strong>{localize("スマホで撮ったレシート")}</strong><small>{data.receiptFolder
      ? <>{localize("このフォルダーに入った写真を自動で読み取ります")}: {data.receiptFolder.displayName}</>
      : localize("iCloud Driveのフォルダーを一つ選ぶと、iPhoneでそこに保存した写真を自動で読み取ります。")}</small></div>
    <span className="add-data-choices">
      <button type="button" className="secondary-btn" onClick={() => choose(true)}>{data.receiptFolder ? localize("変更") : localize("iCloudのフォルダーを選ぶ")}</button>
      {!data.receiptFolder && <button type="button" className="text-btn" onClick={() => choose(false)}>{localize("ほかのフォルダー")}</button>}
    </span>
  </section>
}
