import { localize } from '../../i18n'
import type { PostingDecisionDto } from '../../platform/types'

/** Above this many candidates across several files, each file starts folded so the page stays responsive. */
export const FOLD_REVIEWS_ABOVE = 60
/** Rows drawn per file at a time; every row is still covered by "approve all" and by posting. */
export const REVIEW_ROWS_PER_STEP = 50

/** What one file's review exposes to the toolbar that acts on every file. */
export interface ImportReviewHandle {
  readonly total: number
  readonly eligible: number
  readonly approved: number
  readonly suggestions: number
  /** Every candidate is approved and valid, so the file can be posted. */
  readonly ready: boolean
  readonly decisions: readonly PostingDecisionDto[]
  readonly applySuggestions: () => void
  readonly approveAll: () => void
}

interface Props {
  readonly handles: readonly ImportReviewHandle[]
  readonly busy: boolean
  readonly onPostReady: () => void
}

/** Sticky bar over the file reviews. Each step is a separate click: categories, approval, then posting. */
export function ImportBatchToolbar({ handles, busy, onPostReady }: Props) {
  const sum = (pick: (handle: ImportReviewHandle) => number) => handles.reduce((total, handle) => total + pick(handle), 0)
  const total = sum((handle) => handle.total)
  const approved = sum((handle) => handle.approved)
  const eligible = sum((handle) => handle.eligible)
  const suggestions = sum((handle) => handle.suggestions)
  const ready = handles.filter((handle) => handle.ready).length
  return <section className="panel import-batch-toolbar" aria-label={localize("まとめて確認")}>
    <div><strong>{localize("まとめて確認")}</strong><small>{approved}/{total}{localize("件承認済み")}</small>
      {eligible < total && <small className="import-batch-blocked">{localize("判定・確認が必要な取引")}: {total - eligible}</small>}</div>
    <div className="import-batch-actions">
      <button type="button" className="secondary-btn" disabled={busy || suggestions === 0} onClick={() => handles.forEach((handle) => handle.applySuggestions())}>{localize("カテゴリー候補をまとめて適用")} ({suggestions})</button>
      <button type="button" className="secondary-btn" disabled={busy || eligible === 0 || approved === eligible} onClick={() => handles.forEach((handle) => handle.approveAll())}>{localize("すべてのファイルを承認")}</button>
      <button type="button" className="primary-btn" disabled={busy || ready === 0} onClick={onPostReady}>{busy ? localize("処理中…") : <>{localize("承認済みファイルを台帳へ反映")} ({ready})</>}</button>
    </div>
  </section>
}
