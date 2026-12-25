import type { ImportPreviewDto } from '../../platform'
import { localize } from '../../i18n'
import { yen } from '../yen'

export function DuplicateReviewGate({ preview, onResolution }: { preview: ImportPreviewDto; onResolution: (candidateId: string, resolution: 'LINK' | 'KEEP_BOTH' | 'EXCLUDE') => void | Promise<void> }) {
  const affected = preview.candidates.filter((candidate) => candidate.duplicateMatch)
  const summary = preview.duplicateSummary
  if (!summary || (affected.length === 0 && summary.confirmedReplays === 0)) return null
  const unresolved = affected.filter((candidate) => candidate.duplicateMatch!.decision === 'UNRESOLVED')
  const resolveAll = async (resolution: 'KEEP_BOTH' | 'EXCLUDE') => { for (const candidate of unresolved) await onResolution(candidate.id, resolution) }
  const reasonLabel: Record<string, string> = { SAME_ACCOUNT: localize("同じ口座"), SAME_CURRENCY: localize("同じ通貨"), SAME_DIRECTION: localize("同じ入出金方向"), SAME_AMOUNT: localize("同じ金額"), SAME_EFFECTIVE_DATE: localize("同じ取引日"), SAME_NORMALIZED_TEXT: localize("支払先・摘要が一致"), OTHER_ACTIVE_REVIEW: localize("別の確認待ちにも存在") }
  return <section className="panel duplicate-review-gate" aria-label={localize(`${preview.source.originalFilename}の重複レビュー`)}>
    <div className="duplicate-file-summary"><strong>{localize("重複チェック")}</strong><span>{preview.candidates.length}{localize("候補:")} {summary.confirmedReplays}{localize("件は取込済み・")}{summary.likelyDuplicates}{localize("件は重複の可能性が高い・")}{summary.possibleDuplicates}{localize("件は要確認")}</span>{summary.overlapStart && <small>{localize("既存データとの重複期間:")} {summary.overlapStart} → {summary.overlapEnd}</small>}</div>
    {unresolved.length > 1 && <div className="duplicate-bulk-actions"><button type="button" className="secondary-btn" onClick={() => void resolveAll('KEEP_BOTH')}>{localize("未判定をすべて両方残す")} ({unresolved.length})</button><button type="button" className="secondary-btn" onClick={() => void resolveAll('EXCLUDE')}>{localize("未判定をすべて除外")} ({unresolved.length})</button></div>}
    {affected.map((candidate) => { const match = candidate.duplicateMatch!; const selected = match.decision === 'UNRESOLVED' ? undefined : match.decision; return <article className="duplicate-comparison" key={candidate.id}>
      <header><strong>{match.confidence === 'LIKELY' ? localize("重複の可能性が高い") : localize("重複の可能性あり")}</strong><span>{match.reasons.map((reason) => reasonLabel[reason] ?? reason).join(' + ')}</span></header>
      <div><section><small>{localize("今回の候補")}</small><b>{candidate.occurredOn} ・ {yen(candidate.amountJpy)}</b><span>{candidate.merchantRaw ?? candidate.descriptionRaw ?? localize("支払先なし")}</span><em>{preview.source.originalFilename}</em></section><section><small>{localize("既存または確認待ち")}</small><b>{match.occurredOn} ・ {yen(match.amountJpy)}</b><span>{match.payee ?? match.description ?? localize("支払先なし")}</span><em>{match.sourceFilename ?? match.matchedTransactionId ?? match.matchedCandidateId ?? localize("確認待ち")}</em></section></div>
      <footer role="group" aria-label={localize(`${candidate.id}の重複判定`)}><button type="button" aria-label={localize("追加証憑として紐付け")} aria-pressed={selected === 'LINK'} disabled={!match.matchedTransactionId} onClick={() => void onResolution(candidate.id, 'LINK')}>{localize("リンク")}</button><button type="button" aria-label={localize("別取引として両方残す")} aria-pressed={selected === 'KEEP_BOTH'} onClick={() => void onResolution(candidate.id, 'KEEP_BOTH')}>{localize("両方保持")}</button><button type="button" aria-label={localize("このソース行を除外")} aria-pressed={selected === 'EXCLUDE'} onClick={() => void onResolution(candidate.id, 'EXCLUDE')}>{localize("除外")}</button></footer>
    </article> })}
  </section>
}
