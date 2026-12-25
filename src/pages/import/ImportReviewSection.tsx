import { useEffect, useMemo, useRef, useState } from 'react'
import { PostingEntryEditor } from '../../features/import/PostingEntryEditor'
import { ReceiptReviewPanel } from '../../features/import/ReceiptReviewPanel'
import { validatePostingDecision } from '../../features/import/receiptSplitPosting'
import { HIGH_CONFIDENCE_CATEGORY_BPS, suggestLocalCategory } from '../../features/classification/localCategorySuggestion'
import type { LocalCategorySuggestion } from '../../features/classification/localCategorySuggestion'
import { platformClient } from '../../platform'
import type { AccountDto, ClassificationRuleDto, ImportPreviewDto, PostingDecisionDto, ReceiptMatchSuggestionDto, TransactionRowDto } from '../../platform'
import { localize, useI18n } from '../../i18n'
import { directionLabel, transactionTypeLabel } from '../../displayLabels'
import { REVIEW_ROWS_PER_STEP } from '../../features/import/ImportBatchToolbar'
import type { ImportReviewHandle } from '../../features/import/ImportBatchToolbar'
import { SimpleReviewControls } from '../../features/simple/pages/SimpleReviewControls'
import { applyClassificationRuleToDecision, applyLocalCategorySuggestionToDecision, clearClassificationProvenance, decisionUsesCategory, eligibleClassificationDecision, initialPostingDraft, matchingClassificationRule } from '../../features/import/postingDecisions'
import type { PostingDraft } from '../../features/import/postingDecisions'
import { yen } from '../yen'
import { ALL_ATTRIBUTION_SCOPE } from '../attributionScope'

function LocalCategorySuggestionView({ suggestion, merchantLabel, selected, onApply }: { suggestion: LocalCategorySuggestion; merchantLabel: string; selected: boolean; onApply: () => void }) {
  const { locale, text } = useI18n()
  const confidence = Math.round(suggestion.confidenceBps / 100)
  const source = text(suggestion.source === 'HISTORY' ? "確定済み履歴から提案" : "ローカルキーワードから提案")
  const reason = suggestion.source === 'HISTORY'
    ? locale === 'ja' ? `${suggestion.sampleCount}件の類似取引・${suggestion.historySharePercent ?? 0}%がこのカテゴリー${suggestion.amountConsistent === false ? '・金額差を考慮済み' : ''}` : locale === 'vi' ? `${suggestion.sampleCount} giao dịch tương tự; ${suggestion.historySharePercent ?? 0}% thuộc danh mục này${suggestion.amountConsistent === false ? '; đã giảm độ tin cậy do chênh lệch số tiền' : ''}` : `${suggestion.sampleCount} similar transactions; ${suggestion.historySharePercent ?? 0}% used this category${suggestion.amountConsistent === false ? '; confidence reduced for the amount difference' : ''}`
    : locale === 'ja' ? `キーワード「${suggestion.matchedKeyword ?? ''}」に一致` : locale === 'vi' ? `Khớp từ khóa “${suggestion.matchedKeyword ?? ''}”` : `Matched keyword “${suggestion.matchedKeyword ?? ''}”`
  return <div className="classification-rule-suggestion classification-local-suggestion"><span><strong>{source}</strong><small>{suggestion.categoryName} ・ {text("信頼度")} {confidence}%</small><small>{reason} ・ {text("端末内だけで判定")}</small></span><button type="button" className="mini-btn" aria-label={`${merchantLabel} — ${text("ローカルカテゴリー候補を適用")}`} disabled={selected} onClick={onApply}>{selected ? text("選択済み") : text("提案を適用")}</button></div>
}

export function ImportReviewSection({ simple, stagedImport, accounts, householdId, busy, isReceipt, recovered, sourceCompletionBlocked, bindingValid, foldable, onHandle, onRollback, onCommit, onReceiptLinked }: { simple: boolean; stagedImport: ImportPreviewDto; accounts: readonly AccountDto[]; householdId: string; busy: boolean; isReceipt: boolean; recovered: boolean; sourceCompletionBlocked: boolean; bindingValid: boolean; foldable: boolean; onHandle: (runId: string, handle: ImportReviewHandle | null) => void; onRollback: () => void; onCommit: (decisions: readonly PostingDecisionDto[]) => void; onReceiptLinked: () => Promise<void> }) {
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
