import { ArrowRight, CalendarClock, CircleAlert, Copy, Lightbulb, Repeat2, Store, TrendingDown, TrendingUp, Upload, Equal } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { CategoryIcon, IconTile } from '../simple/categoryLook'
import { shiftMonth, tokyoDate } from '../simple/homeMath'
import { HISTORY_MONTHS, reviewMonth, type Advice, type CategoryLine, type MonthReview, type Unusual } from './monthReview'
import './overview.css'

export interface MonthOverviewProps {
  readonly month: string
  readonly revision: number
  readonly accounts: readonly AccountDto[]
  /** Every payment dated between two days, inclusive. */
  readonly loadRows: (fromDate: string, toDate: string) => Promise<readonly TransactionRowDto[]>
  readonly onAddData: () => void
  readonly onTidy: () => void
  readonly onSearch: (query: string) => void
  readonly onOpenFixed: () => void
  readonly onPreviousMonth: () => void
  readonly onOpenDetailed: () => void
}

const CATEGORY_ROWS = 6
const yen = (value: number) => `¥${Math.round(value).toLocaleString('ja-JP')}`
const shortDate = (date: string) => `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`

/** One page, four answers: how much, on what, what is odd, what to do. */
export function MonthOverview({ month, revision, accounts, loadRows, onAddData, onTidy, onSearch, onOpenFixed, onPreviousMonth, onOpenDetailed }: MonthOverviewProps) {
  const [loaded, setLoaded] = useState<{ readonly month: string; readonly rows: readonly TransactionRowDto[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setFailed(false)
    loadRows(`${shiftMonth(month, -HISTORY_MONTHS)}-01`, `${month}-31`.replace(/31$/, String(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate())))
      .then((rows) => { if (active) setLoaded({ month, rows }) }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [attempt, loadRows, month, revision])

  if (failed) return <div className="simple-page overview-page"><section className="simple-card" role="alert"><p>{localize("読み込めませんでした")}</p><button type="button" className="secondary-btn" onClick={() => setAttempt((value) => value + 1)}>{localize("再読み込み")}</button></section></div>
  if (!loaded || loaded.month !== month) return <div className="simple-page overview-page" role="status" aria-busy="true" aria-label={localize("ホームを準備中")}><div className="skeleton simple-skeleton-hero" /><div className="skeleton simple-skeleton-card" /></div>

  const review = reviewMonth(loaded.rows, month, tokyoDate(), accounts)
  const detailed = <p className="overview-foot"><button type="button" className="text-btn" onClick={onOpenDetailed}>{localize("詳しいダッシュボードを開く")}</button></p>
  if (review.categories.length === 0) return <div className="simple-page overview-page">
    <section className="simple-card overview-empty">
      <IconTile icon={Upload} tone="blue" />
      <h2>{localize("この月のデータはまだありません")}</h2>
      <p>{localize("カード・PayPay・銀行の明細ファイルを置くだけで、この画面ができあがります。")}</p>
      <div><button type="button" className="primary-btn" onClick={onAddData}>{localize("データを追加")}</button>{loaded.rows.length > 0 && <button type="button" className="secondary-btn" onClick={onPreviousMonth}>{localize("前の月を見る")}</button>}</div>
    </section>
    {detailed}
  </div>

  return <div className="simple-page overview-page">
    <Spent month={month} review={review} onAddData={onAddData} />
    <div className="overview-columns">
      <Categories review={review} onTidy={onTidy} onSearch={onSearch} />
      <div>
        <section className="simple-card" aria-label={localize("おすすめ")}>
          <h2>{localize("おすすめ")}</h2>
          {review.advice.length === 0 ? <p className="overview-note">{localize("今月は特に見直すところはありません。")}</p>
            : <ul className="overview-list">{review.advice.map((item) => <AdviceLine key={item.kind} advice={item} onSearch={onSearch} onOpenFixed={onOpenFixed} />)}</ul>}
        </section>
        <section className="simple-card" aria-label={localize("いつもと違う支払い")}>
          <h2>{localize("いつもと違う支払い")}</h2>
          {review.unusual.length === 0 ? <p className="overview-note">{localize("気になる支払いはありません。")}</p>
            : <ul className="overview-list">{review.unusual.map((item) => <UnusualLine key={item.id} item={item} onSearch={onSearch} />)}</ul>}
        </section>
      </div>
    </div>
    {detailed}
  </div>
}

function Spent({ month, review, onAddData }: { readonly month: string; readonly review: MonthReview; readonly onAddData: () => void }) {
  const { usualJpy, verdict, spentJpy } = review
  const gap = usualJpy === null ? 0 : spentJpy - usualJpy
  const look = verdict === 'MORE' ? { icon: TrendingUp, tone: 'rose' as const } : verdict === 'LESS' ? { icon: TrendingDown, tone: 'green' as const } : { icon: Equal, tone: 'blue' as const }
  return <section className={`simple-card overview-spent${verdict === 'MORE' ? ' is-more' : ''}`} aria-label={localize("今月の支出")}>
    <div>
      <p>{localize("使った金額")}{!review.complete && <> · {localize("データの最終日")} {shortDate(`${month}-${String(review.throughDay).padStart(2, '0')}`)}</>}</p>
      <strong className="overview-total">{yen(spentJpy)}</strong>
    </div>
    <div className="overview-verdict">
      {usualJpy === null || verdict === null
        ? <p>{localize("あと1〜2か月分のデータがあると、いつもと比べられます。")}</p>
        : <><IconTile icon={look.icon} tone={look.tone} /><div>
          <strong>{verdict === 'NORMAL' ? localize("いつもと同じくらい") : <>{verdict === 'MORE' ? localize("いつもより多い") : localize("いつもより少ない")} {yen(Math.abs(gap))}</>}</strong>
          <small>{review.complete ? localize("いつもの月") : localize("いつもの同じ時期")}: {yen(usualJpy)}</small>
        </div></>}
    </div>
    {review.missingSources.length > 0 && <p className="overview-income">{localize("この月の明細がまだないもの")}: <strong>{review.missingSources.map(localizeName).join(', ')}</strong>. {localize("比較には含めていません。")} <button type="button" className="text-btn" onClick={onAddData}>{localize("データを追加")}</button></p>}
    {review.incomeKnown
      ? review.incomeJpy > 0 && <p className="overview-income">{localize("収入")} {yen(review.incomeJpy)} · {localize("残ったお金")} {review.incomeJpy < spentJpy ? '− ' : ''}{yen(Math.abs(review.incomeJpy - spentJpy))}</p>
      : <p className="overview-income">{localize("銀行の明細を追加すると、収入と残ったお金も分かります。")} <button type="button" className="text-btn" onClick={onAddData}>{localize("データを追加")}</button></p>}
  </section>
}

function Categories({ review, onTidy, onSearch }: { readonly review: MonthReview; readonly onTidy: () => void; readonly onSearch: (query: string) => void }) {
  const [all, setAll] = useState(false)
  const shown = all ? review.categories : review.categories.slice(0, CATEGORY_ROWS)
  const scale = Math.max(...review.categories.flatMap((line) => [line.amountJpy, line.usualJpy ?? 0]))
  const label = (line: CategoryLine) => line.unsorted ? localize("まだ分類していない") : localizeName(line.name)
  return <section className="simple-card" aria-label={localize("何に使ったか")}>
    <h2>{localize("何に使ったか")}</h2>
    {review.usualJpy !== null && <p className="overview-key"><i aria-hidden="true" /> {localize("縦線はいつもの金額")}</p>}
    <ul className="overview-categories">{shown.map((line) => <li key={line.id}>
      <button type="button" onClick={() => line.unsorted ? onTidy() : onSearch(line.name)} title={line.usualJpy === null ? undefined : `${label(line)}: ${yen(line.amountJpy)} · ${localize("いつも")} ${yen(line.usualJpy)}`}>
        <CategoryIcon name={line.name} />
        <span>{label(line)}</span><strong>{yen(line.amountJpy)}</strong>
        <span className="overview-bar" aria-hidden="true"><b style={{ width: `${line.amountJpy / scale * 100}%` }} />{line.usualJpy !== null && line.usualJpy > 0 && <i style={{ left: `${line.usualJpy / scale * 100}%` }} />}</span>
        <small>{line.usualJpy === null ? '' : <>{localize("いつも")} {yen(line.usualJpy)}</>}</small>
      </button>
    </li>)}</ul>
    {review.categories.length > CATEGORY_ROWS && <button type="button" className="text-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? localize("閉じる") : <>{localize("すべて見る")} ({review.categories.length})</>}</button>}
    {review.unsortedJpy >= review.spentJpy * 0.1 && <div className="overview-tidy"><p>{localize("分類していない支払いが多いほど、おすすめは不正確になります。")}</p><button type="button" className="secondary-btn" onClick={onTidy}>{localize("お店を分類する")}</button></div>}
  </section>
}

function Line({ icon, title, detail, amount, label, onOpen }: { readonly icon: ReactNode; readonly title: ReactNode; readonly detail: ReactNode; readonly amount: ReactNode; readonly label: string; readonly onOpen: () => void }) {
  return <li><button type="button" aria-label={label} onClick={onOpen}>{icon}<span><strong>{title}</strong><small>{detail}</small></span><em>{amount}</em><ArrowRight size={15} aria-hidden="true" /></button></li>
}

function AdviceLine({ advice, onSearch, onOpenFixed }: { readonly advice: Advice; readonly onSearch: (query: string) => void; readonly onOpenFixed: () => void }) {
  const month = (value: number) => <>−{yen(value)}<small>{localize("／月")}</small></>
  switch (advice.kind) {
    case 'CATEGORY': return <Line icon={<IconTile icon={Lightbulb} tone="mustard" />} label={`${localize("いつもの金額に戻す")}: ${localizeName(advice.name)}`} title={<>{localize("いつもの金額に戻す")}: {localizeName(advice.name)}</>} detail={advice.topShop ? <>{localize("一番多いお店")}: {advice.topShop}</> : localize("いつもより多く使っています")} amount={month(advice.perMonthJpy)} onOpen={() => onSearch(advice.name)} />
    case 'FREQUENT': return <Line icon={<IconTile icon={Store} tone="sky" />} label={`${localize("行く回数を半分にする")}: ${advice.name}`} title={<>{localize("行く回数を半分にする")}: {advice.name}</>} detail={<>{advice.count} {localize("回")} · {yen(advice.totalJpy)}</>} amount={month(advice.perMonthJpy)} onOpen={() => onSearch(advice.name)} />
    case 'FIXED': return <Line icon={<IconTile icon={Repeat2} tone="violet" />} label={localize("使っていない定期払いをやめる")} title={localize("使っていない定期払いをやめる")} detail={<>{advice.count}{localize("件")} · {advice.names.join(', ')}</>} amount={<>{yen(advice.perYearJpy)}<small>{localize("／年")}</small></>} onOpen={onOpenFixed} />
  }
}

function UnusualLine({ item, onSearch }: { readonly item: Unusual; readonly onSearch: (query: string) => void }) {
  const look = item.kind === 'TWICE' ? <IconTile icon={Copy} tone="rose" /> : item.kind === 'BIGGER' ? <IconTile icon={CircleAlert} tone="mustard" /> : <IconTile icon={CalendarClock} tone="slate" />
  const reason = item.kind === 'TWICE' ? localize("同じ日に同じ金額が2回") : item.kind === 'BIGGER' ? <>{localize("いつも")} {yen(item.usualJpy)}</> : localize("初めてのお店で大きな支払い")
  return <Line icon={look} label={`${item.name} ${yen(item.amountJpy)}`} title={item.name} detail={<>{shortDate(item.occurredOn)} · {reason}</>} amount={yen(item.amountJpy)} onOpen={() => onSearch(item.name)} />
}
