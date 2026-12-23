import { useCallback, useEffect, useMemo, useState } from 'react'
import { memberName } from '../memberName'
import { KakeChanFace } from '../KakeChan'
import { localize, useI18n } from '../../../i18n'
import type { AccountDto, HouseholdMemberDto, TransactionRowDto } from '../../../platform/types'
import { normalizeMerchant } from '../../classification/localCategorySuggestion'
import { CategoryIcon, PersonIcon } from '../categoryLook'
import { spendingOf } from '../homeLoader'
import { isOtherExpenseId } from '../quickAdd'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`
const FILED_TYPES = ['EXPENSE', 'CARD_PURCHASE', 'REFUND']

export interface SimpleLedgerProps {
  readonly month: string
  readonly revision: number
  readonly accounts: readonly AccountDto[]
  readonly members: readonly HouseholdMemberDto[]
  readonly loadRows: (month: string) => Promise<readonly TransactionRowDto[]>
  readonly setCategory: (transactionIds: readonly string[], categoryAccountId: string) => Promise<{ readonly updated: number; readonly skipped: number }>
  /** `null` means the whole family. */
  readonly setMember: (transactionId: string, memberId: string | null) => Promise<{ readonly updated: number; readonly skipped: number }>
  readonly onChanged: () => void
  readonly onAdd: () => void
  readonly onImport: () => void
  readonly onTidy: () => void
  readonly onOpenFamily: () => void
  /** The detailed ledger, for journals, exports and evidence. */
  readonly onOpenDetailed: () => void
}

/** The month's payments by day. Tapping one asks only "what was it?" and "whose?". */
export function SimpleLedger({ month, revision, accounts, members, loadRows, setCategory, setMember, onChanged, onAdd, onImport, onTidy, onOpenFamily, onOpenDetailed }: SimpleLedgerProps) {
  const { localeCode } = useI18n()
  const [loaded, setLoaded] = useState<{ readonly month: string; readonly rows: readonly TransactionRowDto[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [onlyOther, setOnlyOther] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const reload = useCallback(() => loadRows(month).then((rows) => { setLoaded({ month, rows }); setFailed(false) }, () => setFailed(true)), [loadRows, month])
  useEffect(() => {
    let active = true
    loadRows(month).then((rows) => { if (active) { setLoaded({ month, rows }); setFailed(false) } }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [loadRows, month, revision])

  const rows = useMemo(() => loaded?.month === month ? loaded.rows : [], [loaded, month])
  const isOther = (row: TransactionRowDto) => FILED_TYPES.includes(row.transactionType) && row.categoryAccountId !== null && isOtherExpenseId(row.categoryAccountId)
  const otherCount = rows.filter(isOther).length
  const needle = query.trim().normalize('NFKC').toLocaleLowerCase()
  const shown = rows.filter((row) => (!onlyOther || isOther(row))
    && (!needle || `${row.payee ?? ''} ${row.description ?? ''} ${row.categoryName ?? ''}`.normalize('NFKC').toLocaleLowerCase().includes(needle)))
  const days = [...new Set(shown.map((row) => row.occurredOn))].sort((left, right) => right.localeCompare(left))
  const dayLabel = (date: string) => new Intl.DateTimeFormat(localeCode, { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

  return <div className="simple-page">
    <div className="simple-page-tools">
      <input type="search" className="simple-search" aria-label={localize("お店やカテゴリーで探す")} placeholder={localize("お店やカテゴリーで探す")} value={query} onChange={(event) => setQuery(event.target.value)} />
      {otherCount > 0 && <button type="button" className="simple-chip" aria-pressed={onlyOther} onClick={() => setOnlyOther((value) => !value)}>{localize("未分類だけ")} {otherCount}</button>}
      {otherCount > 0 && <button type="button" className="simple-chip" onClick={onTidy}>{localize("お店ごとに整理")}</button>}
    </div>
    {failed ? <div className="simple-card simple-empty" role="alert"><p>{localize("取引を読み込めませんでした。")}</p><button type="button" className="secondary-btn" onClick={() => void reload()}>{localize("再読み込み")}</button></div>
      : loaded?.month !== month ? <div className="simple-card simple-empty" role="status"><p>{localize("読み込み中…")}</p></div>
        : rows.length === 0 ? <div className="simple-card simple-empty">
          <span className="simple-empty-face"><KakeChanFace mood="calm" /></span>
          <h2>{localize("この月の記録はまだありません")}</h2>
          <p>{localize("ひとつ記録するか、カードやPayPayの明細を取り込みましょう。")}</p>
          <div><button type="button" className="primary-btn" onClick={onAdd}>{localize("＋ 支出を記録")}</button><button type="button" className="secondary-btn" onClick={onImport}>{localize("明細ファイルを取り込む")}</button></div>
        </div>
          : days.length === 0 ? <div className="simple-card simple-empty"><p>{localize("見つかりませんでした")}</p></div>
            : days.map((day) => {
              const dayRows = shown.filter((row) => row.occurredOn === day)
              const total = dayRows.reduce((sum, row) => sum + spendingOf(row), 0)
              return <section key={day} className="simple-card simple-day" aria-label={dayLabel(day)}>
                <header><h2>{dayLabel(day)}</h2>{dayRows.length > 1 && total !== 0 && <span>{total < 0 ? `+${yen(-total)}` : yen(total)}</span>}</header>
                <ul>{dayRows.map((row) => <LedgerItem key={row.id} row={row} open={openId === row.id} sameShop={rows.filter((other) => other.id !== row.id && FILED_TYPES.includes(other.transactionType) && sameShop(other, row)).map((other) => other.id)}
                  accounts={accounts} members={members} onToggle={() => setOpenId((current) => current === row.id ? null : row.id)}
                  setCategory={setCategory} setMember={setMember} onOpenFamily={onOpenFamily}
                  onSaved={() => { setOpenId(null); void reload(); onChanged() }} />)}</ul>
              </section>
            })}
    <button type="button" className="simple-link" onClick={onOpenDetailed}>{localize("くわしい一覧（書き出し・証憑）")}</button>
  </div>
}

function sameShop(left: TransactionRowDto, right: TransactionRowDto): boolean {
  const name = normalizeMerchant(left.payee ?? left.description)
  return name !== '' && name === normalizeMerchant(right.payee ?? right.description)
}

interface LedgerItemProps extends Pick<SimpleLedgerProps, 'accounts' | 'members' | 'setCategory' | 'setMember' | 'onOpenFamily'> {
  readonly row: TransactionRowDto
  readonly open: boolean
  /** Other payments of the month to the same shop. */
  readonly sameShop: readonly string[]
  readonly onToggle: () => void
  readonly onSaved: () => void
}

function LedgerItem({ row, open, sameShop: alike, accounts, members, onToggle, setCategory, setMember, onOpenFamily, onSaved }: LedgerItemProps) {
  const [together, setTogether] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const filed = FILED_TYPES.includes(row.transactionType)
  const editable = filed || row.transactionType === 'INCOME'
  const incoming = row.transactionType === 'INCOME' || row.transactionType === 'REFUND'
  const active = members.filter((member) => member.status === 'ACTIVE')
  const name = row.payee || row.description || localize("名前なし")
  const label = filed || row.transactionType === 'INCOME' ? (row.categoryName ? localize(row.categoryName) : localize("その他")) : localize("口座の移動")

  const save = async (action: () => Promise<{ readonly updated: number; readonly skipped: number }>) => {
    if (busy) return
    setBusy(true); setFailed(false)
    try { if ((await action()).updated === 0) setFailed(true); else onSaved() } catch { setFailed(true) } finally { setBusy(false) }
  }

  return <li className={`simple-tx${open ? ' simple-tx-open' : ''}`}>
    <button type="button" className="simple-tx-row" aria-expanded={editable ? open : undefined} disabled={!editable} onClick={onToggle}>
      <CategoryIcon name={filed || row.transactionType === 'INCOME' ? row.categoryName : 'transfer'} />
      <span className="simple-tx-name"><strong>{name}</strong><small>{label}{row.attributedMemberName ? ` ・ ${memberName(row.attributedMemberName)}` : ''}</small></span>
      <b className={incoming ? 'simple-tx-in' : ''}>{incoming ? '+' : ''}{yen(row.amountJpy)}</b>
    </button>
    {open && editable && <div className="simple-tx-edit" aria-busy={busy}>
      {filed && <>
        <p>{localize("何に使いましたか？")}</p>
        <div className="simple-choices">{accounts.filter((account) => account.accountKind === 'EXPENSE').map((account) => <button key={account.id} type="button" aria-pressed={account.id === row.categoryAccountId} disabled={busy}
          onClick={() => { if (account.id !== row.categoryAccountId) void save(() => setCategory(together ? [row.id, ...alike] : [row.id], account.id)) }}><CategoryIcon name={account.name} />{localize(account.name)}</button>)}</div>
        {alike.length > 0 && <label className="simple-check"><input type="checkbox" checked={together} onChange={(event) => setTogether(event.target.checked)} />{localize("今月のこのお店の支払いもまとめて変える")} ({alike.length + 1})</label>}
      </>}
      <p>{localize("だれのお金ですか？")}</p>
      <div className="simple-choices">
        <button type="button" aria-pressed={row.attributedMemberId === null} disabled={busy} onClick={() => { if (row.attributedMemberId !== null) void save(() => setMember(row.id, null)) }}><PersonIcon everybody />{localize("家族みんな")}</button>
        {active.map((member) => <button key={member.id} type="button" aria-pressed={row.attributedMemberId === member.id} disabled={busy} onClick={() => { if (row.attributedMemberId !== member.id) void save(() => setMember(row.id, member.id)) }}><PersonIcon />{memberName(member.displayName)}</button>)}
        <button type="button" className="simple-choice-add" onClick={onOpenFamily}>{localize("＋ 家族を追加")}</button>
      </div>
      {failed && <p className="simple-error-text" role="alert">{localize("変更できませんでした")}</p>}
    </div>}
  </li>
}
