import { useCallback, useEffect, useState } from 'react'
import { localize } from '../../i18n'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { HIGH_CONFIDENCE_CATEGORY_BPS } from '../classification/localCategorySuggestion'
import { CategoryIcon } from '../simple/categoryLook'
import { isOtherExpenseId } from '../simple/quickAdd'
import { groupByCategory, groupUncategorised, type TidyMerchant } from './tidyMerchants'
import './tidy.css'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`
const ROWS_PER_STEP = 20
const ROWS_PER_GROUP = 6

/** The last thing filed, kept so one click takes it back. */
interface Filed { readonly transactionIds: readonly string[]; readonly forget: readonly (() => Promise<void>)[] }

interface Props {
  readonly accounts: readonly AccountDto[]
  readonly loadRows: () => Promise<readonly TransactionRowDto[]>
  /** Moves the payments to the category and reports how many changed. */
  readonly assign: (transactionIds: readonly string[], categoryAccountId: string, onProgress: (done: number) => void) => Promise<{ readonly updated: number; readonly skipped: number }>
  /** Remembers a choice the app could not have suggested, so the next import files it without asking. Resolves to a way to forget it again. */
  readonly remember: (merchant: string, categoryAccountId: string) => Promise<() => Promise<void>>
  readonly onChanged: () => void
  readonly onClose: () => void
}

/** Files past payments shop by shop: one choice covers every payment to that shop. */
export function TidyPanel({ accounts, loadRows, assign, remember, onChanged, onClose }: Props) {
  const [merchants, setMerchants] = useState<readonly TidyMerchant[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [choices, setChoices] = useState<Readonly<Record<string, string>>>({})
  const [limit, setLimit] = useState(ROWS_PER_STEP)
  const [progress, setProgress] = useState<{ readonly done: number; readonly total: number } | null>(null)
  const [notice, setNotice] = useState('')
  const [filed, setFiled] = useState<Filed | null>(null)
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const otherId = accounts.find((account) => account.accountKind === 'EXPENSE' && isOtherExpenseId(account.id))?.id
  const categories = accounts.filter((account) => account.accountKind === 'EXPENSE' && !isOtherExpenseId(account.id))

  const reload = useCallback(async () => {
    try { setMerchants(groupUncategorised(await loadRows(), accounts)); setFailed(false) } catch { setFailed(true) }
  }, [accounts, loadRows])
  useEffect(() => { void reload() }, [reload])

  const choiceOf = (merchant: TidyMerchant) => choices[merchant.key] ?? merchant.suggestion?.categoryAccountId ?? ''
  const confident = (merchants ?? []).filter((merchant) => (merchant.suggestion?.confidenceBps ?? 0) >= HIGH_CONFIDENCE_CATEGORY_BPS && choices[merchant.key] === undefined)

  const file = async (targets: readonly { readonly merchant: TidyMerchant; readonly categoryAccountId: string }[]) => {
    const total = targets.reduce((sum, target) => sum + target.merchant.transactionIds.length, 0)
    let done = 0, updated = 0, skipped = 0
    const ids: string[] = [], forget: (() => Promise<void>)[] = []
    setProgress({ done, total }); setNotice(''); setFiled(null)
    try {
      for (const { merchant, categoryAccountId } of targets) {
        const before = done
        ids.push(...merchant.transactionIds)
        const result = await assign(merchant.transactionIds, categoryAccountId, (count) => setProgress({ done: before + count, total }))
        done += merchant.transactionIds.length; updated += result.updated; skipped += result.skipped
        if (result.updated > 0 && merchant.suggestion?.categoryAccountId !== categoryAccountId) await remember(merchant.name, categoryAccountId).then((undo) => { forget.push(undo) }, () => undefined)
      }
      setNotice(`${localize("整理した取引")}: ${updated}${skipped > 0 ? ` ・ ${localize("変更できなかった取引")}: ${skipped}` : ''}`)
    } catch { setNotice(localize("途中で整理を続けられなくなりました。整理済みの分は保存されています。")) }
    finally { if (ids.length > 0) setFiled({ transactionIds: ids, forget }); await reload(); onChanged(); setProgress(null) }
  }

  const undo = async () => {
    if (!filed || !otherId) return
    const total = filed.transactionIds.length
    setProgress({ done: 0, total }); setNotice('')
    try {
      const { skipped } = await assign(filed.transactionIds, otherId, (done) => setProgress({ done, total }))
      for (const forget of filed.forget) await forget().catch(() => undefined)
      setNotice(skipped > 0 ? `${localize("変更できなかった取引")}: ${skipped}` : localize("整理を元に戻しました。"))
      setFiled(null)
    } catch { setNotice(localize("途中で整理を続けられなくなりました。整理済みの分は保存されています。")) }
    finally { await reload(); onChanged(); setProgress(null) }
  }

  const count = (merchants ?? []).reduce((sum, merchant) => sum + merchant.transactionIds.length, 0)
  const confidentCount = confident.reduce((sum, merchant) => sum + merchant.transactionIds.length, 0)
  const busy = progress !== null
  const { groups, unknown } = groupByCategory(merchants ?? [])
  const chosen = (items: readonly TidyMerchant[]) => items.filter((merchant) => choiceOf(merchant) !== '').map((merchant) => ({ merchant, categoryAccountId: choiceOf(merchant) }))
  const shopRow = (merchant: TidyMerchant) => <li key={merchant.key}>
    <div><strong title={merchant.name}>{merchant.name}</strong><small>{merchant.transactionIds.length}{localize("件の支払い")} ・ {yen(merchant.totalJpy)}</small></div>
    <select aria-label={`${merchant.name} — ${localize("カテゴリー")}`} disabled={busy} value={choiceOf(merchant)} onChange={(event) => setChoices((current) => ({ ...current, [merchant.key]: event.target.value }))}>
      <option value="">{merchant.suggestion ? localize("あとで決める") : localize("カテゴリーを選ぶ")}</option>
      {categories.map((category) => <option key={category.id} value={category.id}>{localize(category.name)}</option>)}
    </select>
  </li>
  return <section className="panel tidy-panel" aria-label={localize("お店ごとに整理")}>
    <header className="tidy-head">
      <div><h2>{localize("お店ごとに整理")}</h2><p>{localize("お店を一度選ぶと、過去の支払いもまとめて分類します。")}</p></div>
      <button type="button" className="secondary-btn" disabled={busy} onClick={onClose}>{localize("閉じる")}</button>
    </header>
    {notice && <p className="tidy-notice" role="status">{notice}{filed && otherId && !busy && <> <button type="button" className="secondary-btn" onClick={() => void undo()}>{localize("元に戻す")}</button></>}</p>}
    {progress && <div className="tidy-progress" role="progressbar" aria-label={localize("整理中")} aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}><span style={{ width: `${progress.total === 0 ? 0 : Math.round(progress.done / progress.total * 100)}%` }} /><small>{progress.done}/{progress.total}</small></div>}
    {failed ? <p className="empty-state" role="alert">{localize("取引を読み込めませんでした。")} <button type="button" className="secondary-btn" onClick={() => void reload()}>{localize("再読み込み")}</button></p>
      : merchants === null ? <p className="empty-state" role="status">{localize("読み込み中…")}</p>
        : merchants.length === 0 ? <p className="empty-state" role="status">{localize("未整理の支払いはありません。")}</p>
          : <>
            {confident.length > 0 && <div className="tidy-all">
              <span><strong>{confident.length}</strong> {localize("店の分類が分かりました")} <small>{confidentCount}/{count}{localize("件の支払い")}</small></span>
              <button type="button" className="primary-btn" disabled={busy} onClick={() => void file(confident.map((merchant) => ({ merchant, categoryAccountId: merchant.suggestion!.categoryAccountId })))}>{localize("提案どおりにまとめて整理")}</button>
            </div>}
            {groups.length > 0 && <p className="tidy-hint">{localize("お店の種類から推測しました。違うものだけ直して、グループごとに確定できます。")}</p>}
            {groups.map((group) => {
              const ready = chosen(group.merchants)
              const all = opened.has(group.categoryAccountId)
              return <section key={group.categoryAccountId} className="tidy-group" aria-label={localize(group.categoryName)}>
                <header>
                  <CategoryIcon name={group.categoryName} />
                  <div><h3>{localize(group.categoryName)}</h3><small>{group.merchants.length}{localize("店舗分")} ・ {group.count}{localize("件の支払い")} ・ {yen(group.totalJpy)}</small></div>
                  <button type="button" className="primary-btn" aria-label={`${localize(group.categoryName)} — ${localize("このグループをまとめて整理")}`} disabled={busy || ready.length === 0} onClick={() => void file(ready)}>{localize("このグループをまとめて整理")}</button>
                </header>
                <ul className="tidy-list">{(all ? group.merchants : group.merchants.slice(0, ROWS_PER_GROUP)).map(shopRow)}</ul>
                {!all && group.merchants.length > ROWS_PER_GROUP && <button type="button" className="secondary-btn tidy-more" onClick={() => setOpened((current) => new Set([...current, group.categoryAccountId]))}>{localize("続きを表示")} ({ROWS_PER_GROUP}/{group.merchants.length})</button>}
              </section>
            })}
            {unknown.length > 0 && <section className="tidy-group" aria-label={localize("分からなかったお店")}>
              <header>
                <CategoryIcon name={null} />
                <div><h3>{localize("分からなかったお店")}</h3><small>{localize("カテゴリーを選んだお店だけ整理します。")}</small></div>
                <button type="button" className="primary-btn" disabled={busy || chosen(unknown).length === 0} onClick={() => void file(chosen(unknown))}>{localize("選んだお店を整理")}</button>
              </header>
              <ul className="tidy-list">{unknown.slice(0, limit).map(shopRow)}</ul>
              {unknown.length > limit && <button type="button" className="secondary-btn tidy-more" onClick={() => setLimit((value) => value + ROWS_PER_STEP)}>{localize("続きを表示")} ({limit}/{unknown.length})</button>}
            </section>}
          </>}
  </section>
}
