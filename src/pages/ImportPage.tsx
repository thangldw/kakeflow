import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, FileCheck2, FileText, Import, MoreHorizontal } from 'lucide-react'
import { importItems } from '../data'
import { previewImportFiles, sha256Text, takeFileInputSelection } from '../features/import/importService'
import type { ImportPreview } from '../features/import/importService'
import { mapParsedImportToStartImport } from '../features/import/importMapper'
import { buildReceiptImport } from '../features/import/receiptText'
import { paddleOcrDocument, paddleOcrRenderedPdfPages } from '../features/import/paddleOcr'
import { parseRakutenStatementPdf } from '../features/import/rakutenStatementPdf'
import { mapPortfolioSnapshotImport } from '../features/investments/portfolioPlatform'
import { mapBrokerageEventsImport } from '../features/investments/brokeragePlatform'
import { mapAggregateAssetSnapshotImport } from '../features/investments/aggregateAssetHistoryPlatform'
import { suggestBillDeadline } from '../features/reminders/billDeadline'
import type { BillDeadlineSuggestion } from '../features/reminders/billDeadline'
import { PdfPasswordPrompt } from '../features/source-viewer/PdfPasswordPrompt'
import type { PdfPasswordStatus } from '../features/source-viewer/protectedPdfPlatform'
import type { AggregateAssetSnapshotCandidate, BrokerageEventCandidate, CustomColumnRole, CustomDelimitedPreview, PortfolioSnapshotCandidate } from '../ingestion'
import { attachGoogleDriveInboxIdentity, googleDriveInboxFileIsImmutable, googleDriveInboxStateLabel, isGoogleDriveInboxPreviewable, retainActiveGoogleDrivePreviews } from '../features/import/googleDriveInbox'
import { attachGmailInboxIdentity, gmailInboxFileIsImmutable, gmailInboxStateLabel, isGmailInboxPreviewable, retainActiveGmailPreviews } from '../features/import/gmailInbox'
import { CustomParserRescueDialog } from '../features/parser-profiles/CustomParserRescueDialog'
import { PendingImportHandoffPanel } from '../features/import/PendingImportHandoffPanel'
import { googleDriveSyncEventPlatform } from '../features/import/googleDriveSyncEventPlatform'
import { gmailSyncEventPlatform } from '../features/import/gmailSyncEventPlatform'
import { PostingEntryEditor } from '../features/import/PostingEntryEditor'
import { ReceiptReviewPanel } from '../features/import/ReceiptReviewPanel'
import { validatePostingDecision } from '../features/import/receiptSplitPosting'
import { HIGH_CONFIDENCE_CATEGORY_BPS, suggestLocalCategory } from '../features/classification/localCategorySuggestion'
import type { LocalCategorySuggestion } from '../features/classification/localCategorySuggestion'
import { delimitedParserProfilePlatform } from '../features/parser-profiles/delimitedParserProfilePlatform'
import type { DelimitedParserProfileDto } from '../features/parser-profiles/delimitedParserProfilePlatform'
import { parseCustomDelimitedBytes } from '../ingestion'
import { platformClient } from '../platform'
import type { AccountDto, ClassificationRuleDto, ExtractedDocumentDto, GmailInboxItemDto, GoogleDriveInboxItemDto, HouseholdMemberDto, ImportPreviewDto, ImportRunCountsDto, PendingReviewRunDto, PostingDecisionDto, ReceiptMatchSuggestionDto, TransactionRowDto, WatchedFileInboxCountsDto, WatchedFileInboxItemDto, WatchedFolderDto } from '../platform'
import { localize, localizeName, useI18n } from '../i18n'
import { showToast } from '../toast'
import { directionLabel, transactionTypeLabel } from '../displayLabels'
import { bindingForReviewSource, filterReviewAccountOptions, filterReviewParserOptions, isReviewConnectorResolutionValid, isStagedReviewBindingValid } from '../features/connectors/connectorBindingModel'
import type { ReviewInboxRows } from '../features/connectors/connectorBindingModel'
import type { ConnectorBindingDto } from '../platform/types'
import { FOLD_REVIEWS_ABOVE, ImportBatchToolbar, REVIEW_ROWS_PER_STEP } from '../features/import/ImportBatchToolbar'
import type { ImportReviewHandle } from '../features/import/ImportBatchToolbar'
import { SimpleReviewControls } from '../features/simple/pages/SimpleReviewControls'
import { SimpleImport } from '../features/simple/pages/SimpleImport'
import { loadRememberedImportAccounts, rememberImportAccount } from '../features/import/rememberedImportAccounts'
import { STANDARD_IMPORT_ACCOUNT_REQUIREMENTS, builtInAdapterVersion, dedicatedBrokerageImport, eligibleMoneyForwardAccounts, hasCompatibleStandardImportAccount, hasCompleteMoneyForwardMapping, importAccountDescriptionId, isBrokerageTransactionAdapter, moneyForwardInstitutions } from '../features/import/importAccountRequirements'
import { applyClassificationRuleToDecision, applyLocalCategorySuggestionToDecision, clearClassificationProvenance, decisionUsesCategory, eligibleClassificationDecision, initialPostingDraft, matchingClassificationRule } from '../features/import/postingDecisions'
import type { PostingDraft } from '../features/import/postingDecisions'
import { yen } from './yen'
import { ALL_ATTRIBUTION_SCOPE } from './attributionScope'
import { PageHeader } from './PageHeader'
import { aggregateAssetHistoryPlatform, brokeragePlatform, portfolioPlatform, protectedPdfPlatform } from './platforms'

const hasRakutenStatementMismatch = (item: Pick<ImportPreview, 'issues'>) => item.issues.some((issue) => issue.code === 'RAKUTEN_PDF_TOTAL_MISMATCH')
const customColumnRoleLabels: Readonly<Record<CustomColumnRole, string>> = {
  DATE: '取引日', DESCRIPTION: '摘要', PAYEE: '支払先', EXTERNAL_ID: '外部ID',
  ACCOUNT_HINT: '口座ヒント', SIGNED_AMOUNT: '符号付き金額', DEBIT_AMOUNT: '支出額', CREDIT_AMOUNT: '収入額',
}

function LocalCategorySuggestionView({ suggestion, merchantLabel, selected, onApply }: { suggestion: LocalCategorySuggestion; merchantLabel: string; selected: boolean; onApply: () => void }) {
  const { locale, text } = useI18n()
  const confidence = Math.round(suggestion.confidenceBps / 100)
  const source = text(suggestion.source === 'HISTORY' ? "確定済み履歴から提案" : "ローカルキーワードから提案")
  const reason = suggestion.source === 'HISTORY'
    ? locale === 'ja' ? `${suggestion.sampleCount}件の類似取引・${suggestion.historySharePercent ?? 0}%がこのカテゴリー${suggestion.amountConsistent === false ? '・金額差を考慮済み' : ''}` : locale === 'vi' ? `${suggestion.sampleCount} giao dịch tương tự; ${suggestion.historySharePercent ?? 0}% thuộc danh mục này${suggestion.amountConsistent === false ? '; đã giảm độ tin cậy do chênh lệch số tiền' : ''}` : `${suggestion.sampleCount} similar transactions; ${suggestion.historySharePercent ?? 0}% used this category${suggestion.amountConsistent === false ? '; confidence reduced for the amount difference' : ''}`
    : locale === 'ja' ? `キーワード「${suggestion.matchedKeyword ?? ''}」に一致` : locale === 'vi' ? `Khớp từ khóa “${suggestion.matchedKeyword ?? ''}”` : `Matched keyword “${suggestion.matchedKeyword ?? ''}”`
  return <div className="classification-rule-suggestion classification-local-suggestion"><span><strong>{source}</strong><small>{suggestion.categoryName} ・ {text("信頼度")} {confidence}%</small><small>{reason} ・ {text("端末内だけで判定")}</small></span><button type="button" className="mini-btn" aria-label={`${merchantLabel} — ${text("ローカルカテゴリー候補を適用")}`} disabled={selected} onClick={onApply}>{selected ? text("選択済み") : text("提案を適用")}</button></div>
}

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

function ImportReviewSection({ simple, stagedImport, accounts, householdId, busy, isReceipt, recovered, sourceCompletionBlocked, bindingValid, foldable, onHandle, onRollback, onCommit, onReceiptLinked }: { simple: boolean; stagedImport: ImportPreviewDto; accounts: readonly AccountDto[]; householdId: string; busy: boolean; isReceipt: boolean; recovered: boolean; sourceCompletionBlocked: boolean; bindingValid: boolean; foldable: boolean; onHandle: (runId: string, handle: ImportReviewHandle | null) => void; onRollback: () => void; onCommit: (decisions: readonly PostingDecisionDto[]) => void; onReceiptLinked: () => Promise<void> }) {
  const { text } = useI18n()
  const [drafts, setDrafts] = useState<Record<string, PostingDraft>>(() => Object.fromEntries(stagedImport.candidates.map((candidate) => [candidate.id, initialPostingDraft(candidate, accounts, householdId)])))
  const [openChoice, setOpenChoice] = useState<boolean | null>(null)
  const [detailed, setDetailed] = useState<ReadonlySet<string>>(() => new Set())
  const [rowLimit, setRowLimit] = useState(REVIEW_ROWS_PER_STEP)
  const open = openChoice ?? !foldable
  const [receiptMatches, setReceiptMatches] = useState<Record<string, readonly ReceiptMatchSuggestionDto[]>>({})
  const [receiptSelections, setReceiptSelections] = useState<Record<string, string>>({})
  const [matchingCandidate, setMatchingCandidate] = useState<string | null>(null)
  const [classificationRules, setClassificationRules] = useState<readonly ClassificationRuleDto[]>([])
  const [classificationHistory, setClassificationHistory] = useState<readonly TransactionRowDto[]>([])
  const [classificationLoadFailed, setClassificationLoadFailed] = useState(false)
  const [classificationHistoryLoadFailed, setClassificationHistoryLoadFailed] = useState(false)
  const [classificationNotices, setClassificationNotices] = useState<Record<string, string>>({})
  const [applyingClassification, setApplyingClassification] = useState<string | null>(null)
  const classificationLoadStarted = useRef(false)
  const draftsRef = useRef(drafts)
  draftsRef.current = drafts
  useEffect(() => {
    setDrafts((current) => Object.fromEntries(Object.entries(current).map(([candidateId, draft]) => {
      const match = stagedImport.candidates.find((candidate) => candidate.id === candidateId)?.duplicateMatch
      const duplicateResolution = match && match.decision !== 'UNRESOLVED' ? match.decision : undefined
      return [candidateId, { ...draft, approved: duplicateResolution === draft.decision.duplicateResolution ? draft.approved : false, decision: { ...draft.decision, duplicateResolution } }]
    })))
  }, [stagedImport.candidates])
  const hasEligibleClassificationCandidates = Object.values(drafts).some((draft) => eligibleClassificationDecision(draft.decision, accounts))
  useEffect(() => {
    if (!hasEligibleClassificationCandidates || classificationLoadStarted.current) return
    classificationLoadStarted.current = true
    let active = true
    void platformClient.listClassificationRules(householdId)
      .then((rules) => { if (active) { setClassificationRules(rules); setClassificationLoadFailed(false) } })
      .catch(() => { if (active) { setClassificationRules([]); setClassificationLoadFailed(true) } })
    return () => { active = false }
  }, [hasEligibleClassificationCandidates, householdId])
  useEffect(() => {
    if (!hasEligibleClassificationCandidates) return
    let active = true
    void platformClient.queryTransactions({ householdId, attributionScope: ALL_ATTRIBUTION_SCOPE, accountingBasis: 'ACCRUAL', calculationTargetFilter: 'INCLUDED', page: 1, pageSize: 100 })
      .then((page) => { if (active) { setClassificationHistory(page.items); setClassificationHistoryLoadFailed(false) } })
      .catch(() => { if (active) { setClassificationHistory([]); setClassificationHistoryLoadFailed(true) } })
    return () => { active = false }
  }, [hasEligibleClassificationCandidates, householdId])
  useEffect(() => {
    let active = true
    if (!isReceipt) return
    void Promise.all(stagedImport.candidates.map(async (candidate) => [candidate.id, await platformClient.suggestReceiptMatches(householdId, candidate.id)] as const)).then((items) => {
      if (!active) return
      const matches = Object.fromEntries(items); setReceiptMatches(matches)
      setReceiptSelections(Object.fromEntries(items.filter(([, suggestions]) => suggestions[0]).map(([candidateId, suggestions]) => [candidateId, suggestions[0].transactionId])))
    }).catch(() => { if (active) setReceiptMatches({}) })
    return () => { active = false }
  }, [householdId, isReceipt, stagedImport])
  const linkReceipt = async (candidateId: string) => {
    const transactionId = receiptSelections[candidateId]; if (!transactionId) return
    setMatchingCandidate(candidateId)
    try { await platformClient.confirmReceiptMatch(householdId, candidateId, transactionId); await onReceiptLinked() }
    catch { /* The native command revalidates atomically; keep the candidate reviewable on failure. */ }
    finally { setMatchingCandidate(null) }
  }
  const updateDecision = (candidateId: string, change: (decision: PostingDecisionDto) => PostingDecisionDto) => setDrafts((current) => {
    const draft = current[candidateId]
    return !draft ? current : { ...current, [candidateId]: { ...draft, approved: false, touched: true, decision: clearClassificationProvenance(change(draft.decision)) } }
  })
  const localSuggestionFor = (candidateId: string, draft: PostingDraft): LocalCategorySuggestion | null => {
    const candidate = stagedImport.candidates.find((item) => item.id === candidateId)
    return suggestLocalCategory({ merchant: draft.decision.payee, description: draft.decision.description, transactionType: draft.decision.transactionType, amountJpy: candidate?.amountJpy }, classificationHistory, accounts)
  }
  const applyLocalSuggestion = (candidateId: string, suggestion: LocalCategorySuggestion) => {
    const latest = draftsRef.current[candidateId]
    if (!latest || !eligibleClassificationDecision(latest.decision, accounts)) return
    const decision = applyLocalCategorySuggestionToDecision(latest.decision, suggestion, accounts)
    if (!decision) return
    setDrafts((current) => current[candidateId] !== latest ? current : { ...current, [candidateId]: { ...latest, approved: false, touched: true, decision } })
    setClassificationNotices((current) => ({ ...current, [candidateId]: localize("ローカル候補を適用しました。承認はまだ行われていません。") }))
  }
  const applyRuleSuggestion = async (candidateId: string) => {
    const draft = drafts[candidateId]
    if (!draft || !eligibleClassificationDecision(draft.decision, accounts)) return
    const expectedPayee = draft.decision.payee
    const expectedDescription = draft.decision.description
    setApplyingClassification(candidateId)
    setClassificationNotices((current) => ({ ...current, [candidateId]: '' }))
    try {
      const preview = await platformClient.previewClassificationRules({ householdId, merchant: expectedPayee, description: expectedDescription })
      const rule = preview.matches.find((candidate) => candidate.id === preview.winningRuleId)
      if (!rule) throw new Error('NO_CURRENT_RULE')
      const latest = draftsRef.current[candidateId]
      if (!latest || latest.decision.payee !== expectedPayee || latest.decision.description !== expectedDescription) throw new Error('DRAFT_CHANGED')
      const decision = applyClassificationRuleToDecision(latest.decision, rule, accounts)
      if (!decision) throw new Error('INELIGIBLE_DRAFT')
      setDrafts((current) => {
        if (current[candidateId] !== latest) return current
        return { ...current, [candidateId]: { ...latest, approved: false, touched: true, decision } }
      })
      setClassificationRules((current) => [...current.filter((candidate) => candidate.id !== rule.id), rule])
      setClassificationNotices((current) => ({ ...current, [candidateId]: localize(`${rule.name} を適用しました。承認はまだ行われていません。`) }))
    } catch {
      setClassificationNotices((current) => ({ ...current, [candidateId]: localize("ルールを再確認できませんでした。候補は変更せず、手動で確認できます。") }))
    } finally { setApplyingClassification(null) }
  }
  const applyAllClassificationSuggestions = () => {
    let appliedCount = 0
    let localAppliedCount = 0
    const nextDrafts = Object.fromEntries(Object.entries(draftsRef.current).map(([candidateId, draft]) => {
      if (draft.touched || !eligibleClassificationDecision(draft.decision, accounts)) return [candidateId, draft]
      const rule = matchingClassificationRule(classificationRules, draft.decision.payee, draft.decision.description)
      const localSuggestion = rule ? null : localSuggestionFor(candidateId, draft)
      if (!rule && (!localSuggestion || localSuggestion.confidenceBps < HIGH_CONFIDENCE_CATEGORY_BPS)) return [candidateId, draft]
      const decision = rule ? applyClassificationRuleToDecision(draft.decision, rule, accounts) : applyLocalCategorySuggestionToDecision(draft.decision, localSuggestion!, accounts)
      if (!decision) return [candidateId, draft]
      appliedCount += 1
      if (!rule) localAppliedCount += 1
      return [candidateId, { ...draft, approved: false, touched: true, decision }]
    }))
    if (appliedCount > 0) {
      setDrafts(nextDrafts)
      const notice = localAppliedCount === 0
        ? `${appliedCount}件にルール候補を適用しました。承認はまだ行われていません。`
        : `${appliedCount}件にカテゴリー候補を適用しました。承認はまだ行われていません。`
      setClassificationNotices((current) => ({ ...current, all: localize(notice) }))
    }
  }
  const accountIds = new Set(accounts.map((account) => account.id))
  const approved = stagedImport.candidates.every((candidate) => {
    const draft = drafts[candidate.id]
    const duplicateResolved = !candidate.duplicateMatch || Boolean(draft?.decision.duplicateResolution)
    return Boolean(duplicateResolved && draft?.approved && !draft.error && validatePostingDecision(draft.decision, { candidateAmountJpy: candidate.amountJpy, accountIds, expectedCandidateId: candidate.id }).valid)
  })
  const decisions = stagedImport.candidates.map((candidate) => drafts[candidate.id]?.decision).filter((decision): decision is PostingDecisionDto => Boolean(decision))
  const sourceOnly = stagedImport.candidates.length === 0
  const postingError = Object.values(drafts).find((draft) => draft.error)?.error
  const untouchedSuggestionCount = useMemo(() => Object.entries(drafts).filter(([candidateId, draft]) => {
    if (draft.touched || !eligibleClassificationDecision(draft.decision, accounts)) return false
    if (matchingClassificationRule(classificationRules, draft.decision.payee, draft.decision.description)) return true
    return (localSuggestionFor(candidateId, draft)?.confidenceBps ?? 0) >= HIGH_CONFIDENCE_CATEGORY_BPS
  }).length, [drafts, classificationRules, classificationHistory, accounts, stagedImport]) // eslint-disable-line react-hooks/exhaustive-deps
  const bulkApprovalEligibleIds = new Set(stagedImport.candidates.filter((candidate) => {
    const draft = drafts[candidate.id]
    const duplicateResolved = !candidate.duplicateMatch || Boolean(draft?.decision.duplicateResolution)
    return Boolean(duplicateResolved && draft && !draft.error && validatePostingDecision(draft.decision, { candidateAmountJpy: candidate.amountJpy, accountIds, expectedCandidateId: candidate.id }).valid)
  }).map((candidate) => candidate.id))
  const bulkApprovedCount = [...bulkApprovalEligibleIds].filter((candidateId) => drafts[candidateId]?.approved).length
  const allEligibleApproved = bulkApprovalEligibleIds.size > 0 && bulkApprovedCount === bulkApprovalEligibleIds.size
  const setAllEligibleApprovals = (checked: boolean) => setDrafts((current) => Object.fromEntries(Object.entries(current).map(([candidateId, draft]) => [candidateId, bulkApprovalEligibleIds.has(candidateId) ? { ...draft, approved: checked } : draft])))
  const runId = stagedImport.summary.runId
  const actionable = bindingValid && !postingError && !sourceOnly
  // Re-registered whenever the drafts behind it change, so the toolbar always acts on what is on screen.
  useEffect(() => {
    onHandle(runId, actionable ? {
      total: stagedImport.candidates.length, eligible: bulkApprovalEligibleIds.size, approved: bulkApprovedCount, suggestions: untouchedSuggestionCount,
      ready: approved && decisions.length === stagedImport.candidates.length, decisions,
      applySuggestions: applyAllClassificationSuggestions, approveAll: () => setAllEligibleApprovals(true),
    } : null)
  }, [runId, actionable, drafts, stagedImport, accounts, classificationRules, classificationHistory, onHandle]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onHandle(runId, null), [runId, onHandle])
  if (!bindingValid) return <section className="panel review-panel"><div className="panel-head"><div><h2>{stagedImport.source.originalFilename}</h2><p>{stagedImport.candidates.length}{localize("件の候補・原本は暗号化済み")}</p></div><b>{localize("対応付けが必要")}</b></div><p role="status">{localize("対応付けを再確認してください。口座または読み取りプロファイルが変更されています。")}</p><div className="review-actions"><button className="secondary-btn" disabled={busy} onClick={onRollback}>{localize("取り消す")}</button><button className="primary-btn" disabled>{sourceOnly ? localize("原本処理を完了") : localize("承認済みを台帳へ反映")}</button></div></section>

  if (postingError) return <section className="panel review-panel"><div className="panel-head"><div><h2>{stagedImport.source.originalFilename}</h2><p>{stagedImport.candidates.length}{localize("件の候補")}{recovered ? localize("・再起動後に復元") : ''}</p></div><b>{recovered ? localize("復元済み") : localize("確認")}</b></div><p className="empty-state" role="alert">{postingError}</p><div className="review-actions"><span>{localize("口座設定の修正後に再度開くか、取り消してください。")}</span><button className="secondary-btn" disabled={busy} onClick={onRollback}>{busy ? localize("処理中…") : localize("取り消す")}</button></div></section>
  if (sourceOnly && sourceCompletionBlocked) return <section className="panel review-panel"><div className="panel-head"><div><h2>{stagedImport.source.originalFilename}</h2><p>{localize("投資・資産データ")}{recovered ? localize("・再起動後に復元") : ''}</p></div><b>{recovered ? localize("復元済み") : localize("確認")}</b></div><p className="empty-state" role="alert">{localize("専用データの保存が完了する前に中断されました。この取込を取り消し、原本ファイルを再度取り込んでください。")}</p><div className="review-actions"><span>{localize("未保存の投資データを完了済みとして扱いません。")}</span><button className="secondary-btn" disabled={busy} onClick={onRollback}>{busy ? localize("処理中…") : localize("取り消して再取込")}</button></div></section>

  if (!open) return <section className="panel review-panel review-panel-folded"><div><h2>{stagedImport.source.originalFilename}</h2><p>{bulkApprovedCount}/{stagedImport.candidates.length}{localize("件承認済み")}</p></div><button type="button" className="secondary-btn" aria-expanded={false} aria-label={`${stagedImport.source.originalFilename} — ${localize("明細を開く")}`} onClick={() => setOpenChoice(true)}>{localize("明細を開く")}</button></section>

  return <section className="panel review-panel"><div className="panel-head"><div><h2>{stagedImport.source.originalFilename}</h2><p>{stagedImport.candidates.length}{localize("件の候補・原本は暗号化済み")}{recovered ? localize("・再起動後に復元") : ''}</p></div>{foldable && <button type="button" className="secondary-btn" aria-expanded onClick={() => setOpenChoice(false)}>{localize("明細を閉じる")}</button>}<b>{recovered ? localize("復元済み") : localize("確認")}</b></div>{hasEligibleClassificationCandidates && <div className="classification-review-toolbar"><span><strong>{localize("分類ルール候補")}</strong><small>{localize("保存済みルール、確定済み履歴、端末内キーワードの順で提案します。承認や台帳反映は自動で行いません。")}</small></span><button type="button" className="secondary-btn" disabled={untouchedSuggestionCount === 0} onClick={applyAllClassificationSuggestions}>{localize("未編集の候補に一括適用（")}{untouchedSuggestionCount}{localize("件）")}</button>{classificationLoadFailed && <small role="status">{localize("保存済みルールを読み込めませんでした。履歴とキーワードによる候補は引き続き利用できます。")}</small>}{classificationHistoryLoadFailed && <small role="status">{localize("取引履歴を読み込めませんでした。保存済みルールとキーワードで提案します。")}</small>}{classificationNotices.all && <small role="status">{classificationNotices.all}</small>}</div>}{!sourceOnly && <div className="candidate-approval-toolbar"><label><input aria-label={localize("すべての承認可能な候補を承認")} type="checkbox" checked={allEligibleApproved} disabled={bulkApprovalEligibleIds.size === 0 || busy} onChange={(event) => setAllEligibleApprovals(event.target.checked)} /><span>{localize("すべて承認")}</span></label><small>{bulkApprovedCount}/{bulkApprovalEligibleIds.size}{localize("件承認済み")}{bulkApprovalEligibleIds.size < stagedImport.candidates.length ? localize(`・未解決の${stagedImport.candidates.length - bulkApprovalEligibleIds.size}件は対象外`) : ''}</small></div>}<div className="candidate-review-list">{stagedImport.candidates.slice(0, rowLimit).map((candidate) => { const draft = drafts[candidate.id]; const draftValid = validatePostingDecision(draft.decision, { candidateAmountJpy: candidate.amountJpy, accountIds, expectedCandidateId: candidate.id }).valid; return <div className={`candidate-review-row candidate-review-edit${detailed.has(candidate.id) ? ' is-detailed' : ''}`} key={candidate.id}><ReceiptReviewPanel candidate={candidate} decision={draft.decision} accounts={accounts} onDecisionChange={(decision) => updateDecision(candidate.id, () => decision)} /><label><input aria-label={localize(`${candidate.merchantRaw ?? candidate.descriptionRaw ?? candidate.id}を承認`)} type="checkbox" checked={draft.approved} disabled={!draftValid} onChange={(event) => setDrafts((current) => ({ ...current, [candidate.id]: { ...current[candidate.id], approved: event.target.checked } }))} /><span>{localize("承認")}</span></label><div><input aria-label={localize(`${candidate.id}の支払先`)} value={draft.decision.payee ?? ''} onChange={(event) => updateDecision(candidate.id, (decision) => ({ ...decision, payee: event.target.value || null }))} /><span>{candidate.occurredOn} ・ {directionLabel(candidate.direction, text)} ・ {yen(candidate.amountJpy)}</span>{candidate.institutionRaw && <small>{candidate.institutionRaw} ・ {[candidate.categoryMajorRaw, candidate.categoryMinorRaw].filter(Boolean).join(' / ')}{candidate.externalTransactionId ? ` ・ ID ${candidate.externalTransactionId}` : ''}</small>}</div><select aria-label={localize(`${candidate.id}の取引種別`)} value={draft.decision.transactionType} onChange={(event) => updateDecision(candidate.id, (decision) => ({ ...decision, transactionType: event.target.value }))}>{['EXPENSE', 'CARD_PURCHASE', 'CARD_PAYMENT', 'INCOME', 'REFUND', 'ADJUSTMENT', 'TRANSFER'].map((type) => <option key={type} value={type}>{transactionTypeLabel(type, text)}</option>)}</select><PostingEntryEditor candidateId={candidate.id} candidateAmountJpy={candidate.amountJpy} decision={draft.decision} accounts={accounts} onChange={(decision) => updateDecision(candidate.id, () => decision)} /><label className="review-calculation"><input type="checkbox" checked={draft.decision.calculationTarget} disabled={candidate.suggestedTransactionType === 'TRANSFER'} onChange={(event) => updateDecision(candidate.id, (decision) => ({ ...decision, calculationTarget: event.target.checked }))} /><span>{localize("家計集計に含める")}</span></label>{eligibleClassificationDecision(draft.decision, accounts) && (() => { const rule = matchingClassificationRule(classificationRules, draft.decision.payee, draft.decision.description); const localSuggestion = rule ? null : localSuggestionFor(candidate.id, draft); const ruleNotice = classificationNotices[candidate.id]; return rule ? <div className="classification-rule-suggestion"><span><strong>{rule.name}</strong><small>{rule.categoryName}{rule.labels.length > 0 ? ` ・ ${rule.labels.join(' / ')}` : ''}{rule.tags.length > 0 ? ` ・ #${rule.tags.join(' #')}` : ''}</small></span><button type="button" className="mini-btn" aria-label={localize(`${candidate.merchantRaw ?? candidate.descriptionRaw ?? candidate.id}の分類ルール候補を適用`)} disabled={applyingClassification === candidate.id} onClick={() => void applyRuleSuggestion(candidate.id)}>{applyingClassification === candidate.id ? localize("再確認中…") : draft.decision.classificationRuleId === rule.id ? localize("適用済み・再確認") : localize("提案を適用")}</button>{ruleNotice && <small role="status">{ruleNotice}</small>}</div> : localSuggestion ? <><LocalCategorySuggestionView suggestion={localSuggestion} merchantLabel={candidate.merchantRaw ?? candidate.descriptionRaw ?? candidate.id} selected={decisionUsesCategory(draft.decision, localSuggestion.categoryAccountId, accounts) && draft.touched} onApply={() => applyLocalSuggestion(candidate.id, localSuggestion)} />{ruleNotice && <small className="classification-rule-notice" role="status">{ruleNotice}</small>}</> : ruleNotice ? <small className="classification-rule-notice" role="status">{ruleNotice}</small> : null })()}{isReceipt && (receiptMatches[candidate.id]?.length ?? 0) > 0 && <div className="receipt-match-review"><strong>{localize("既存取引の候補")}</strong><select aria-label={localize(`${candidate.id}のレシート紐付け候補`)} value={receiptSelections[candidate.id] ?? ''} onChange={(event) => setReceiptSelections((current) => ({ ...current, [candidate.id]: event.target.value }))}>{receiptMatches[candidate.id].map((match) => <option key={match.transactionId} value={match.transactionId}>{match.occurredOn} ・ {match.payee ?? match.description ?? match.transactionId} ・ {yen(match.amountJpy)} ・ {Math.round(match.scoreBps / 100)}%</option>)}</select><button className="mini-btn" disabled={matchingCandidate === candidate.id} onClick={() => void linkReceipt(candidate.id)}>{matchingCandidate === candidate.id ? localize("紐付け中…") : localize("新規支出を作らず証憑として紐付け")}</button><small>{localize("金額一致・日付差3日以内の確定済み支出だけを表示します。自動紐付けはしません。")}</small></div>}{simple && <SimpleReviewControls decision={draft.decision} accounts={accounts} name={candidate.merchantRaw ?? candidate.descriptionRaw ?? candidate.id} detailed={detailed.has(candidate.id)} onDecision={(decision) => updateDecision(candidate.id, () => decision)} onToggle={() => setDetailed((current) => { const next = new Set(current); if (!next.delete(candidate.id)) next.add(candidate.id); return next })} />}{candidate.issues.length > 0 && <small>{candidate.issues.map((issue) => localize(issue)).join(', ')}</small>}</div> })}{stagedImport.candidates.length > rowLimit && <button type="button" className="secondary-btn candidate-review-more" onClick={() => setRowLimit((value) => value + REVIEW_ROWS_PER_STEP)}>{localize("続きを表示")} ({rowLimit}/{stagedImport.candidates.length})</button>}{sourceOnly && <p className="empty-state">{localize("台帳候補のない原本処理です。内容を確認して完了するか、取り消してください。")}</p>}</div><div className="review-actions"><span>{sourceOnly ? localize("台帳へ取引は追加されません") : approved ? localize("全候補を承認済み") : localize("各候補の口座と種別を確認して承認してください")}</span><button className="secondary-btn" disabled={busy} onClick={onRollback}>{localize("取り消す")}</button><button className="primary-btn" disabled={busy || !approved || decisions.length !== stagedImport.candidates.length} onClick={() => onCommit(decisions)}>{busy ? localize("処理中…") : sourceOnly ? localize("原本処理を完了") : localize("承認済みを台帳へ反映")}</button></div></section>
}

interface DurableFolderInboxView {
  readonly items: readonly WatchedFileInboxItemDto[]
  readonly counts: WatchedFileInboxCountsDto | null
  readonly autoScan: boolean
  readonly busy: boolean
  setAutoScan(enabled: boolean): void
  refresh(hydrate?: boolean): Promise<void>
  retry(itemId: string): Promise<void>
  ignore(itemId: string): Promise<void>
}

const demoImportCandidates = [
  { date: '2026-07-23', description: '成城石井', category: '食費', amount: -13_876, suggestion: 'ルール一致', tone: 'ok' },
  { date: '2026-07-20', description: 'JR EAST', category: '交通', amount: -2_180, suggestion: '重複の可能性', tone: 'warn' },
  { date: '2026-07-18', description: 'MUFG → SBI', category: '資金移動', amount: -120_000, suggestion: '振替の可能性', tone: 'info' },
] as const

function ImportInboxDemo({ inputRef, onPick, busy, processFiles }: { inputRef: React.Ref<HTMLInputElement>; onPick: () => void; busy: boolean; processFiles: (files: FileList | readonly File[]) => Promise<void> }) {
  const [selected, setSelected] = useState(importItems[1].file)
  const [posted, setPosted] = useState<ReadonlySet<string>>(() => new Set([importItems[3].file]))
  const active = importItems.find((item) => item.file === selected) ?? importItems[0]
  const isPosted = posted.has(active.file)
  return <><PageHeader eyebrow={localize("データ取り込み")} title={localize("インポート Inbox")} description={localize("ファイルから読み取った候補を確認して台帳へ反映します。")}><button className="primary-btn" disabled={busy} onClick={onPick}><Import size={17} /> {busy ? localize("解析中…") : localize("ファイルを選択")}</button><input ref={inputRef} aria-label={localize("取込ファイルを選択")} className="visually-hidden" type="file" multiple onChange={(event) => { const files = takeFileInputSelection(event.currentTarget); void processFiles(files) }} /></PageHeader><div className="import-stage-strip" aria-label={localize("インポート処理段階")}><strong>{localize("処理段階:")}</strong>{[localize("検出"), localize("抽出中"), localize("プレビュー"), localize("マッピング必要"), localize("レビュー必要"), localize("転記可能"), localize("転記済み")].map((label, index) => <span className={index === 6 ? 'complete' : ''} key={label}>{label}{index < 6 && <ArrowRight size={11} />}</span>)}</div><section className="import-master-detail"><aside className="panel import-file-column"><div className="panel-head"><div><h2>{localize("ファイル")}</h2><p>{localize("自動転記は行いません")}</p></div><b>{importItems.length}</b></div><button className="mini-drop-zone" onClick={onPick} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void processFiles(event.dataTransfer.files) }}><Import size={16} /> {localize("ファイルを追加")}</button>{importItems.map((item) => <button key={item.file} className={`import-file-card${selected === item.file ? ' active' : ''}`} onClick={() => setSelected(item.file)}><strong>{item.file}</strong><small>{item.source} ・ {item.records}{localize("行 ・")} {item.time}</small><b className={posted.has(item.file) ? 'posted' : item.state}>{posted.has(item.file) ? localize("✓ 転記済み") : item.state === 'review' ? localize("◐ レビュー必要") : item.state === 'ready' ? localize("◇ プレビュー可") : item.state === 'matched' ? localize("◐ マッピング必要") : localize("✓ 転記済み")}</b></button>)}<p>{localize("新規ファイルが自動転記されることはありません。必ず候補を確認してください。")}</p></aside><div className="import-review-column"><article className="panel import-candidate-review"><div className="panel-head"><div><h2>{active.file}</h2><p>{active.source} {localize("・ 解析信頼度 0.98")}</p></div><b className={isPosted ? 'posted' : 'review'}>{isPosted ? localize("✓ 転記済み") : localize("◐ レビュー必要")}</b></div>{active.state === 'matched' && !isPosted && <div className="import-state-banner review">{localize("◐ マッピング必要 — 取込先口座を選択してください。")}<select aria-label={localize("取込先口座")}><option>{localize("三井住友銀行・家計")}</option><option>{localize("PayPay残高")}</option></select></div>}{!isPosted && <div className="import-candidate-table"><div className="import-candidate-head"><span>{localize("日付")}</span><span>{localize("元の摘要")}</span><span>{localize("カテゴリ案")}</span><span>{localize("金額")}</span><span>{localize("提案・警告")}</span></div>{demoImportCandidates.map((candidate) => <div key={candidate.date + candidate.description}><code>{candidate.date}</code><strong>{candidate.description}</strong><span>{candidate.category}</span><b>{yen(candidate.amount)}</b><em className={candidate.tone}>{candidate.suggestion}</em></div>)}</div>}{isPosted ? <div className="import-posted-state"><Check size={28} /><div><strong>{localize("台帳へ転記済み")}</strong><span>{active.records}{localize("件の確認済み候補")}</span></div><button className="secondary-btn" onClick={() => setPosted((current) => { const next = new Set(current); next.delete(active.file); return next })}>{localize("ロールバック")}</button></div> : <div className="review-actions"><span>{localize("提案は未確定です。候補を確認してから転記します。")}</span><button className="secondary-btn">{localize("行を除外")}</button><button className="primary-btn" onClick={() => setPosted((current) => new Set([...current, active.file]))}>{localize("レビュー確定して転記")}</button></div>}</article><article className="panel source-preview"><div className="panel-head"><div><h2>{localize("ソースビューア")}</h2><p>{localize("原本は不変")}</p></div><FileText size={18} /></div><pre><span>{localize("2026-07-22,コンビニ,1280")}</span>{'\n'}<mark>{localize("2026-07-23,成城石井,13876")}</mark>{'\n'}<span>2026-07-24,JR EAST,2180</span></pre><p>{localize("原本は不変 — 正規化値の編集は原本を変更しません。")}</p></article></div></section></>
}

export function ImportPage({ previews, setPreviews, householdId, accounts, members, summary, onChanged, folderInbox, initialView = 'LOCAL', simple = false }: { simple?: boolean; previews: ImportPreview[]; setPreviews: React.Dispatch<React.SetStateAction<ImportPreview[]>>; householdId: string | null; accounts: readonly AccountDto[]; members: readonly HouseholdMemberDto[]; summary: ImportRunCountsDto | null; onChanged: () => void; folderInbox: DurableFolderInboxView; initialView?: 'LOCAL' | 'CONNECTORS' }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [importView, setImportView] = useState<'LOCAL' | 'CONNECTORS'>(initialView)
  const [busy, setBusy] = useState(false)
  const [activeRun, setActiveRun] = useState<string | null>(null)
  const [protectedPdf, setProtectedPdf] = useState<{ itemId: string; status: Exclude<PdfPasswordStatus, 'SUCCESS'>; operation: 'EXTRACT' | 'OCR' } | null>(null)
  const [pdfOcrRequiredIds, setPdfOcrRequiredIds] = useState<ReadonlySet<string>>(() => new Set())
  const [staged, setStaged] = useState<Record<string, ImportPreviewDto>>({})
  // A payment deadline read from the text of a scanned bill, offered as a reminder the user can add (never added on its own).
  const [billSuggestions, setBillSuggestions] = useState<Record<string, BillDeadlineSuggestion>>({})
  const [receiptStagedIds, setReceiptStagedIds] = useState<ReadonlySet<string>>(() => new Set())
  const [notice, setNotice] = useState('')
  const [watchedFolders, setWatchedFolders] = useState<readonly WatchedFolderDto[]>([])
  const [folderBusy, setFolderBusy] = useState<string | null>(null)
  const [driveInboxItems, setDriveInboxItems] = useState<readonly GoogleDriveInboxItemDto[]>([])
  const [driveInboxBusy, setDriveInboxBusy] = useState(false)
  const [gmailInboxItems, setGmailInboxItems] = useState<readonly GmailInboxItemDto[]>([])
  const [gmailInboxBusy, setGmailInboxBusy] = useState(false)
  const [portfolioImported, setPortfolioImported] = useState<ReadonlySet<string>>(() => new Set())
  const [aggregateAssetImported, setAggregateAssetImported] = useState<ReadonlySet<string>>(() => new Set())
  const [parserProfiles, setParserProfiles] = useState<readonly DelimitedParserProfileDto[]>([])
  const [selectedParserProfiles, setSelectedParserProfiles] = useState<Record<string, string>>({})
  const [selectedParserProfileVersions, setSelectedParserProfileVersions] = useState<Record<string, number>>({})
  const [connectorBindings, setConnectorBindings] = useState<readonly ConnectorBindingDto[]>([])
  const [reviewAccounts, setReviewAccounts] = useState<readonly AccountDto[]>(() => platformClient.runtime === 'web' ? accounts : [])
  const [reviewOptionsLoaded, setReviewOptionsLoaded] = useState(platformClient.runtime === 'web')
  const [bindingInvalidRunIds, setBindingInvalidRunIds] = useState<ReadonlySet<string>>(() => new Set())
  const [customParserPreviews, setCustomParserPreviews] = useState<Record<string, CustomDelimitedPreview>>({})
  const [customParserAccounts, setCustomParserAccounts] = useState<Record<string, string>>({})
  const [moneyForwardAccounts, setMoneyForwardAccounts] = useState<Record<string, Record<string, string>>>({})
  const [yuchoAccounts, setYuchoAccounts] = useState<Record<string, string>>({})
  const [standardImportAccounts, setStandardImportAccounts] = useState<Record<string, string>>({})
  const [investmentImportAccounts, setInvestmentImportAccounts] = useState<Record<string, string>>({})
  const [originalParserPreviews, setOriginalParserPreviews] = useState<Record<string, ImportPreview>>({})
  const [rescuePreviewId, setRescuePreviewId] = useState<string | null>(null)
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const [recoveryError, setRecoveryError] = useState('')
  const [recoveryRevision, setRecoveryRevision] = useState(0)
  const [recoveredReceiptRunIds, setRecoveredReceiptRunIds] = useState<ReadonlySet<string>>(() => new Set())
  const [sourceResumeRequiredRunIds, setSourceResumeRequiredRunIds] = useState<ReadonlySet<string>>(() => new Set())
  const [pendingReviewRuns, setPendingReviewRuns] = useState<readonly PendingReviewRunDto[]>([])
  const rescueTriggerRef = useRef<HTMLButtonElement | null>(null)
  const hydratedStagedRunsRef = useRef(new Set<string>())
  const inFlightRunsRef = useRef(new Set<string>())
  const hydratedDriveItemsRef = useRef(new Set<string>())
  const hydratedGmailItemsRef = useRef(new Set<string>())
  const reviewOptionsRequestRef = useRef(0)
  const recoveredReviewCount = Object.keys(staged).filter((key) => key.startsWith('recovered:')).length

  const reloadReviewOptions = useCallback(async (selectionContext?: {
    readonly previews: readonly ImportPreview[]
    readonly inbox: ReviewInboxRows
  }) => {
    const request = ++reviewOptionsRequestRef.current
    if (!householdId) {
      setConnectorBindings([]); setReviewAccounts([]); setParserProfiles([]); setInvestmentImportAccounts({}); setReviewOptionsLoaded(false)
      return
    }
    try {
      const [nextBindings, nextAccounts, nextProfiles] = await Promise.all([
        platformClient.listConnectorBindings(householdId),
        platformClient.listAccounts(householdId),
        delimitedParserProfilePlatform.list(householdId),
      ])
      if (request !== reviewOptionsRequestRef.current) return
      setConnectorBindings(nextBindings)
      setReviewAccounts(nextAccounts)
      setParserProfiles(nextProfiles.filter((profile) => profile.householdId === householdId && profile.isEnabled))
      setInvestmentImportAccounts((current) => {
        const sources = new Map(selectionContext?.previews.map((preview) => [preview.id, preview]) ?? [])
        const retained = Object.entries(current).filter(([previewId, accountId]) => {
          const source = sources.get(previewId)
          return source != null && selectionContext != null && filterReviewAccountOptions(source, nextAccounts, nextBindings, selectionContext.inbox)
            .some((account) => account.id === accountId && account.accountKind === 'ASSET' && account.accountSubtype === 'SECURITIES')
        })
        return retained.length === Object.keys(current).length ? current : Object.fromEntries(retained)
      })
      setReviewOptionsLoaded(true)
    } catch {
      if (request !== reviewOptionsRequestRef.current) return
      setConnectorBindings([]); setReviewAccounts([]); setParserProfiles([]); setInvestmentImportAccounts({}); setReviewOptionsLoaded(false)
    }
  }, [householdId])
  const reviewInboxRows = { drive: driveInboxItems, gmail: gmailInboxItems, watched: folderInbox.items }
  const reviewAccountOptionsFor = (source: ImportPreview) => filterReviewAccountOptions(source, reviewAccounts, connectorBindings, reviewInboxRows)
  const reviewParserOptionsFor = (source: ImportPreview) => filterReviewParserOptions(source, parserProfiles, connectorBindings, reviewInboxRows)
  const effectiveReviewAccountId = (source: ImportPreview, selectedId: string | undefined) => selectedId && reviewAccountOptionsFor(source).some(({ id }) => id === selectedId) ? selectedId : ''
  const brokerageAccountOptionsFor = (source: ImportPreview) => reviewAccountOptionsFor(source).filter((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'SECURITIES')
  const effectiveBrokerageAccountFor = (source: ImportPreview) => {
    const eligible = brokerageAccountOptionsFor(source)
    return dedicatedBrokerageImport(source.detectedAdapterId)
      ? eligible.find(({ id }) => id === investmentImportAccounts[source.id]) ?? null
      : eligible[0] ?? null
  }
  const effectiveReviewParser = (source: ImportPreview) => reviewParserOptionsFor(source).find((profile) => profile.id === selectedParserProfiles[source.id] && profile.version === selectedParserProfileVersions[source.id]) ?? null
  const reviewSelectionNeedsRemapping = (source: ImportPreview) => {
    const selectedAccountIds = [
      customParserAccounts[source.id], yuchoAccounts[source.id], standardImportAccounts[source.id], investmentImportAccounts[source.id],
      ...Object.values(moneyForwardAccounts[source.id] ?? {}),
    ].filter((id): id is string => Boolean(id))
    return selectedAccountIds.some((id) => effectiveReviewAccountId(source, id) === '')
      || (Boolean(selectedParserProfiles[source.id]) && effectiveReviewParser(source) === null)
  }

  useEffect(() => {
    hydratedStagedRunsRef.current.clear()
    setStaged({})
    setReceiptStagedIds(new Set())
    setPdfOcrRequiredIds(new Set())
    setRecoveredReceiptRunIds(new Set())
    setSourceResumeRequiredRunIds(new Set())
    setPendingReviewRuns([])
    setDriveInboxItems([])
    hydratedDriveItemsRef.current.clear()
    setGmailInboxItems([])
    hydratedGmailItemsRef.current.clear()
    setMoneyForwardAccounts({})
    setYuchoAccounts({})
    setStandardImportAccounts({})
    setInvestmentImportAccounts({})
    setSelectedParserProfiles({})
    setSelectedParserProfileVersions({})
    setBindingInvalidRunIds(new Set())
    setRescuePreviewId(null)
  }, [householdId])

  useEffect(() => { if (platformClient.runtime === 'tauri') void reloadReviewOptions() }, [reloadReviewOptions])

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setRecoveryBusy(false); setRecoveryError(''); return }
    let active = true
    setRecoveryBusy(true); setRecoveryError('')
    void platformClient.listPendingReviews(householdId).then(async (result) => {
      const recovered = await Promise.allSettled(result.runs.map(async (run) => ({ run, preview: await platformClient.previewImport(run.runId) })))
      if (!active) return
      const successful = recovered.flatMap((item) => item.status === 'fulfilled' ? [item.value] : [])
      setPendingReviewRuns(result.runs)
      const failedCount = recovered.length - successful.length
      setStaged((current) => {
        const next = { ...current }
        const pendingRunIds = new Set(result.runs.map((run) => run.runId))
        for (const key of Object.keys(next)) if (key.startsWith('recovered:') && !pendingRunIds.has(next[key].summary.runId)) delete next[key]
        const known = new Set(Object.values(next).map((preview) => preview.summary.runId))
        for (const { run, preview } of successful) {
          if (known.has(run.runId)) continue
          next[`recovered:${run.runId}`] = preview; known.add(run.runId); hydratedStagedRunsRef.current.add(run.runId)
        }
        return next
      })
      setRecoveredReceiptRunIds(new Set(result.runs.filter((run) => /^receipt-(?:text|image-ocr)-v\d+$/.test(run.adapterId ?? '')).map((run) => run.runId)))
      setSourceResumeRequiredRunIds(new Set(result.runs.filter((run) => run.completionState === 'SOURCE_RESUME_REQUIRED').map((run) => run.runId)))
      if (failedCount > 0) setRecoveryError(localize(`${failedCount}件の確認待ちを復元できませんでした。他の候補は表示しています。`))
    }).catch(() => { if (active) setRecoveryError(localize("確認待ちのインポートを復元できませんでした。再試行してください。")) })
      .finally(() => { if (active) setRecoveryBusy(false) })
    return () => { active = false }
  }, [householdId, recoveryRevision])

  useEffect(() => {
    const activeIds = new Set(previews.map((preview) => preview.id))
    setStandardImportAccounts((current) => {
      const entries = Object.entries(current).filter(([previewId]) => activeIds.has(previewId))
      return entries.length === Object.keys(current).length ? current : Object.fromEntries(entries)
    })
    setMoneyForwardAccounts((current) => {
      const entries = Object.entries(current).filter(([previewId]) => activeIds.has(previewId))
      return entries.length === Object.keys(current).length ? current : Object.fromEntries(entries)
    })
    setInvestmentImportAccounts((current) => {
      const entries = Object.entries(current).filter(([previewId]) => activeIds.has(previewId))
      return entries.length === Object.keys(current).length ? current : Object.fromEntries(entries)
    })
  }, [previews])

  useEffect(() => {
    if (!householdId) return
    const remembered = loadRememberedImportAccounts(householdId)
    setStandardImportAccounts((current) => {
      let next = current
      for (const preview of previews) {
        if (preview.status !== 'ready' || preview.detectedAdapterId == null || current[preview.id]) continue
        const requirement = STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[preview.detectedAdapterId]
        const accountId = remembered[preview.detectedAdapterId]
        if (!requirement || !accountId) continue
        const eligible = reviewAccountOptionsFor(preview).some((account) => account.id === accountId && account.accountKind === requirement.kind && account.accountSubtype === requirement.subtype)
        if (eligible) next = { ...next, [preview.id]: accountId }
      }
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previews, householdId, accounts])

  /** A choice also fills the files of the same format that have none yet; a file someone already set is left alone. */
  const chooseStandardAccount = (source: ImportPreview, accountId: string) => setStandardImportAccounts((current) => {
    const next = { ...current, [source.id]: accountId }
    if (!accountId) return next
    for (const other of previews) {
      if (other.id !== source.id && other.status === 'ready' && other.detectedAdapterId === source.detectedAdapterId && !next[other.id] && effectiveReviewAccountId(other, accountId)) next[other.id] = accountId
    }
    return next
  })

  const processFiles = async (files: FileList | readonly File[], sourceType: 'MANUAL_UPLOAD' | 'LOCAL_FOLDER' | 'ICLOUD_PICKER' = 'MANUAL_UPLOAD') => {
    if (files.length === 0) return
    setBusy(true)
    setNotice('')
    try {
      const next = (await previewImportFiles(files)).map((preview) => ({ ...preview, sourceType }))
      setPreviews((current) => {
        const merged = new Map(current.map((item) => [item.id, item]))
        next.forEach((item) => merged.set(item.id, item))
        return Array.from(merged.values()).reverse()
      })
      setNotice(localize(`${next.length}件のファイルを読み取りました。状態と次の操作を確認してください。`))
    } catch {
      setNotice(localize("ファイルを読み取れませんでした。形式、サイズ、アクセス権を確認して再試行してください。"))
    } finally {
      setBusy(false)
    }
  }

  const refreshGoogleDriveInbox = useCallback(async (hydrate = true) => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setDriveInboxItems([]); return }
    setDriveInboxBusy(true)
    try {
      const items = await platformClient.listGoogleDriveInbox(householdId, undefined, undefined, 200)
      setDriveInboxItems(items)
      setPreviews((current) => retainActiveGoogleDrivePreviews(current, items))
      if (!hydrate) return
      const previewable = items.filter((item) => isGoogleDriveInboxPreviewable(item) && !hydratedDriveItemsRef.current.has(item.id)).slice(0, 20)
      for (const expected of previewable) {
        hydratedDriveItemsRef.current.add(expected.id)
        try {
          const loaded = await platformClient.readGoogleDriveInboxFile(householdId, expected.id)
          if (!googleDriveInboxFileIsImmutable(expected, loaded.item, loaded.fileBytes.length)) throw new Error('Google Drive generation changed during preview')
          const bytes = new Uint8Array(loaded.fileBytes)
          const lastModified = loaded.item.remoteModifiedAt ? Date.parse(loaded.item.remoteModifiedAt) : Date.now()
          const file = new File([bytes], loaded.item.fileName, { type: loaded.item.mediaType, lastModified })
          const parsed = (await previewImportFiles([file]))[0]
          if (!parsed || parsed.id !== loaded.item.contentSha256) throw new Error('Google Drive content hash mismatch')
          const preview = attachGoogleDriveInboxIdentity(parsed, loaded.item)
          setPreviews((current) => [...current.filter((candidate) => candidate.driveInboxItemId !== expected.id), preview])
        } catch {
          hydratedDriveItemsRef.current.delete(expected.id)
          setNotice(localize(`Google Drive の「${expected.fileName}」を安全にプレビューできませんでした。同期後に再試行してください。`))
        }
      }
    } catch {
      setNotice(localize("Google Drive Inbox を読み込めませんでした。接続状態を確認してください。"))
    } finally {
      setDriveInboxBusy(false)
    }
  }, [householdId, setPreviews])

  const retryGoogleDriveInboxItem = async (itemId: string) => {
    if (!householdId) return
    setDriveInboxBusy(true)
    try {
      await platformClient.retryGoogleDriveInboxItem(householdId, itemId)
      hydratedDriveItemsRef.current.delete(itemId)
      await refreshGoogleDriveInbox(true)
    } catch { setNotice(localize("Google Drive のファイルを再試行できませんでした。")) }
    finally { setDriveInboxBusy(false) }
  }

  const ignoreGoogleDriveInboxItem = async (itemId: string) => {
    if (!householdId) return
    setDriveInboxBusy(true)
    try {
      await platformClient.ignoreGoogleDriveInboxItem(householdId, itemId)
      hydratedDriveItemsRef.current.add(itemId)
      setPreviews((current) => current.filter((preview) => preview.driveInboxItemId !== itemId))
      await refreshGoogleDriveInbox(false)
    } catch { setNotice(localize("Google Drive のファイルを無視できませんでした。")) }
    finally { setDriveInboxBusy(false) }
  }

  const repreviewGoogleDriveInboxItem = async (itemId: string) => {
    hydratedDriveItemsRef.current.delete(itemId)
    await refreshGoogleDriveInbox(true)
  }

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) return
    void refreshGoogleDriveInbox(true)
  }, [householdId, refreshGoogleDriveInbox])

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) return
    let disposed = false
    let unlisten: (() => void) | undefined
    void googleDriveSyncEventPlatform.subscribe((event) => {
      if (!disposed && event.householdId === householdId) void refreshGoogleDriveInbox(true)
    }).then((stop) => { if (disposed) stop(); else unlisten = stop }).catch(() => undefined)
    return () => { disposed = true; unlisten?.() }
  }, [householdId, refreshGoogleDriveInbox])

  const refreshGmailInbox = useCallback(async (hydrate = true) => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setGmailInboxItems([]); return }
    setGmailInboxBusy(true)
    try {
      const items = await platformClient.listGmailInbox(householdId, undefined, undefined, 200)
      setGmailInboxItems(items); setPreviews((current) => retainActiveGmailPreviews(current, items))
      if (!hydrate) return
      for (const expected of items.filter((item) => isGmailInboxPreviewable(item) && !hydratedGmailItemsRef.current.has(item.id)).slice(0, 20)) {
        hydratedGmailItemsRef.current.add(expected.id)
        try {
          const loaded = await platformClient.readGmailInboxFile(householdId, expected.id)
          if (!gmailInboxFileIsImmutable(expected, loaded.item)) throw new Error('Gmail evidence changed during preview')
          const file = new File([new Uint8Array(loaded.fileBytes)], loaded.item.fileName, { type: loaded.item.mediaType, lastModified: loaded.item.internalDateMs })
          const parsed = (await previewImportFiles([file]))[0]; if (!parsed) throw new Error('Gmail preview missing')
          const preview = attachGmailInboxIdentity(parsed, loaded.item)
          setPreviews((current) => [...current.filter((candidate) => candidate.gmailInboxItemId !== expected.id), preview])
        } catch {
          hydratedGmailItemsRef.current.delete(expected.id)
          setNotice(localize(`Gmail の「${expected.fileName}」をプレビューできませんでした。同期後に再試行してください。`))
        }
      }
    } catch { setNotice(localize("Gmail Inbox を読み込めませんでした。接続状態を確認してください。")) }
    finally { setGmailInboxBusy(false) }
  }, [householdId, setPreviews])

  const retryGmailInboxItem = async (itemId: string) => { if (!householdId) return; setGmailInboxBusy(true); try { await platformClient.retryGmailInboxItem(householdId, itemId); hydratedGmailItemsRef.current.delete(itemId); await refreshGmailInbox(true) } catch { setNotice(localize("Gmail のメールを再試行できませんでした。")) } finally { setGmailInboxBusy(false) } }
  const ignoreGmailInboxItem = async (itemId: string) => { if (!householdId) return; setGmailInboxBusy(true); try { await platformClient.ignoreGmailInboxItem(householdId, itemId); hydratedGmailItemsRef.current.add(itemId); setPreviews((current) => current.filter((preview) => preview.gmailInboxItemId !== itemId)); await refreshGmailInbox(false) } catch { setNotice(localize("Gmail のメールを無視できませんでした。")) } finally { setGmailInboxBusy(false) } }
  const repreviewGmailInboxItem = async (itemId: string) => { hydratedGmailItemsRef.current.delete(itemId); await refreshGmailInbox(true) }

  useEffect(() => { if (platformClient.runtime === 'tauri' && householdId) void refreshGmailInbox(true) }, [householdId, refreshGmailInbox])
  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) return
    let disposed = false; let unlisten: (() => void) | undefined
    void gmailSyncEventPlatform.subscribe((event) => { if (!disposed && event.householdId === householdId) void refreshGmailInbox(true) }).then((stop) => { if (disposed) stop(); else unlisten = stop }).catch(() => undefined)
    return () => { disposed = true; unlisten?.() }
  }, [householdId, refreshGmailInbox])

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setWatchedFolders([]); return }
    void platformClient.listWatchedFolders(householdId).then(setWatchedFolders).catch(() => setNotice(localize("監視フォルダーを読み込めませんでした。")))
  }, [householdId])

  useEffect(() => {
    if (!householdId) return
    let active = true
    for (const item of folderInbox.items) {
      if (item.householdId !== householdId || item.state !== 'STAGED' || !item.importRunId || hydratedStagedRunsRef.current.has(item.importRunId)) continue
      hydratedStagedRunsRef.current.add(item.importRunId)
      void platformClient.previewImport(item.importRunId).then((preview) => {
        if (!active) return
        setStaged((current) => Object.values(current).some((existing) => existing.summary.runId === preview.summary.runId) ? current : ({ ...current, [`folder:${item.id}`]: preview }))
      }).catch(() => { hydratedStagedRunsRef.current.delete(item.importRunId!) })
    }
    return () => { active = false }
  }, [folderInbox.items, householdId])

  useEffect(() => {
    if (!householdId) return
    let active = true
    for (const item of driveInboxItems) {
      if (item.householdId !== householdId || item.state !== 'STAGED' || !item.importRunId || hydratedStagedRunsRef.current.has(item.importRunId)) continue
      hydratedStagedRunsRef.current.add(item.importRunId)
      void platformClient.previewImport(item.importRunId).then((preview) => {
        if (!active || preview.summary.status !== 'REVIEW_REQUIRED') return
        setStaged((current) => Object.values(current).some((existing) => existing.summary.runId === preview.summary.runId) ? current : ({ ...current, [`drive:${item.id}`]: preview }))
      }).catch(() => { hydratedStagedRunsRef.current.delete(item.importRunId!) })
    }
    return () => { active = false }
  }, [driveInboxItems, householdId])

  const applyCustomParserProfile = (item: ImportPreview, explicitProfile?: DelimitedParserProfileDto, explicitAccountId?: string) => {
    const profile = explicitProfile ?? effectiveReviewParser(item)
    if (!profile || !item.fileBytes) return
    setOriginalParserPreviews((current) => current[item.id] ? current : { ...current, [item.id]: item })
    const result = parseCustomDelimitedBytes(item.fileBytes, profile, { filename: item.filename })
    const selectedAccountId = explicitAccountId ?? effectiveReviewAccountId(item, customParserAccounts[item.id])
    setCustomParserAccounts((current) => ({ ...current, [item.id]: selectedAccountId }))
    setCustomParserPreviews((current) => ({ ...current, [item.id]: result.preview }))
    const hasErrors = result.preview.issues.some((issue) => issue.severity === 'error')
    setPreviews((current) => current.map((preview) => preview.id === item.id ? {
      ...preview,
      adapterId: `${profile.name} / custom-delimited-v1`,
      encoding: result.preview.encoding,
      recordCount: result.preview.candidateCount,
      issues: result.preview.issues,
      status: result.preview.candidateCount > 0 && !hasErrors ? 'ready' : 'error',
      parsed: result.parsed,
      detectedAdapterId: 'custom-delimited-v1',
    } : preview))
    setNotice(result.preview.candidateCount > 0 && !hasErrors ? localize(`${profile.name} で ${result.preview.candidateCount}件を候補化しました。台帳への反映前に内容を確認してください。`) : localize("エラーを含むため取込を開始できません。ヘッダーの一致、除外行と問題を確認してください。"))
  }

  const selectCustomParserProfile = (item: ImportPreview, profileId: string) => {
    const profile = reviewParserOptionsFor(item).find((candidate) => candidate.id === profileId)
    setSelectedParserProfiles((current) => ({ ...current, [item.id]: profileId }))
    setSelectedParserProfileVersions((current) => {
      const next = { ...current }
      if (profile) next[item.id] = profile.version
      else delete next[item.id]
      return next
    })
    if (!customParserPreviews[item.id]) return
    const original = originalParserPreviews[item.id]
    if (original) setPreviews((current) => current.map((preview) => preview.id === item.id ? original : preview))
    setCustomParserPreviews((current) => { const next = { ...current }; delete next[item.id]; return next })
    setCustomParserAccounts((current) => { const next = { ...current }; delete next[item.id]; return next })
    setNotice(localize("プロファイルを変更しました。「適用してプレビュー」をもう一度実行してください。"))
  }

  const scanForNewFiles = async (folders: readonly WatchedFolderDto[]) => {
    if (!householdId || folders.length === 0) return 0
    for (const folder of folders) {
      await platformClient.scanWatchedFolder(householdId, folder.id)
    }
    await folderInbox.refresh(true)
    return folderInbox.items.length
  }

  const addWatchedFolder = async () => {
    if (!householdId) return
    setFolderBusy('select'); setNotice('')
    try {
      const selected = await platformClient.selectWatchedFolder(householdId, localize("家計簿 Inbox"))
      if (selected) { setWatchedFolders((current) => [...current.filter((folder) => folder.id !== selected.id), selected]); await platformClient.scanWatchedFolder(householdId, selected.id); await folderInbox.refresh(true) }
    } catch { setNotice(localize("フォルダーを登録できませんでした。シンボリックリンクではないローカルフォルダーを選択してください。")) }
    finally { setFolderBusy(null) }
  }
  const connectIcloudFolder = async () => {
    if (!householdId) return
    setFolderBusy('icloud'); setNotice('')
    try {
      const selected = await platformClient.selectIcloudFolder(householdId, 'iCloud Drive Inbox')
      if (!selected) { setNotice(localize("iCloud Drive フォルダーの接続をキャンセルしました。")); return }
      setWatchedFolders((current) => [...current.filter((folder) => folder.id !== selected.id), selected])
      await platformClient.scanWatchedFolder(householdId, selected.id)
      await folderInbox.refresh(true)
      setNotice(localize("iCloud Drive の同期済みローカルフォルダーを永続 Inbox に接続しました。台帳へは自動反映しません。"))
    } catch {
      setNotice(localize("iCloud Drive フォルダーを接続できませんでした。macOS または Windows の iCloud Drive がローカルに同期済みか確認してください。"))
    } finally { setFolderBusy(null) }
  }
  const scanWatchedFolder = async (folder: WatchedFolderDto) => {
    if (!householdId) return
    setFolderBusy(folder.id); setNotice('')
    try { await scanForNewFiles([folder]); setNotice(localize("同期フォルダーを確認し、永続 Inbox を更新しました。")) }
    catch { setNotice(localize("フォルダーを安全にスキャンできませんでした。同期状態とアクセス権を確認してください。")) }
    finally { setFolderBusy(null) }
  }
  const removeWatchedFolder = async (folder: WatchedFolderDto) => {
    if (!householdId) return
    setFolderBusy(folder.id)
    try { await platformClient.removeWatchedFolder(householdId, folder.id); setWatchedFolders((current) => current.filter((item) => item.id !== folder.id)); await folderInbox.refresh() }
    catch { setNotice(localize("監視フォルダーを解除できませんでした。")) }
    finally { setFolderBusy(null) }
  }

  const startTrackedImport = async (item: ImportPreview, request: Parameters<typeof platformClient.startImport>[0], bytes: Uint8Array) => {
    if (!householdId) return platformClient.startImport(request, bytes)
    if (item.gmailInboxItemId) {
      const claim = await platformClient.claimGmailInboxItems(householdId, [item.gmailInboxItemId])
      if (claim.items.length !== 1 || claim.items[0].id !== item.gmailInboxItemId) throw new Error('Gmail Inbox item was not claimed')
      let started: Awaited<ReturnType<typeof platformClient.startImport>>
      try { started = await platformClient.startImport(request, bytes) }
      catch (error) { try { await platformClient.markGmailInboxFailed(householdId, item.gmailInboxItemId, claim.leaseToken, 'IMPORT_START_FAILED'); await refreshGmailInbox(false) } catch { /* native lease recovery keeps the evidence durable */ } throw error }
      await platformClient.markGmailInboxStaged(householdId, item.gmailInboxItemId, claim.leaseToken, started.runId)
      await refreshGmailInbox(false)
      return started
    }
    if (item.driveInboxItemId) {
      const claim = await platformClient.claimGoogleDriveInboxItems(householdId, [item.driveInboxItemId])
      if (claim.items.length !== 1 || claim.items[0].id !== item.driveInboxItemId) throw new Error('Google Drive Inbox item was not claimed')
      let started: Awaited<ReturnType<typeof platformClient.startImport>>
      try {
        started = await platformClient.startImport(request, bytes)
      } catch (error) {
        try { await platformClient.markGoogleDriveInboxFailed(householdId, item.driveInboxItemId, claim.leaseToken, 'IMPORT_START_FAILED'); await refreshGoogleDriveInbox(false) } catch { /* native lease recovery keeps the generation durable */ }
        throw error
      }
      await platformClient.markGoogleDriveInboxStaged(householdId, item.driveInboxItemId, claim.leaseToken, started.runId)
      await refreshGoogleDriveInbox(false)
      return started
    }
    if (!item.folderInboxItemId) return platformClient.startImport(request, bytes)
    const claim = await platformClient.claimWatchedFileInboxItems(householdId, [item.folderInboxItemId])
    if (claim.items.length !== 1 || claim.items[0].id !== item.folderInboxItemId) throw new Error('Folder Inbox item was not claimed')
    let started: Awaited<ReturnType<typeof platformClient.startImport>>
    try {
      started = await platformClient.startImport(request, bytes)
    } catch (error) {
      try { await platformClient.markWatchedFileInboxFailed(householdId, item.folderInboxItemId, claim.leaseToken, 'IMPORT_START_FAILED'); await folderInbox.refresh() } catch { /* native lease recovery keeps the item durable */ }
      throw error
    }
    // Once the source import exists it is canonical. If this acknowledgement
    // fails, leave PROCESSING for lease recovery; never relabel the real run as
    // a failed parse. Retrying import_start is SHA-idempotent.
    await platformClient.markWatchedFileInboxStaged(householdId, item.folderInboxItemId, claim.leaseToken, started.runId)
    await folderInbox.refresh()
    return started
  }

  const stageSucceededRef = useRef(false)
  const canStageAll = (item: ImportPreview) => item.status === 'ready' && item.fileBytes != null && item.parsed != null && item.detectedAdapterId != null && !staged[item.id] && !portfolioImported.has(item.id) && !aggregateAssetImported.has(item.id)
    && item.detectedAdapterId !== 'money-forward-me-asset-trend-v1' && item.detectedAdapterId !== 'securities-asset-snapshot-v1' && !isBrokerageTransactionAdapter(item.detectedAdapterId)
    && hasCompatibleStandardImportAccount(item.detectedAdapterId, accounts)
    && (STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId!] == null || effectiveReviewAccountId(item, standardImportAccounts[item.id]) !== '')
    && !['custom-delimited-v1', 'money-forward-me-household-ledger-v1', 'yucho-direct-ledger-v1'].includes(item.detectedAdapterId!)
  const stageAllImports = async () => {
    const targets = previews.filter(canStageAll)
    let done = 0
    for (const item of targets) {
      stageSucceededRef.current = false
      await stageImport(item)
      if (stageSucceededRef.current) done += 1
    }
    const summary = localize(`${done}/${targets.length}件を取り込み、レビュー待ちにしました。`)
    setNotice(done === targets.length ? summary : `${summary} ${localize("残りは開始できませんでした。ファイルごとの「取込開始」で理由を確認してください。")}`)
  }

  const stageImport = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || !item.parsed || !item.detectedAdapterId) return
    const eligibleReviewAccounts = reviewAccountOptionsFor(item)
    if (item.detectedAdapterId === 'custom-delimited-v1') {
      const selected = eligibleReviewAccounts.find((account) => account.id === effectiveReviewAccountId(item, customParserAccounts[item.id]))
      if (!selected || (selected.accountKind !== 'ASSET' && selected.accountKind !== 'LIABILITY')) { setNotice(localize("カスタム形式の有効な取込先口座を選択してください。")); return }
    }
    if (item.detectedAdapterId === 'money-forward-me-household-ledger-v1' && !hasCompleteMoneyForwardMapping(item, moneyForwardAccounts[item.id], eligibleReviewAccounts)) { setNotice(localize("Money Forwardのすべての「保有金融機関」に対応する取込先口座を選択してください。")); return }
    if (item.detectedAdapterId === 'yucho-direct-ledger-v1' && !effectiveReviewAccountId(item, yuchoAccounts[item.id])) { setNotice(localize("ゆうちょCSVの取込先銀行口座を選択してください。")); return }
    const standardRequirement = STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId]
    const standardAccountId = effectiveReviewAccountId(item, standardImportAccounts[item.id])
    if (standardRequirement) {
      const selected = eligibleReviewAccounts.find((account) => account.id === effectiveReviewAccountId(item, standardAccountId))
      if (!selected || selected.accountKind !== standardRequirement.kind || selected.accountSubtype !== standardRequirement.subtype) { setNotice(standardRequirement.message); return }
    }
    setActiveRun(item.id)
    setNotice('')
    try {
      const defaultAccount = standardRequirement
        ? standardAccountId
        : item.detectedAdapterId === 'yucho-direct-ledger-v1' ? effectiveReviewAccountId(item, yuchoAccounts[item.id])
        : item.detectedAdapterId === 'custom-delimited-v1' ? effectiveReviewAccountId(item, customParserAccounts[item.id])
        : ''
      const mapping = await mapParsedImportToStartImport({
        file: {
          householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename,
          mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength,
          sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null,
          accountId: defaultAccount, adapterVersion: item.detectedAdapterId === 'custom-delimited-v1' && customParserPreviews[item.id] ? `${customParserPreviews[item.id].profileId}@${customParserPreviews[item.id].profileVersion}` : builtInAdapterVersion(item.detectedAdapterId),
        },
        detectedAdapterId: item.detectedAdapterId,
        parsed: item.parsed,
        institutionAccountMappings: item.detectedAdapterId === 'money-forward-me-household-ledger-v1' ? moneyForwardAccounts[item.id] : undefined,
      }, { next: () => globalThis.crypto.randomUUID() }, sha256Text)
      if (mapping.issues.some((issue) => issue.severity === 'error') || mapping.request.candidates.length === 0) {
        setPreviews((current) => current.map((preview) => preview.id === item.id ? {
          ...preview, status: 'error', issues: [...preview.issues, ...mapping.issues.map((issue) => ({ code: issue.code, message: issue.message, severity: issue.severity, row: issue.sourceRow }))],
        } : preview))
        setNotice(localize("正規化できない行があります。ファイル内容を確認してください。"))
        return
      }
      const binding = bindingForReviewSource(item, connectorBindings, reviewInboxRows)
      if (!reviewOptionsLoaded || !isReviewConnectorResolutionValid(item, reviewInboxRows) || !isStagedReviewBindingValid({
        binding,
        candidateAccountIds: mapping.request.candidates.map(({ accountId }) => accountId),
        activeAccountIds: reviewAccounts.map(({ id }) => id),
        adapterId: mapping.request.adapterId,
        adapterVersion: mapping.request.adapterVersion ?? null,
      })) {
        setNotice(localize("対応付けを再確認してください。口座または読み取りプロファイルが変更されています。"))
        return
      }
      const summary = await startTrackedImport(item, mapping.request, item.fileBytes)
      const backendPreview = await platformClient.previewImport(summary.runId)
      // Reopening a file that was recovered after a restart replaces that entry instead of showing the run twice.
      setStaged((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([, preview]) => preview.summary.runId !== summary.runId)), [item.id]: backendPreview }))
      onChanged()
      stageSucceededRef.current = true
      setNotice(summary.reusedExisting ? localize("同じファイルの既存インポートを開きました。") : localize("原本を暗号化し、取引候補をステージングしました。"))
    } catch {
      setNotice(localize("インポートを開始できませんでした。データベースの状態を確認してください。"))
    } finally {
      setActiveRun(null)
    }
  }

  const addBillReminder = async (item: ImportPreview) => {
    const suggestion = billSuggestions[item.id]
    if (!householdId || !suggestion) return
    try {
      await platformClient.createPaymentReminder({ householdId, dueOn: suggestion.dueOn, label: item.filename.replace(/\.[^.]+$/u, '').slice(0, 200) || localize("請求書"), amountJpy: suggestion.amountJpy })
      setBillSuggestions((current) => { const next = { ...current }; delete next[item.id]; return next })
      showToast(localize("支払いリマインダーを追加しました。"))
    } catch { showToast(localize("支払いリマインダーを追加できませんでした。"), 'error') }
  }

  const extractDocument = async (item: ImportPreview, password?: string, requestedOperation?: 'EXTRACT' | 'OCR') => {
    if (!householdId || !item.fileBytes || !item.mediaType) return
    setActiveRun(item.id); setNotice('')
    try {
      const isImage = item.mediaType.startsWith('image/')
      const operation = requestedOperation ?? (!isImage && pdfOcrRequiredIds.has(item.id) ? 'OCR' : 'EXTRACT')
      let extracted: ExtractedDocumentDto
      if (isImage) extracted = await paddleOcrDocument(item.fileBytes, item.mediaType)
      else if (operation === 'OCR') {
        // A previous password challenge must not survive an engine/model/limit
        // failure after the password has already been accepted.
        setProtectedPdf(null)
        const attempt = await protectedPdfPlatform.renderForOcr(item.fileBytes, password)
        if (attempt.status !== 'SUCCESS') {
          if (attempt.status === 'PASSWORD_REQUIRED' || attempt.status === 'PASSWORD_INVALID' || attempt.status === 'PASSWORD_UNSUPPORTED') {
            setProtectedPdf({ itemId: item.id, status: attempt.status, operation: 'OCR' })
            setNotice(attempt.status === 'PASSWORD_UNSUPPORTED' ? localize("このPDFの暗号方式には対応していません。保護を解除したコピーを取り込んでください。") : localize("スキャンPDFをOCRするためのパスワードを入力してください。"))
          } else {
            const messages = {
              LIMIT_EXCEEDED: localize("このPDFはOCRのページ数または処理上限を超えています。32ページ以下のファイルに分割してください。"),
              FAILED: localize("スキャンPDFを画像へ変換できませんでした。原本は台帳へ反映されていません。"),
            } as const
            setNotice(messages[attempt.status])
          }
          return
        }
        extracted = await paddleOcrRenderedPdfPages(attempt.pages)
        setProtectedPdf(null)
      } else {
        const attempt = await protectedPdfPlatform.extract(item.fileBytes, password)
        if (attempt.status !== 'SUCCESS') {
          setProtectedPdf({ itemId: item.id, status: attempt.status, operation: 'EXTRACT' })
          setNotice(attempt.status === 'PASSWORD_UNSUPPORTED' ? localize("このPDFの暗号方式には対応していません。保護を解除したコピーを取り込んでください。") : localize("PDFを開くためのパスワードを入力してください。"))
          return
        }
        extracted = attempt.document
        setProtectedPdf(null)
        if (extracted.issues.includes('OCR_REQUIRED')) {
          setPdfOcrRequiredIds((current) => new Set(current).add(item.id))
          setNotice(extracted.issues.includes('EMBEDDED_TEXT_UNSUPPORTED')
            ? localize(`このPDFの埋め込み文字コードには直接対応できません。${extracted.pageCount ?? localize("全")}ページを端末内OCRで読み取ってください。`)
            : localize(`画像として保存されたPDFです。${extracted.pageCount ?? localize("全")}ページを端末内OCRで読み取る操作が必要です。`))
          return
        }
      }
      const billSuggestion = suggestBillDeadline(extracted.text)
      setBillSuggestions((current) => { const next = { ...current }; if (billSuggestion) next[item.id] = billSuggestion; else delete next[item.id]; return next })
      if (!isImage) {
        const rakutenStatement = parseRakutenStatementPdf(extracted)
        if (rakutenStatement) {
          const hasErrors = rakutenStatement.parsed.issues.some((issue) => issue.severity === 'error')
          const needsManualReview = rakutenStatement.parsed.issues.some((issue) => issue.code === 'RAKUTEN_PDF_TOTAL_MISMATCH')
          setPreviews((current) => current.map((preview) => preview.id === item.id ? {
            ...preview,
            adapterId: rakutenStatement.parsed.adapterId,
            detectedAdapterId: rakutenStatement.parsed.adapterId,
            parsed: rakutenStatement.parsed,
            encoding: extracted.regions?.some((region) => region.provenance === 'PDF_EMBEDDED_TEXT_RKSJ') ? 'PDF / Shift-JIS' : 'PDF / OCR',
            recordCount: rakutenStatement.detailCount,
            issues: rakutenStatement.parsed.issues,
            status: hasErrors ? 'error' : 'ready',
            parsedAt: new Date().toISOString(),
          } : preview))
          setPdfOcrRequiredIds((current) => { const next = new Set(current); next.delete(item.id); return next })
          if (hasErrors) {
            setNotice(localize("楽天カードPDFは読み取れましたが、請求額と明細合計を照合できません。原本内容を確認してください。"))
          } else if (needsManualReview) {
            setNotice(localize("楽天カードPDFを読み取りました。請求額と明細合計に差がありますが、取込先カード口座を選択してレビューへ進み、返金・調整行を手動で修正できます。原本PDFは変更しません。"))
          } else {
            const statement = rakutenStatement.parsed.records[0]
            setNotice(localize(`楽天カードPDF ${extracted.pageCount ?? 1}ページから${rakutenStatement.detailCount}件を抽出し、請求額${yen(statement.statementTotal ?? 0)}と照合しました。取込先カード口座を選択してからレビューへ進んでください。`))
          }
          return
        }
      }
      const normalized = await buildReceiptImport(extracted, {
        householdId, filename: item.filename, mediaType: item.mediaType, byteSize: item.fileBytes.byteLength,
        sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, accountId: `${householdId}-cash`, sourceType: item.sourceType,
      }, () => globalThis.crypto.randomUUID(), sha256Text)
      if (!normalized.request) {
        const missingDate = normalized.fields.issues.includes('DATE_MISSING')
        const missingTotal = normalized.fields.issues.includes('TOTAL_MISSING')
        setNotice(normalized.fields.issues.includes('STATEMENT_LIKELY')
          ? localize("明細書形式のPDFは、1件の支出として取り込みません。原本内容を確認してください。")
          : missingDate && !missingTotal
            ? localize("OCRで合計金額は読み取れましたが、日付が画像にありません。日付が写った原本を選択してください。")
            : missingTotal && !missingDate
              ? localize("OCRで日付は読み取れましたが、合計金額を確定できません。合計欄が鮮明な画像を選択してください。")
              : localize("日付または合計金額を読み取れませんでした。内容を確認してください。"))
        return
      }
      const started = await startTrackedImport(item, normalized.request, item.fileBytes)
      const backendPreview = await platformClient.previewImport(started.runId)
      setStaged((current) => ({ ...current, [item.id]: backendPreview })); onChanged()
      setReceiptStagedIds((current) => new Set(current).add(item.id))
      setPdfOcrRequiredIds((current) => { const next = new Set(current); next.delete(item.id); return next })
      const candidatePages = normalized.pageResults.filter((page) => page.candidateCreated)
      const confidence = candidatePages.length > 0
        ? Math.min(...candidatePages.map((page) => Math.min(extracted.pages?.find((value) => value.pageNumber === page.pageNumber)?.confidenceBps ?? extracted.confidenceBps, page.fields.confidenceBps)))
        : extracted.confidenceBps
      if ((extracted.pageCount ?? 1) > 1) {
        setNotice(candidatePages.length > 0
          ? localize(`スキャンPDF ${extracted.pageCount}ページの原本を保存し、独立したレシートとして読めた${candidatePages.length}ページだけを支出候補にしました（最低信頼度 ${Math.round(confidence / 100)}%）。明細書ページは集約しません。`)
          : localize(`スキャンPDF ${extracted.pageCount}ページの原本とOCR結果を保存しました。独立したレシートとして確定できるページがないため、支出候補は作成していません。`))
      } else {
        setNotice(localize(`${isImage ? localize("PP-OCRv5によるレシート画像OCR") : extracted.method === 'OCR' ? localize("スキャンPDF 1ページのOCR") : localize("PDFの埋め込みテキスト")}から支出候補を抽出しました（信頼度 ${Math.round(confidence / 100)}%）。台帳への反映にはレビューと承認が必要です。`))
      }
    } catch {
      setNotice(item.mediaType.startsWith('image/') ? localize("PP-OCRv5で画像を読み取れませんでした。モデル資源、対応形式、画質を確認してください。") : localize("PDFを解析できませんでした。原本、パスワード、端末内OCRの状態を確認してください。"))
    } finally { setActiveRun(null) }
  }

  const importPortfolioSnapshot = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || item.detectedAdapterId !== 'securities-asset-snapshot-v1' || !item.parsed) return
    const securitiesAccount = accounts.find((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'SECURITIES')
    if (!securitiesAccount) { setNotice(localize("先に設定で証券口座を追加してください。")); return }
    const snapshot = item.parsed.records.find((record): record is PortfolioSnapshotCandidate => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === 'portfolio-snapshot')
    if (!snapshot) { setNotice(localize("資産スナップショットを正規化できませんでした。")); return }
    setActiveRun(item.id); setNotice('')
    try {
      const runId = crypto.randomUUID(); const documentId = crypto.randomUUID(); const recordId = crypto.randomUUID()
      const payloadJson = JSON.stringify(snapshot)
      const started = await startTrackedImport(item, {
        runId, documentId, householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename,
        mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength, sha256: item.id,
        sourceModifiedAt: item.sourceModifiedAt ?? null, adapterId: item.detectedAdapterId, adapterVersion: builtInAdapterVersion(item.detectedAdapterId),
        records: [{ id: recordId, rowNumber: snapshot.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson }],
        audienceVisibility: 'SHARED', audienceMemberId: null,
        candidates: [], cardStatements: [],
      }, item.fileBytes)
      if (!started.reusedExisting) {
        await portfolioPlatform.importSnapshot(mapPortfolioSnapshotImport(snapshot, { snapshotId: crypto.randomUUID(), householdId, accountId: securitiesAccount.id, sourceDocumentId: started.documentId }))
      }
      if (started.status !== 'POSTED') {
        const review = await platformClient.previewImport(started.runId)
        await platformClient.commitImport(started.runId, [], review.expectedConnectorBinding)
      }
      setPortfolioImported((current) => new Set([...current, item.id])); onChanged()
      setNotice(started.reusedExisting ? localize("この資産スナップショットはすでに取り込み済みです。") : localize(`${snapshot.positions.length}銘柄の資産スナップショットを保存しました。`))
    } catch { setNotice(localize("資産スナップショットを保存できませんでした。証券口座と原本を確認してください。")) }
    finally { setActiveRun(null) }
  }

  const importBrokerageHistory = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || !isBrokerageTransactionAdapter(item.detectedAdapterId) || !item.parsed) return
    const dedicatedImport = dedicatedBrokerageImport(item.detectedAdapterId)
    const securitiesAccount = effectiveBrokerageAccountFor(item)
    if (!securitiesAccount) { setNotice(dedicatedImport?.missingAccountMessage ?? localize("先に設定で証券口座を追加してください。")); return }
    const events = item.parsed.records.filter((record): record is BrokerageEventCandidate => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === 'brokerage-event')
    if (events.length === 0) { setNotice(localize("証券取引を正規化できませんでした。")); return }
    setActiveRun(item.id); setNotice('')
    try {
      const runId = crypto.randomUUID(); const documentId = crypto.randomUUID()
      const records = await Promise.all(events.map(async (event) => { const payloadJson = JSON.stringify(event); return { id: crypto.randomUUID(), rowNumber: event.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson } }))
      const started = await startTrackedImport(item, { runId, documentId, householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename, mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength, sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, adapterId: item.detectedAdapterId!, adapterVersion: builtInAdapterVersion(item.detectedAdapterId!), audienceVisibility: 'SHARED', audienceMemberId: null, records, candidates: [], cardStatements: [] }, item.fileBytes)
      if (!started.reusedExisting) {
        await brokeragePlatform.importEvents(mapBrokerageEventsImport(events, { householdId, accountId: securitiesAccount.id, sourceDocumentId: started.documentId, idPrefix: runId }))
      }
      if (started.status !== 'POSTED') {
        const review = await platformClient.previewImport(started.runId)
        await platformClient.commitImport(started.runId, [], review.expectedConnectorBinding)
      }
      setPortfolioImported((current) => new Set([...current, item.id])); onChanged()
      setNotice(started.reusedExisting ? localize("この証券取引ファイルはすでに取り込み済みです。") : localize(`${events.length}件の証券取引を保存しました。`))
    } catch { setNotice(localize("証券取引を保存できませんでした。口座、通貨、原本の合計を確認してください。")) }
    finally { setActiveRun(null) }
  }

  const importAggregateAssetHistory = async (item: ImportPreview) => {
    if (!householdId || !item.fileBytes || item.detectedAdapterId !== 'money-forward-me-asset-trend-v1' || !item.parsed) return
    const snapshots = item.parsed.records.filter((record): record is AggregateAssetSnapshotCandidate => typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === 'aggregate-asset-snapshot')
    if (snapshots.length === 0) { setNotice(localize("Money Forwardの総資産履歴を正規化できませんでした。")); return }
    setActiveRun(item.id); setNotice('')
    let newRunId: string | null = null
    let batchPersisted = false
    try {
      const runId = crypto.randomUUID(); const documentId = crypto.randomUUID()
      const records = await Promise.all(snapshots.map(async (snapshot) => { const payloadJson = JSON.stringify(snapshot); return { id: crypto.randomUUID(), rowNumber: snapshot.lineage.sourceRow, recordHash: await sha256Text(payloadJson), payloadJson } }))
      const started = await startTrackedImport(item, { runId, documentId, householdId, sourceType: item.sourceType ?? 'MANUAL_UPLOAD', originalFilename: item.filename, mediaType: item.mediaType ?? 'text/csv', byteSize: item.fileBytes.byteLength, sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, adapterId: item.detectedAdapterId, adapterVersion: builtInAdapterVersion(item.detectedAdapterId), audienceVisibility: 'SHARED', audienceMemberId: null, records, candidates: [], cardStatements: [] }, item.fileBytes)
      if (!started.reusedExisting) newRunId = started.runId
      const result = await aggregateAssetHistoryPlatform.importHistory({ householdId, snapshots: snapshots.map((snapshot) => mapAggregateAssetSnapshotImport(snapshot, { id: crypto.randomUUID(), householdId, sourceDocumentId: started.documentId })) })
      batchPersisted = true
      if (started.status !== 'POSTED') {
        const review = await platformClient.previewImport(started.runId)
        await platformClient.commitImport(started.runId, [], review.expectedConnectorBinding)
      }
      setAggregateAssetImported((current) => new Set([...current, item.id])); onChanged()
      setNotice(result.reusedCount === snapshots.length ? localize("このMoney Forward総資産履歴はすでに取り込み済みです。") : localize(`${result.createdCount}時点の総資産履歴を保存しました。台帳と純資産には加算しません。`))
    } catch {
      if (newRunId && !batchPersisted) { try { await platformClient.rollbackImport(newRunId) } catch { /* retain the primary import error */ } }
      setNotice(localize("Money Forward総資産履歴を保存できませんでした。同じ日付の値と原本行を確認してください。"))
    }
    finally { setActiveRun(null) }
  }

  const stagedReviewBindingValid = (previewId: string, stagedImport: ImportPreviewDto) => {
    if (!reviewOptionsLoaded || bindingInvalidRunIds.has(stagedImport.summary.runId)) return false
    const preview = previews.find((item) => item.id === previewId)
    const pending = pendingReviewRuns.find((run) => run.runId === stagedImport.summary.runId)
    const source = preview ?? { sourceType: pending?.sourceType ?? stagedImport.source.sourceType, importRunId: stagedImport.summary.runId }
    if (!isReviewConnectorResolutionValid(source, reviewInboxRows)) return false
    const binding = bindingForReviewSource(source, connectorBindings, reviewInboxRows)
    const adapterId = pending?.adapterId ?? preview?.detectedAdapterId ?? null
    const adapterVersion = pending?.adapterVersion
      ?? (preview?.detectedAdapterId === 'custom-delimited-v1' && customParserPreviews[preview.id]
        ? `${customParserPreviews[preview.id].profileId}@${customParserPreviews[preview.id].profileVersion}`
        : preview?.detectedAdapterId ? builtInAdapterVersion(preview.detectedAdapterId) : null)
    return isStagedReviewBindingValid({
      binding,
      candidateAccountIds: stagedImport.candidates.map(({ accountId }) => accountId),
      activeAccountIds: reviewAccounts.map(({ id }) => id),
      adapterId,
      adapterVersion,
    })
  }

  const [reviewHandles, setReviewHandles] = useState<Readonly<Record<string, ImportReviewHandle>>>({})
  const registerReviewHandle = useCallback((runId: string, handle: ImportReviewHandle | null) => setReviewHandles((current) => {
    if (handle) return { ...current, [runId]: handle }
    if (!(runId in current)) return current
    const next = { ...current }; delete next[runId]; return next
  }), [])
  const [batchPosting, setBatchPosting] = useState(false)
  /** Posts every fully approved file, one atomic commit per file, and stops at the first failure. */
  const commitReadyRuns = async () => {
    const targets = [...new Map(Object.entries(staged).map((entry) => [entry[1].summary.runId, entry] as const)).values()]
      .filter(([, stagedImport]) => reviewHandles[stagedImport.summary.runId]?.ready)
    if (batchPosting || targets.length === 0) return
    setBatchPosting(true)
    let posted = 0
    try {
      for (const [previewId, stagedImport] of targets) {
        const count = await commitRun(previewId, stagedImport, reviewHandles[stagedImport.summary.runId].decisions, true)
        if (count === null) { setNotice(localize("一部のファイルを反映できませんでした。残りは確認待ちのままです。")); return }
        posted += count
      }
      setNotice(localize(`${posted}件の取引を台帳へ反映しました。`))
    } finally {
      // Refreshed once at the end: reloading pending reviews between commits could bring a posted file back.
      onChanged(); setRecoveryRevision((value) => value + 1); setBatchPosting(false)
    }
  }

  const commitRun = async (previewId: string, stagedImport: ImportPreviewDto, decisions: readonly PostingDecisionDto[], batch = false): Promise<number | null> => {
    if (inFlightRunsRef.current.has(stagedImport.summary.runId)) return null
    inFlightRunsRef.current.add(stagedImport.summary.runId)
    setActiveRun(stagedImport.summary.runId)
    setNotice('')
    try {
      const result = await platformClient.commitImport(
        stagedImport.summary.runId,
        decisions,
        stagedImport.expectedConnectorBinding,
      )
      setStaged((current) => { const next = { ...current }; delete next[previewId]; for (const [key, preview] of Object.entries(next)) if (preview.summary.runId === stagedImport.summary.runId) delete next[key]; return next })
      setReceiptStagedIds((current) => { const next = new Set(current); next.delete(previewId); return next })
      setBindingInvalidRunIds((current) => { const next = new Set(current); next.delete(stagedImport.summary.runId); return next })
      if (batch) return result.postedCount
      onChanged()
      setRecoveryRevision((value) => value + 1)
      setNotice(result.postedCount === 0 ? localize("取引を追加せず原本処理を完了しました。") : localize(`${result.postedCount}件の取引を台帳へ反映しました。`))
      showToast(result.postedCount === 0 ? localize("原本処理を完了しました。") : localize(`${result.postedCount}件を台帳へ反映しました。`))
      return result.postedCount
    } catch {
      setBindingInvalidRunIds((current) => new Set([...current, stagedImport.summary.runId]))
      await reloadReviewOptions({ previews, inbox: reviewInboxRows })
      setNotice('')
      showToast(localize("台帳へ反映できませんでした。"), 'error')
      return null
    } finally {
      inFlightRunsRef.current.delete(stagedImport.summary.runId)
      setActiveRun(null)
    }
  }

  const rollbackRun = async (previewId: string, runId: string) => {
    if (inFlightRunsRef.current.has(runId)) return
    inFlightRunsRef.current.add(runId)
    setActiveRun(runId)
    try {
      await platformClient.rollbackImport(runId)
      setStaged((current) => { const next = { ...current }; delete next[previewId]; return next })
      setReceiptStagedIds((current) => { const next = new Set(current); next.delete(previewId); return next })
      setBindingInvalidRunIds((current) => { const next = new Set(current); next.delete(runId); return next })
      onChanged()
      setRecoveryRevision((value) => value + 1)
      const folderInboxItemId = previewId.startsWith('folder:')
        ? previewId.slice('folder:'.length)
        : previews.find((preview) => preview.id === previewId)?.folderInboxItemId
          ?? folderInbox.items.find((item) => item.householdId === householdId && item.importRunId === runId)?.id
      if (folderInboxItemId) await folderInbox.retry(folderInboxItemId)
      const driveInboxItemId = previewId.startsWith('drive:')
        ? previewId.slice('drive:'.length)
        : previews.find((preview) => preview.id === previewId)?.driveInboxItemId
          ?? driveInboxItems.find((item) => item.householdId === householdId && item.importRunId === runId)?.id
      if (driveInboxItemId && householdId) {
        await platformClient.reopenGoogleDriveInboxItem(householdId, driveInboxItemId, runId)
        hydratedDriveItemsRef.current.delete(driveInboxItemId)
        await refreshGoogleDriveInbox(true)
      }
      const gmailInboxItemId = previewId.startsWith('gmail:')
        ? previewId.slice('gmail:'.length)
        : previews.find((preview) => preview.id === previewId)?.gmailInboxItemId
          ?? gmailInboxItems.find((item) => item.householdId === householdId && item.importRunId === runId)?.id
      if (gmailInboxItemId && householdId) {
        await platformClient.reopenGmailInboxItem(householdId, gmailInboxItemId, runId)
        hydratedGmailItemsRef.current.delete(gmailInboxItemId); await refreshGmailInbox(true)
      }
      setNotice(gmailInboxItemId ? localize("未確定のインポートを取り消し、Gmail Inbox に戻しました。") : driveInboxItemId ? localize("未確定のインポートを取り消し、Google Drive Inbox に戻しました。") : localize("未確定のインポートを取り消しました。"))
    } catch {
      setNotice(localize("インポートを取り消せませんでした。"))
    } finally {
      inFlightRunsRef.current.delete(runId)
      setActiveRun(null)
    }
  }

  const refreshAfterReceiptLink = async (previewId: string, runId: string) => {
    const nextPreview = await platformClient.previewImport(runId)
    if (nextPreview.candidates.length === 0) {
      setStaged((current) => { const next = { ...current }; delete next[previewId]; return next })
      setReceiptStagedIds((current) => { const next = new Set(current); next.delete(previewId); return next })
    } else setStaged((current) => ({ ...current, [previewId]: nextPreview }))
    onChanged(); setRecoveryRevision((value) => value + 1); setNotice(localize("既存取引にレシート証憑を紐付けました。新しい支出は作成していません。"))
  }

  const setDuplicateResolution = async (previewId: string, candidateId: string, resolution: 'LINK' | 'KEEP_BOTH' | 'EXCLUDE') => {
    const preview = staged[previewId]
    if (!preview) return
    try {
      const next = await platformClient.setImportDuplicateResolution(preview.summary.runId, candidateId, resolution)
      setStaged((current) => ({ ...current, [previewId]: next }))
    } catch {
      setNotice(localize("重複判定を保存できませんでした。既存取引と候補の状態を再確認してください。"))
    }
  }

  // Simple mode: reading a PDF changes nothing in the ledger, so it does not wait for a button.
  const readAttemptsRef = useRef(new Set<string>())
  const unread = previews.filter((item) => item.status === 'extractable' && !item.mediaType?.startsWith('image/') && !pdfOcrRequiredIds.has(item.id))
  useEffect(() => {
    if (!simple || activeRun !== null || protectedPdf) return
    const next = unread.find((item) => !readAttemptsRef.current.has(item.id))
    if (!next) return
    readAttemptsRef.current.add(next.id)
    void extractDocument(next)
  })
  const isStandard = (item: ImportPreview) => item.status === 'ready' && item.detectedAdapterId != null && STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId] != null
  const groupKeys = [...new Set(previews.filter((item) => isStandard(item) && !staged[item.id]).map((item) => item.detectedAdapterId!))]
  const importGroups = groupKeys.map((key) => {
    const files = previews.filter((item) => isStandard(item) && !staged[item.id] && item.detectedAdapterId === key)
    const requirement = STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[key]!
    const chosen = files.map((item) => effectiveReviewAccountId(item, standardImportAccounts[item.id]))
    return {
      key, label: statementLabel(key), files: files.length, payments: files.reduce((sum, item) => sum + item.recordCount, 0),
      accounts: reviewAccountOptionsFor(files[0]).filter((account) => account.accountKind === requirement.kind && account.accountSubtype === requirement.subtype),
      accountId: chosen.every((id) => id !== '' && id === chosen[0]) ? chosen[0] : '',
    }
  })
  const chooseGroupAccount = (key: string, accountId: string) => {
    if (householdId) rememberImportAccount(householdId, key, accountId)
    setStandardImportAccounts((current) => ({ ...current, ...Object.fromEntries(previews.filter((item) => item.detectedAdapterId === key).map((item) => [item.id, accountId])) }))
  }
  // Formats with their own questions (several institutions, securities accounts, custom columns, passwords) need the full panel.
  const needsAdvanced = protectedPdf !== null || previews.some((item) => !staged[item.id] && (item.status === 'ready' ? !isStandard(item) : item.status === 'unsupported' || (item.status === 'extractable' && (item.mediaType?.startsWith('image/') || pdfOcrRequiredIds.has(item.id)))))

  const stagedReviews = Object.values(staged)
  const foldReviews = stagedReviews.length > 1 && stagedReviews.reduce((sum, item) => sum + item.candidates.length, 0) > FOLD_REVIEWS_ABOVE

  if (String(platformClient.runtime) === 'web') return <ImportInboxDemo inputRef={inputRef} onPick={() => inputRef.current?.click()} busy={busy} processFiles={processFiles} />

  return <div className={simple ? 'import-simple' : 'import-classic'}>
    <PageHeader eyebrow={localize("データ取り込み")} title={localize("インポート Inbox")} description={localize("ファイルから読み取った候補を確認して台帳へ反映します。")} headingId={importView === 'CONNECTORS' ? 'connector-settings-watched-folder' : 'connector-import-inbox'}>
      {importView === 'CONNECTORS' && platformClient.runtime === 'tauri' && <button className="secondary-btn" disabled={folderBusy !== null} onClick={() => void connectIcloudFolder()}>{folderBusy === 'icloud' ? localize("iCloud Drive を接続中…") : localize("iCloud Drive を接続")}</button>}
      {importView === 'CONNECTORS' && platformClient.runtime === 'tauri' && <button className="secondary-btn" disabled={folderBusy !== null} onClick={() => void addWatchedFolder()}>{folderBusy === 'select' ? localize("選択中…") : localize("同期フォルダーを追加")}</button>}
      {importView === 'LOCAL' && <button className="primary-btn" disabled={busy} onClick={() => inputRef.current?.click()}><Import size={17} /> {busy ? localize("解析中…") : localize("ファイルを選択")}</button>}
      <input ref={inputRef} aria-label={localize("CSV、TSV、Excel、PDF、レシート画像、ゆうちょ公式ZIP、EMLを選択")} className="visually-hidden" type="file" accept=".csv,.tsv,.xlsx,.pdf,.png,.jpg,.jpeg,.zip,.eml,.ofx,.qfx,.qif,text/csv,text/tab-separated-values,application/zip,application/x-zip-compressed,application/pdf,image/png,image/jpeg,message/rfc822,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple onChange={(event) => { const files = takeFileInputSelection(event.currentTarget); void processFiles(files) }} />
    </PageHeader>
    {!simple && <div className="workspace-tabs import-source-tabs" role="tablist" aria-label={localize("インポート元")}><button role="tab" aria-selected={importView === 'LOCAL'} className={importView === 'LOCAL' ? 'active' : ''} onClick={() => setImportView('LOCAL')}>{localize("ローカル")}</button><button role="tab" aria-selected={importView === 'CONNECTORS'} className={importView === 'CONNECTORS' ? 'active' : ''} onClick={() => setImportView('CONNECTORS')}>{localize("コネクタ")}</button><span>{localize("どの経路もレビュー確定まで台帳へ反映しません")}</span></div>}
    <div className="import-stage-strip" aria-label={localize("インポート処理段階")} hidden={simple || importView !== 'LOCAL'}>
      <strong>{localize("処理段階:")}</strong>
      {[localize("検出"), localize("抽出中"), localize("プレビュー"), localize("マッピング必要"), localize("レビュー必要"), localize("転記可能"), localize("転記済み")].map((label, index) => <span className={index === 6 ? 'complete' : ''} key={label}>{label}{index < 6 && <ArrowRight size={11} aria-hidden="true" />}</span>)}
    </div>
    {importView === 'CONNECTORS' && platformClient.runtime === 'tauri' && <div className="import-notice"><span>{localize("iCloud Drive は Apple API へ直接接続しません。macOS または Windows の iCloud Drive が端末へ同期したフォルダーをローカルで監視します。")}</span></div>}
    {importView === 'CONNECTORS' && folderInbox.counts && folderInbox.counts.actionable > 0 && <div className="import-notice folder-discovery-notice" role="status"><span>{localize("永続フォルダー受信箱 に")} {folderInbox.counts.actionable} {localize("件の確認対象があります。プレビューだけを自動化し、台帳への反映は必ず明示的な承認後です。")}</span><button className="text-btn" disabled={folderInbox.busy} onClick={() => void folderInbox.refresh(true)}>{localize("更新")}</button></div>}
    {(recoveryBusy || recoveryError) && <div className="import-notice" role={recoveryError ? 'alert' : 'status'}><span>{recoveryError || localize("保存済みの確認待ちインポートを復元しています…")}</span>{recoveryError && <button className="text-btn" onClick={() => setRecoveryRevision((value) => value + 1)}>{localize("再試行")}</button>}</div>}
    {!recoveryBusy && !recoveryError && recoveredReviewCount > 0 && bindingInvalidRunIds.size === 0 && <div className="import-notice" role="status"><span>{localize("再起動前からの確認待ちを")} {recoveredReviewCount} {localize("件復元しました。台帳へは自動反映しません。")}</span><button className="text-btn" onClick={() => setRecoveryRevision((value) => value + 1)}>{localize("確認待ちを更新")}</button></div>}
    {importView === 'CONNECTORS' && <section className="panel import-connectors-overview" aria-label={localize("接続済みコネクタ")}><article><div><strong>Google Drive</strong><span className="review-pill">{localize("テストユーザー限定")}</span><small>{driveInboxItems.length}{localize("件を検出")}</small></div><button className="secondary-btn" disabled={driveInboxBusy} onClick={() => void refreshGoogleDriveInbox(true)}>{localize("取り込む候補を確認")}</button></article><article><div><strong>Gmail</strong><span className="review-pill">{localize("テストユーザー限定")}</span><small>{gmailInboxItems.length}{localize("件を検出")}</small></div><button className="secondary-btn" disabled={gmailInboxBusy} onClick={() => void refreshGmailInbox(true)}>{localize("取り込む候補を確認")}</button></article><article><div><strong>{localize("iCloud / 同期フォルダー")}</strong><span className="review-pill">{localize("ローカル同期")}</span><small>{watchedFolders.length}{localize("フォルダー")}</small></div><button className="secondary-btn" disabled={folderInbox.busy} onClick={() => void folderInbox.refresh(true)}>{localize("取り込む候補を確認")}</button></article></section>}
    <section className="status-grid import-status-summary" hidden={simple || importView !== 'LOCAL'}>
      {[
        [localize("取込済み"), String(summary?.posted ?? (platformClient.runtime === 'web' ? 79 : 0)), localize(`${summary?.sourceDocuments ?? 0}原本`)],
        [localize("確認待ち"), String(summary?.reviewRequired ?? (platformClient.runtime === 'web' ? 6 : 0)), localize(`${summary?.readyCandidates ?? 0}候補`)],
        [localize("処理失敗"), String(summary?.failed ?? (platformClient.runtime === 'web' ? 2 : 0)), localize("再実行可能")],
        [localize("ソース行"), String(summary?.sourceRecords ?? (platformClient.runtime === 'web' ? 4 : 0)), localize("監査証跡")],
      ].map((x, i) => <article className="status-card" key={x[0]}><span className={`status-orb s${i}`} /><div><strong>{x[1]}</strong><span>{x[0]}</span><small>{x[2]}</small></div></article>)}
    </section>
    <details className="import-handoff" hidden={simple || importView !== 'LOCAL'}><summary>{localize("確認待ちの受け渡し")}</summary><PendingImportHandoffPanel householdId={householdId} accounts={accounts} members={members} pendingRuns={pendingReviewRuns} onApplied={() => { setRecoveryRevision((value) => value + 1); onChanged() }} /></details>
    <div hidden={importView !== 'CONNECTORS'}>
    {platformClient.runtime === 'tauri' && gmailInboxItems.length > 0 && <section className="panel watched-folders" aria-labelledby="gmail-inbox-title"><div className="panel-head"><div><h2 id="gmail-inbox-title">Gmail Inbox</h2><p>{localize("ラベル同期したEML原本と添付をプレビューします。レビューで承認するまで台帳へ反映しません。")}</p></div><button className="secondary-btn" disabled={gmailInboxBusy} onClick={() => void refreshGmailInbox(true)}>{gmailInboxBusy ? localize("更新中…") : localize("Inbox を更新")}</button></div><div className="watched-folder"><div><strong>{localize("添付メールの原本")}</strong><span>{gmailInboxItems.length}{localize("件 ・ Gmail 読み取り専用")}</span></div>{gmailInboxItems.filter((item) => item.state !== 'REMOVED').map((item) => { const emailPreview = previews.find((preview) => preview.gmailInboxItemId === item.id); const previewFailed = emailPreview?.status === 'error' || emailPreview?.status === 'unsupported'; return <div className="watched-file" key={item.id}><FileCheck2 size={15} /><span><strong>{item.fileName}</strong><small>Gmail ・ {item.estimatedByteSize === null ? localize("サイズ未取得") : `${(item.estimatedByteSize / 1024).toFixed(1)} KB`} ・ {new Date(item.internalDateMs).toLocaleDateString('ja-JP')}</small></span><b className={!previewFailed && ['READY', 'STAGED'].includes(item.state) ? 'ready' : 'review'}>{previewFailed ? localize("プレビューで確認が必要") : gmailInboxStateLabel(item.state)}</b><span className="folder-inbox-actions">{previewFailed && <button className="mini-btn" disabled={gmailInboxBusy} onClick={() => void repreviewGmailInboxItem(item.id)}>{localize("再プレビュー")}</button>}{item.state === 'FAILED' && <button className="mini-btn" disabled={gmailInboxBusy} onClick={() => void retryGmailInboxItem(item.id)}>{localize("再試行")}</button>}{['DISCOVERED', 'READY', 'NEEDS_MAPPING', 'FAILED'].includes(item.state) && <button className="text-btn" disabled={gmailInboxBusy} onClick={() => void ignoreGmailInboxItem(item.id)}>{localize("無視")}</button>}</span>{item.lastErrorCode && <small className="folder-inbox-error">{item.lastErrorCode}</small>}</div> })}</div></section>}
    {platformClient.runtime === 'tauri' && driveInboxItems.length > 0 && <section className="panel watched-folders" aria-labelledby="google-drive-inbox-title"><div className="panel-head"><div><h2 id="google-drive-inbox-title">Google Drive Inbox</h2><p>{localize("同期済みの原本世代を端末内でプレビューします。取引はレビューで承認するまで台帳へ反映しません。")}</p></div><button className="secondary-btn" disabled={driveInboxBusy} onClick={() => void refreshGoogleDriveInbox(true)}>{driveInboxBusy ? localize("更新中…") : localize("Inbox を更新")}</button></div><div className="watched-folder"><div><strong>{localize("接続フォルダーの原本")}</strong><span>{driveInboxItems.length}{localize("件 ・ Google Drive 読み取り専用")}</span></div>{driveInboxItems.filter((item) => item.state !== 'REMOVED').map((item) => {
      const drivePreview = previews.find((preview) => preview.driveInboxItemId === item.id)
      const previewFailed = drivePreview?.status === 'error' || drivePreview?.status === 'unsupported'
      const displayState = previewFailed ? localize("プレビューで確認が必要") : googleDriveInboxStateLabel(item.state)
      return <div className="watched-file" key={item.id}><FileCheck2 size={15} /><span><strong>{item.fileName}</strong><small>Google Drive ・ {item.remoteByteSize === null ? localize("サイズ未取得") : `${(item.remoteByteSize / 1024).toFixed(1)} KB`} {localize("・ 世代")} {item.driveVersion ?? '—'}</small></span><b className={!previewFailed && ['READY', 'STAGED'].includes(item.state) ? 'ready' : 'review'}>{displayState}</b><span className="folder-inbox-actions">{previewFailed && <button className="mini-btn" disabled={driveInboxBusy} onClick={() => void repreviewGoogleDriveInboxItem(item.id)}>{localize("再プレビュー")}</button>}{item.state === 'FAILED' && <button className="mini-btn" disabled={driveInboxBusy} onClick={() => void retryGoogleDriveInboxItem(item.id)}>{localize("再試行")}</button>}{['DISCOVERED', 'READY', 'NEEDS_MAPPING', 'FAILED'].includes(item.state) && <button className="text-btn" disabled={driveInboxBusy} onClick={() => void ignoreGoogleDriveInboxItem(item.id)}>{localize("無視")}</button>}</span>{item.lastErrorCode && <small className="folder-inbox-error">{item.lastErrorCode}</small>}</div>
    })}</div></section>}
    {platformClient.runtime === 'tauri' && watchedFolders.length > 0 && <section className="panel watched-folders"><div className="panel-head"><div><h2>{localize("同期フォルダー")}</h2><p>{localize("変更履歴と処理状態は端末内データベースに保持され、再起動後も復元されます。")}</p></div><label className="auto-scan-toggle"><input type="checkbox" checked={folderInbox.autoScan} onChange={(event) => folderInbox.setAutoScan(event.target.checked)} /><span>{localize("自動プレビュー")}</span></label></div>{watchedFolders.map((folder) => <div className="watched-folder" key={folder.id}><div><strong>{folder.label}</strong><span>{folder.provider === 'ICLOUD' ? 'iCloud Drive' : localize("ローカル同期")} ・ {folder.displayName}</span></div><button className="secondary-btn" disabled={folderBusy === folder.id} onClick={() => void scanWatchedFolder(folder)}>{folderBusy === folder.id ? localize("スキャン中…") : localize("新しいファイルを確認")}</button><button className="text-btn" disabled={folderBusy === folder.id} onClick={() => void removeWatchedFolder(folder)}>{localize("解除")}</button>{folderInbox.items.filter((item) => item.watchedFolderId === folder.id && item.state !== 'REMOVED').map((item) => { const stateLabel = { DISCOVERED: localize("検出済み"), PROCESSING: localize("解析中"), READY: localize("プレビュー完了"), NEEDS_MAPPING: localize("形式の対応付けが必要"), STAGED: localize("取込処理に接続済み"), FAILED: localize("失敗"), IGNORED: localize("無視"), REMOVED: localize("削除済み") }[item.state]; return <div className="watched-file" key={item.id}><FileCheck2 size={15} /><span><strong>{item.fileName}</strong><small>{item.provider === 'ICLOUD' ? 'iCloud Drive' : localize("ローカル同期")} ・ {(item.byteSize / 1024).toFixed(1)} {localize("KB ・ 試行")} {item.attemptCount}</small></span><b className={item.state === 'READY' || item.state === 'STAGED' ? 'ready' : 'review'}>{stateLabel}</b><span className="folder-inbox-actions">{(item.state === 'FAILED' || item.state === 'IGNORED') && <button className="mini-btn" onClick={() => void folderInbox.retry(item.id)}>{localize("再試行")}</button>}{['DISCOVERED', 'READY', 'NEEDS_MAPPING', 'FAILED'].includes(item.state) && <button className="text-btn" onClick={() => void folderInbox.ignore(item.id)}>{localize("無視")}</button>}</span>{item.lastErrorCode && <small className="folder-inbox-error">{item.lastErrorCode}</small>}</div> })}</div>)}</section>}
    </div>
    <div className="import-production-master-detail" hidden={importView !== 'LOCAL'}>
    {simple && <SimpleImport total={previews.length} groups={importGroups} reading={unread.length} ready={previews.filter(canStageAll).length} waiting={Object.keys(staged).length}
      problems={previews.filter((item) => item.status === 'error').map((item) => ({ id: item.id, filename: item.filename, message: item.issues.map((issue) => localize(issue.message)).join(' / ') }))}
      busy={busy || activeRun !== null} onPick={() => inputRef.current?.click()} onDrop={(files) => void processFiles(files)} onChoose={chooseGroupAccount} onStart={() => void stageAllImports()} />}
    <ImportAdvanced folded={simple} open={needsAdvanced}>
    <section className="panel import-panel">
      {previews.some(reviewSelectionNeedsRemapping) && <p className="import-notice" role="status">{localize("選択内容が利用できなくなりました。新しい対応付けを明示的に選択してください。")}</p>}
      <div className="panel-head"><div><h2>{localize("最近のファイル")}</h2><p>{localize("ローカル、Google Drive、Gmail Inbox のプレビュー")}</p></div></div>
      <button className="drop-zone" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void processFiles(event.dataTransfer.files) }}><Import size={20} /><span>{localize("CSV / TSV / Excel / PDF / レシート画像 / ZIP / EMLをここにドロップ")}</span><small>{localize("PayPay・銀行・カード・ゆうちょ公式CSV一括ZIP・メール添付・PNG / JPEGレシート")}</small></button>
      {parserProfiles.length > 0 && previews.some((item) => /\.(?:csv|tsv)$/i.test(item.filename) && item.fileBytes) && <div className="custom-parser-files">
        <div><strong>{localize("保存済みプロファイルを明示的に適用")}</strong><small>{localize("組み込み判定を上書きする場合、ファイルとプロファイルを選んで実データをプレビューします。")}</small></div>
        {previews.filter((item) => /\.(?:csv|tsv)$/i.test(item.filename) && item.fileBytes).map((item) => {
          const preview = customParserPreviews[item.id]
          const errorCount = preview?.issues.filter((issue) => issue.severity === 'error').length ?? 0
          return <div className="custom-parser-file" key={item.id}>
            <span><strong>{item.filename}</strong><small>{item.detectedAdapterId ? localize(`現在: ${item.detectedAdapterId}`) : localize("組み込み形式では未対応")}</small></span>
            <select aria-label={localize(`${item.filename}の読み取りプロファイル`)} value={effectiveReviewParser(item)?.id ?? ''} onChange={(event) => selectCustomParserProfile(item, event.target.value)}><option value="">{localize("プロファイルを選択")}</option>{reviewParserOptionsFor(item).map((profile) => <option key={`${profile.id}@${profile.version}`} value={profile.id}>{profile.name}{localize("（優先度")} {profile.priority}）</option>)}</select>
            <button className="mini-btn" disabled={!effectiveReviewParser(item)} onClick={() => applyCustomParserProfile(item)}>{localize("適用してプレビュー")}</button>
            {preview && <div className="custom-parser-result">
              <strong>{preview.candidateCount}{localize("件の候補 /")} {preview.rejectedRowCount}{localize("行を除外 /")} {errorCount}{localize("件のエラー")}</strong>
              <span>{preview.encoding} {localize("・ 区切り「")}{preview.delimiter === '\t' ? 'TAB' : preview.delimiter}{localize("」・ ヘッダー行")} {preview.headerRow}</span>
              <label>{localize("取込先口座（口座ヒントは候補としてのみ使用）")}<select aria-label={localize(`${item.filename}の取込先口座`)} value={effectiveReviewAccountId(item, customParserAccounts[item.id])} onChange={(event) => setCustomParserAccounts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">{localize("口座を選択")}</option>{reviewAccountOptionsFor(item).filter((account) => account.accountKind === 'ASSET' || account.accountKind === 'LIABILITY').map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></label>
              <div>{preview.mappings.map((mapping) => <span className={mapping.columnIndex == null ? 'missing' : 'matched'} key={mapping.role}>{localize(customColumnRoleLabels[mapping.role])}: {mapping.configuredHeader} → {mapping.matchedHeader ?? localize("未一致")}</span>)}</div>
              {preview.issues.length > 0 && <ul>{preview.issues.slice(0, 6).map((issue, index) => <li key={`${issue.code}-${issue.row ?? 0}-${index}`}>{issue.row ? localize(`行 ${issue.row}: `) : ''}{localize(issue.message)}</li>)}</ul>}
              <small>{errorCount > 0 ? localize("エラーを解消して再プレビューするまで取込を開始できません。") : localize("この候補も次の「取込開始」後にレビューと個別承認が必要です。")}</small>
            </div>}
          </div>
        })}
      </div>}
      {previews.some((item) => item.detectedAdapterId === 'money-forward-me-household-ledger-v1' && item.status === 'ready') && <div className="custom-parser-files"><div><strong>{localize("Money Forward ME 家計簿CSV")}</strong><small>{localize("原本内の保有金融機関ごとにKakeFlow口座を明示します。振替と計算対象は元データを保持します。")}</small></div>{previews.filter((item) => item.detectedAdapterId === 'money-forward-me-household-ledger-v1' && item.status === 'ready').flatMap((item) => {
        const eligibleAccounts = eligibleMoneyForwardAccounts(reviewAccountOptionsFor(item))
        return moneyForwardInstitutions(item).map((institution, index) => <div className="custom-parser-file" key={`${item.id}:${institution}`}><span><strong>{institution}</strong><small>{item.filename} {localize("・ 口座を推測または自動作成しません。")}</small>{index === 0 && eligibleAccounts.length === 0 && <small id={`money-forward-account-empty-${item.id}`} role="status">{localize("設定ページで先に資産または負債口座を追加してください。追加するまで取込は開始できません。")}</small>}</span><select aria-label={localize(`${item.filename}の${institution}取込先口座`)} aria-describedby={eligibleAccounts.length === 0 ? `money-forward-account-empty-${item.id}` : undefined} disabled={eligibleAccounts.length === 0} value={effectiveReviewAccountId(item, moneyForwardAccounts[item.id]?.[institution])} onChange={(event) => setMoneyForwardAccounts((current) => ({ ...current, [item.id]: { ...current[item.id], [institution]: event.target.value } }))}><option value="">{localize("対応する口座を選択")}</option>{eligibleAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>)
      })}</div>}
      {previews.some((item) => item.detectedAdapterId === 'yucho-direct-ledger-v1' && item.status === 'ready') && <div className="custom-parser-files"><div><strong>{localize("ゆうちょダイレクトCSV")}</strong><small>{localize("ZIP内のCSVもファイルごとに対応する銀行口座を明示的に選択します。")}</small></div>{previews.filter((item) => item.detectedAdapterId === 'yucho-direct-ledger-v1' && item.status === 'ready').map((item) => <div className="custom-parser-file" key={item.id}><span><strong>{item.filename}</strong><small>{localize("口座情報を推測せず、選択した銀行口座へ取り込みます。")}</small></span><select aria-label={localize(`${item.filename}のゆうちょ取込先口座`)} value={effectiveReviewAccountId(item, yuchoAccounts[item.id])} onChange={(event) => setYuchoAccounts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">{localize("銀行口座を選択")}</option>{reviewAccountOptionsFor(item).filter((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'BANK').map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>)}</div>}
      {previews.some((item) => dedicatedBrokerageImport(item.detectedAdapterId) != null && item.status === 'ready') && <div className="custom-parser-files">{previews.filter((item) => dedicatedBrokerageImport(item.detectedAdapterId) != null && item.status === 'ready').map((item) => {
        const config = dedicatedBrokerageImport(item.detectedAdapterId)!
        const eligibleAccounts = brokerageAccountOptionsFor(item)
        const descriptionId = eligibleAccounts.length === 0 ? `investment-account-empty-${item.id}` : undefined
        return <div className="custom-parser-file" key={item.id}><span><strong>{config.title}</strong><small>{item.filename} ・ {config.description}</small><small>{config.accountHint}</small>{eligibleAccounts.length === 0 && <small id={descriptionId} role="status">{localize("設定ページで先に証券口座を追加してください。追加するまで保存できません。")}</small>}</span><select aria-label={localize(`${item.filename}の取込先証券口座`)} aria-describedby={descriptionId} disabled={eligibleAccounts.length === 0} value={effectiveBrokerageAccountFor(item)?.id ?? ''} onChange={(event) => setInvestmentImportAccounts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">{localize("証券口座を選択")}</option>{eligibleAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>
      })}</div>}
      {previews.some((item) => item.detectedAdapterId != null && STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId] != null && item.status === 'ready') && <div className="custom-parser-files"><div><strong>{localize("取込先口座を明示的に選択")}</strong><small>{localize("ファイル名、カード会社名、既定口座から推測せず、原本ごとに対応する口座を選択します。")}</small></div>{previews.filter((item) => item.detectedAdapterId != null && STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId] != null && item.status === 'ready').map((item) => {
        const requirement = STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId!]!
        const eligibleAccounts = reviewAccountOptionsFor(item).filter((account) => account.accountKind === requirement.kind && account.accountSubtype === requirement.subtype)
        return <div className="custom-parser-file" key={item.id}><span><strong>{item.filename}</strong><small>{item.adapterId} ・ {requirement.kindLabel}{localize("のみ選択できます。")}</small>{eligibleAccounts.length === 0 && <small id={`standard-account-empty-${item.id}`} role="status">{localize("設定ページで先に")}{requirement.kindLabel}{localize("を追加してください。追加するまで取込は開始できません。")}</small>}</span><select aria-label={localize(`${item.filename}の取込先${requirement.kindLabel}`)} disabled={eligibleAccounts.length === 0} value={effectiveReviewAccountId(item, standardImportAccounts[item.id])} onChange={(event) => { if (householdId && item.detectedAdapterId) rememberImportAccount(householdId, item.detectedAdapterId, event.target.value); chooseStandardAccount(item, event.target.value) }}><option value="">{requirement.kindLabel}{localize("を選択")}</option>{eligibleAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>
      })}</div>}
      {platformClient.runtime === 'tauri' && previews.filter(canStageAll).length > 1 && <div className="import-stage-all"><button className="primary-btn" disabled={activeRun !== null} onClick={() => void stageAllImports()}>{activeRun !== null ? localize("暗号化中…") : localize(`${previews.filter(canStageAll).length}件をまとめて取込開始`)}</button><small>{localize("口座を選択済みのファイルだけを順に取り込みます。台帳への反映はレビュー後です。")}</small></div>}
      <div className="import-list">
        {previews.map((item) => <div className="import-row" key={item.id}><div className="file-icon"><FileCheck2 size={19} /></div><div><strong>{item.filename}</strong><span>{item.adapterId ?? localize("未対応の形式")} ・ {item.encoding}{item.emailAttachmentName ? localize(` ・ 添付 ${item.emailAttachmentName}`) : ''}</span>{item.issues.length > 0 && <small className="import-row-issues" role={item.issues.some((issue) => issue.severity === 'error') ? 'alert' : 'status'}>{item.issues.slice(0, 2).map((issue) => localize(issue.message)).join(' / ')}</small>}</div><span>{item.recordCount} {localize("レコード")}</span>{billSuggestions[item.id] && platformClient.runtime === 'tauri' && <button className="mini-btn" onClick={() => void addBillReminder(item)}>{localize(`期限 ${billSuggestions[item.id].dueOn} をリマインダーに追加`)}</button>}<b className={item.status === 'ready' && !hasRakutenStatementMismatch(item) ? 'ready' : 'review'}>{aggregateAssetImported.has(item.id) ? localize("総資産履歴に反映済み") : portfolioImported.has(item.id) ? localize("資産に反映済み") : staged[item.id] ? localize("レビュー待ち") : item.status === 'ready' ? hasRakutenStatementMismatch(item) ? localize("要確認・取込可能") : localize("プレビュー完了") : item.status === 'extractable' ? item.mediaType?.startsWith('image/') ? localize("OCR待ち") : pdfOcrRequiredIds.has(item.id) ? localize("画像PDF・OCR待ち") : localize("テキスト解析待ち") : localize("確認が必要")}</b>{item.status === 'ready' && item.detectedAdapterId === 'money-forward-me-asset-trend-v1' && !aggregateAssetImported.has(item.id) ? <button className="mini-btn" disabled={platformClient.runtime !== 'tauri' || !householdId || activeRun === item.id} onClick={() => void importAggregateAssetHistory(item)}>{activeRun === item.id ? localize("保存中…") : localize("総資産履歴に保存")}</button> : item.status === 'ready' && item.detectedAdapterId === 'securities-asset-snapshot-v1' && !portfolioImported.has(item.id) ? <button className="mini-btn" disabled={platformClient.runtime !== 'tauri' || !householdId || activeRun === item.id} onClick={() => void importPortfolioSnapshot(item)}>{activeRun === item.id ? localize("保存中…") : localize("資産に保存")}</button> : item.status === 'ready' && isBrokerageTransactionAdapter(item.detectedAdapterId) && !portfolioImported.has(item.id) ? <button className="mini-btn" aria-describedby={dedicatedBrokerageImport(item.detectedAdapterId) && brokerageAccountOptionsFor(item).length === 0 ? `investment-account-empty-${item.id}` : undefined} disabled={platformClient.runtime !== 'tauri' || !householdId || activeRun === item.id || effectiveBrokerageAccountFor(item) === null} onClick={() => void importBrokerageHistory(item)}>{activeRun === item.id ? localize("保存中…") : localize("証券取引に保存")}</button> : item.status === 'ready' && item.detectedAdapterId !== 'money-forward-me-asset-trend-v1' && !staged[item.id] && !portfolioImported.has(item.id) ? <button className="mini-btn" aria-label={previews.length > 1 ? localize(`${item.filename}の取込開始`) : undefined} aria-describedby={importAccountDescriptionId(item, accounts)} disabled={platformClient.runtime !== 'tauri' || !householdId || accounts.length === 0 || !hasCompatibleStandardImportAccount(item.detectedAdapterId, accounts) || (item.detectedAdapterId === 'money-forward-me-household-ledger-v1' && !hasCompleteMoneyForwardMapping(item, moneyForwardAccounts[item.id], accounts)) || activeRun === item.id} onClick={() => void stageImport(item)}>{activeRun === item.id ? localize("暗号化中…") : platformClient.runtime === 'tauri' ? localize("取込開始") : localize("デスクトップ版のみ")}</button> : item.status === 'extractable' && !staged[item.id] ? <button className="mini-btn" disabled={platformClient.runtime !== 'tauri' || !householdId || activeRun === item.id} onClick={() => void extractDocument(item)}>{activeRun === item.id ? pdfOcrRequiredIds.has(item.id) ? localize("OCR中…") : localize("解析中…") : item.mediaType?.startsWith('image/') ? localize("画像OCR") : pdfOcrRequiredIds.has(item.id) ? localize("スキャンPDF OCR") : localize("PDFを解析")}</button> : item.status === 'unsupported' && item.fileBytes && /\.(?:csv|tsv)$/i.test(item.filename) ? <button className="mini-btn" onClick={(event) => { rescueTriggerRef.current = event.currentTarget; setRescuePreviewId(item.id) }}>{localize("このファイルを読み取る")}</button> : <span className="icon-btn" title={item.issues.map((issue) => localize(issue.message)).join('\n')}><MoreHorizontal size={18} /></span>}</div>)}
        {platformClient.runtime === 'web' && importItems.map((item) => <div className="import-row" key={item.file}><div className="file-icon"><FileCheck2 size={19} /></div><div><strong>{item.file}</strong><span>{item.source} ・ {item.time}</span></div><span>{item.records} {localize("レコード")}</span><b className={item.state}>{item.state === 'ready' ? localize("反映可能") : item.state === 'review' ? localize("確認が必要") : item.state === 'matched' ? localize("取引に照合済み") : localize("処理済み")}</b></div>)}
        {platformClient.runtime === 'tauri' && previews.length === 0 && <p className="empty-state">{localize("ファイルを選択すると、ここに解析結果が表示されます。")}</p>}
      </div>
      {protectedPdf && (() => { const item = previews.find((preview) => preview.id === protectedPdf.itemId); return item ? <PdfPasswordPrompt filename={item.filename} status={protectedPdf.status} onSubmit={(ephemeralPassword) => extractDocument(item, ephemeralPassword, protectedPdf.operation)} onCancel={() => setProtectedPdf(null)} /> : null })()}
      {rescuePreviewId && householdId && (() => { const item = previews.find((preview) => preview.id === rescuePreviewId); return item?.fileBytes ? <CustomParserRescueDialog householdId={householdId} filename={item.filename} bytes={item.fileBytes} accounts={reviewAccountOptionsFor(item)} returnFocus={rescueTriggerRef.current} onCancel={() => setRescuePreviewId(null)} onSaved={(profile, accountId) => { setParserProfiles((current) => [...current.filter((candidate) => candidate.id !== profile.id), profile]); setSelectedParserProfiles((current) => ({ ...current, [item.id]: profile.id })); setSelectedParserProfileVersions((current) => ({ ...current, [item.id]: profile.version })); applyCustomParserProfile(item, profile, accountId); setRescuePreviewId(null) }} /> : null })()}
    </section>
    </ImportAdvanced>
    <div className="import-production-review-column">
    {notice && <div className="import-notice" role="status">{notice}</div>}
    {Object.keys(staged).map((previewId) => { const source = previews.find((item) => item.id === previewId); return source && hasRakutenStatementMismatch(source) ? <div className="import-notice" role="status" key={`statement-mismatch:${previewId}`}>{localize("請求額と明細合計に差があります。原本PDFは保持したまま、返金行は「返金」、調整行は「調整」に変更し、仕訳を確認してから承認してください。")}</div> : null })}
    {Object.keys(reviewHandles).length > 1 && <ImportBatchToolbar handles={Object.values(reviewHandles)} busy={batchPosting || activeRun !== null} onPostReady={() => void commitReadyRuns()} />}
    {householdId && Object.entries(staged).map(([previewId, stagedImport]) => <DuplicateReviewGate key={`duplicate:${stagedImport.summary.runId}`} preview={stagedImport} onResolution={(candidateId, resolution) => setDuplicateResolution(previewId, candidateId, resolution)} />)}
    {householdId && Object.entries(staged).map(([previewId, stagedImport]) => <ImportReviewSection simple={simple} key={stagedImport.summary.runId} stagedImport={stagedImport} accounts={accounts} householdId={householdId} busy={batchPosting || activeRun === stagedImport.summary.runId} foldable={foldReviews} onHandle={registerReviewHandle} isReceipt={receiptStagedIds.has(previewId) || recoveredReceiptRunIds.has(stagedImport.summary.runId)} recovered={previewId.startsWith('recovered:')} sourceCompletionBlocked={sourceResumeRequiredRunIds.has(stagedImport.summary.runId)} bindingValid={stagedReviewBindingValid(previewId, stagedImport)} onRollback={() => void rollbackRun(previewId, stagedImport.summary.runId)} onCommit={(decisions) => void commitRun(previewId, stagedImport, decisions)} onReceiptLinked={() => refreshAfterReceiptLink(previewId, stagedImport.summary.runId)} />)}
    {!simple && Object.keys(staged).length === 0 && <section className="panel import-review-placeholder"><FileCheck2 size={24} /><strong>{localize("レビューするファイルを選択")}</strong><span>{localize("左のファイルで「取込開始」を選ぶと、候補・重複・原本をここで確認できます。")}</span></section>}
    </div>
    </div>
  </div>
}

/** Simple mode folds the full file panel away; it opens by itself when a file needs it. */
function ImportAdvanced({ folded, open, children }: { folded: boolean; open: boolean; children: React.ReactNode }) {
  const [chosen, setChosen] = useState(false)
  if (!folded) return <>{children}</>
  return <details className="import-advanced" open={open || chosen} onToggle={(event) => setChosen(event.currentTarget.open)}><summary>{localize("ファイルごとの詳しい設定")}</summary>{children}</details>
}

/** The statement's name as people know it, not the parser's identifier. */
function statementLabel(adapterId: string): string {
  if (adapterId.startsWith('paypay-history')) return 'PayPay'
  if (adapterId.startsWith('paypay-card')) return localize("PayPayカード")
  if (adapterId.startsWith('rakuten')) return localize("楽天カード")
  if (adapterId.startsWith('amazon')) return 'Amazon Mastercard'
  if (adapterId.startsWith('jcb')) return 'JCB'
  if (adapterId.startsWith('smbc')) return localize("三井住友カード")
  if (adapterId.startsWith('aeon')) return localize("イオンカード")
  return localize("銀行の明細")
}
