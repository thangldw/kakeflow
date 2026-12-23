import { CreditCard, HandCoins } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, PlatformClient, TransactionRowDto } from '../../platform/types'
import { IconTile } from '../simple/categoryLook'
import { shiftMonth, tokyoDate } from '../simple/homeMath'
import { HISTORY_MONTHS, reviewMonth } from './monthReview'
import { findRefunds, REFUND_DONE, REFUND_WAITING } from './refunds'
import { dueStatements } from './statements'
import { WrapUp } from './WrapUp'
import { canWrapUp } from './wrapUpReview'

export interface HomeNotesProps {
  readonly householdId: string
  readonly month: string
  readonly revision: number
  readonly accounts: readonly AccountDto[]
  readonly client: Pick<PlatformClient, 'bulkUpdateTransactionMetadata'>
  readonly loadRows: (fromDate: string, toDate: string) => Promise<readonly TransactionRowDto[]>
  readonly onAddData: () => void
  readonly onSearch: (query: string) => void
  readonly onOpenMonth: (month: string) => void
  readonly openSite: (url: string) => Promise<void>
  readonly today?: string
}

const yen = (value: number) => `¥${Math.round(value).toLocaleString('ja-JP')}`
const shortDate = (date: string) => `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`
const DONE_KEY = 'kakeflow.wrapUpRead.'
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* only shown again */ } }

/** What the app noticed by itself: last month told in three lines, statements to fetch, money still to come back. */
export function HomeNotes({ householdId, month, revision, accounts, client, loadRows, onAddData, onSearch, onOpenMonth, openSite, today = tokyoDate() }: HomeNotesProps) {
  const [rows, setRows] = useState<readonly TransactionRowDto[]>([])
  const [problem, setProblem] = useState('')
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set())
  const current = today.slice(0, 7)
  const last = shiftMonth(current, -1)
  const [doneMonth, setDoneMonth] = useState(() => read(DONE_KEY + householdId))
  useEffect(() => {
    let active = true
    // A year back for refunds; the review needs the months before last month.
    loadRows(`${shiftMonth(last, -Math.max(11, HISTORY_MONTHS))}-01`, today).then((next) => { if (active) setRows(next) }, () => undefined)
    return () => { active = false }
  }, [last, loadRows, revision, today])

  const refunds = useMemo(() => findRefunds(rows, today).filter((item) => !settled.has(item.id)), [rows, settled, today])
  const due = useMemo(() => dueStatements(rows, accounts, today), [accounts, rows, today])
  const told = month === current || month === last ? last : month
  const review = useMemo(() => reviewMonth(rows, told, today, accounts), [accounts, rows, today, told])

  const finish = async (id: string) => {
    setProblem('')
    try {
      await client.bulkUpdateTransactionMetadata({ householdId, transactionIds: [id], addLabels: [], removeLabels: [], addTags: [REFUND_DONE], removeTags: [REFUND_WAITING] })
      setSettled((items) => new Set([...items, id]))
    } catch { setProblem(localize("保存できませんでした。もう一度お試しください。")) }
  }

  const running = month === current
  const showWrap = canWrapUp(review) && (running ? doneMonth !== told : month === told)
  if (!showWrap && !(running && due.length > 0) && refunds.length === 0) return null
  return <div className="overview-notes">
    {showWrap && <WrapUp month={told} review={review} onOpen={running ? () => onOpenMonth(told) : undefined} onDone={running ? () => { write(DONE_KEY + householdId, told); setDoneMonth(told) } : undefined} />}
    {running && due.length > 0 && <section className="simple-card" aria-label={localize("受け取れる明細")}>
      <h2>{localize("明細がもう出ているはずです")}</h2>
      <ul className="overview-notes-list">{due.map((item) => <li key={item.accountId}>
        <IconTile icon={CreditCard} tone="sky" /><span><strong>{localizeName(item.name)}</strong><small>{localize("対象の月")} {Number(item.month.slice(5))}/{item.month.slice(0, 4)}</small></span>
        {item.url && <button type="button" className="secondary-btn" onClick={() => { setProblem(''); openSite(item.url!).catch(() => setProblem(localize("ページを開けませんでした。"))) }}>{localize("サイトを開く")}</button>}
        <button type="button" className="text-btn" onClick={onAddData}>{localize("データを追加")}</button>
      </li>)}</ul>
    </section>}
    {refunds.length > 0 && <section className="simple-card" aria-label={localize("返金を待っているお金")}>
      <h2>{localize("返金を待っているお金")}</h2>
      <ul className="overview-notes-list">{refunds.map((item) => <li key={item.id}>
        <IconTile icon={HandCoins} tone={item.backOn ? 'green' : item.late ? 'rose' : 'mustard'} />
        <span><button type="button" className="overview-notes-name" onClick={() => onSearch(item.name)}>{item.name} · {yen(item.amountJpy)}</button><small>{item.backOn ? <>{localize("戻ってきました")} {shortDate(item.backOn)}</>
          : <>{localize("待っている日数")}: {item.days}{item.late && <> · <b>{localize("お店に問い合わせましょう")}</b></>}{item.partJpy !== null && <> · {localize("同じお店からの返金")} {yen(item.partJpy)}</>}</>}</small></span>
        <button type="button" className={item.backOn ? 'primary-btn' : 'text-btn'} onClick={() => void finish(item.id)}>{item.backOn ? localize("完了") : localize("もう戻ってきた")}</button>
      </li>)}</ul>
    </section>}
    {problem && <p role="alert">{problem}</p>}
  </div>
}
