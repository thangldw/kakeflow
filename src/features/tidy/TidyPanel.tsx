import { useCallback, useEffect, useState } from 'react'
import { localize } from '../../i18n'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { HIGH_CONFIDENCE_CATEGORY_BPS } from '../classification/localCategorySuggestion'
import { isOtherExpenseId } from '../simple/quickAdd'
import { groupUncategorised, type TidyMerchant } from './tidyMerchants'
import './tidy.css'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`
const ROWS_PER_STEP = 20

interface Props {
  readonly accounts: readonly AccountDto[]
  readonly loadRows: () => Promise<readonly TransactionRowDto[]>
  /** Moves the payments to the category and reports how many changed. */
  readonly assign: (transactionIds: readonly string[], categoryAccountId: string, onProgress: (done: number) => void) => Promise<{ readonly updated: number; readonly skipped: number }>
  /** Remembers a choice the app could not have suggested, so the next import files it without asking. */
  readonly remember: (merchant: string, categoryAccountId: string) => Promise<void>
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
    setProgress({ done, total }); setNotice('')
    try {
      for (const { merchant, categoryAccountId } of targets) {
        const before = done
        const result = await assign(merchant.transactionIds, categoryAccountId, (count) => setProgress({ done: before + count, total }))
        done += merchant.transactionIds.length; updated += result.updated; skipped += result.skipped
        if (result.updated > 0 && merchant.suggestion?.categoryAccountId !== categoryAccountId) await remember(merchant.name, categoryAccountId).catch(() => undefined)
      }
      setNotice(`${localize("整理した取引")}: ${updated}${skipped > 0 ? ` ・ ${localize("変更できなかった取引")}: ${skipped}` : ''}`)
    } catch { setNotice(localize("途中で整理を続けられなくなりました。整理済みの分は保存されています。")) }
    finally { await reload(); onChanged(); setProgress(null) }
  }

  const count = (merchants ?? []).reduce((sum, merchant) => sum + merchant.transactionIds.length, 0)
  const confidentCount = confident.reduce((sum, merchant) => sum + merchant.transactionIds.length, 0)
  const busy = progress !== null
  return <section className="panel tidy-panel" aria-label={localize("お店ごとに整理")}>
    <header className="tidy-head">
      <div><h2>{localize("お店ごとに整理")}</h2><p>{localize("お店を一度選ぶと、過去の支払いもまとめて分類します。")}</p></div>
      <button type="button" className="secondary-btn" disabled={busy} onClick={onClose}>{localize("閉じる")}</button>
    </header>
    {notice && <p className="tidy-notice" role="status">{notice}</p>}
    {progress && <div className="tidy-progress" role="progressbar" aria-label={localize("整理中")} aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}><span style={{ width: `${progress.total === 0 ? 0 : Math.round(progress.done / progress.total * 100)}%` }} /><small>{progress.done}/{progress.total}</small></div>}
    {failed ? <p className="empty-state" role="alert">{localize("取引を読み込めませんでした。")} <button type="button" className="secondary-btn" onClick={() => void reload()}>{localize("再読み込み")}</button></p>
      : merchants === null ? <p className="empty-state" role="status">{localize("読み込み中…")}</p>
        : merchants.length === 0 ? <p className="empty-state" role="status">{localize("未整理の支払いはありません。")}</p>
          : <>
            {confident.length > 0 && <div className="tidy-all">
              <span><strong>{confident.length}</strong> {localize("店の分類が分かりました")} <small>{confidentCount}/{count}{localize("件")}</small></span>
              <button type="button" className="primary-btn" disabled={busy} onClick={() => void file(confident.map((merchant) => ({ merchant, categoryAccountId: merchant.suggestion!.categoryAccountId })))}>{localize("提案どおりにまとめて整理")}</button>
            </div>}
            <ul className="tidy-list">{merchants.slice(0, limit).map((merchant) => <li key={merchant.key}>
              <div><strong>{merchant.name}</strong><small>{merchant.transactionIds.length}{localize("件")} ・ {yen(merchant.totalJpy)}</small></div>
              <select aria-label={`${merchant.name} — ${localize("カテゴリー")}`} disabled={busy} value={choiceOf(merchant)} onChange={(event) => setChoices((current) => ({ ...current, [merchant.key]: event.target.value }))}>
                <option value="">{localize("カテゴリーを選ぶ")}</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{localize(category.name)}</option>)}
              </select>
              <button type="button" className="secondary-btn" aria-label={`${merchant.name} — ${localize("整理する")}`} disabled={busy || choiceOf(merchant) === ''} onClick={() => void file([{ merchant, categoryAccountId: choiceOf(merchant) }])}>{localize("整理する")}</button>
            </li>)}</ul>
            {merchants.length > limit && <button type="button" className="secondary-btn tidy-more" onClick={() => setLimit((value) => value + ROWS_PER_STEP)}>{localize("続きを表示")} ({limit}/{merchants.length})</button>}
          </>}
  </section>
}
