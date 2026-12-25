import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Check, Download, FileCheck2, Layers, Repeat2, Search, X } from 'lucide-react'
import { transactions } from '../data'
import type { AccountGroupDto } from '../features/export/accountGroupExportPlatform'
import { buildDocumentEvidence } from '../features/source-viewer/documentEvidence'
import { DocumentEvidenceViewer } from '../features/source-viewer/DocumentEvidenceViewer'
import type { SourceImagePreviewDto } from '../features/source-viewer/sourceImagePreviewPlatform'
import { toTransactionViewModel } from '../features/transactions/transactionViewModel'
import { currentMonthMetrics } from '../metrics'
import { platformClient } from '../platform'
import type { AccountDto, AttributionScopeDto, DashboardMonthlyTotalsDto, HouseholdMemberDto, ManualTransactionTypeDto, SourceRecordViewDto, TransactionDetailDto, TransactionLabelDto, TransactionRowDto, UpdatePostedTransactionInputDto } from '../platform'
import { REFUND_DONE, REFUND_WAITING } from '../features/overview/refunds'
import { storedSearchText } from '../features/transactions/ledgerSearch'
import type { LedgerSearch } from '../features/transactions/ledgerSearch'
import { localize, localizeName, useI18n } from '../i18n'
import { showToast } from '../toast'
import { evidenceRoleLabel, sourceTypeLabel, transactionTypeLabel } from '../displayLabels'
import { TransferPairStrip } from '../features/transactions/TransferPairStrip'
import { changeTransactions } from '../features/transactions/ledgerEdits'
import { TidyPanel } from '../features/tidy/TidyPanel'
import { loadAllRows } from '../features/tidy/tidyMerchants'
import { yen } from './yen'
import { accountGroupExportPlatform, sourceImagePreviewPlatform } from './platforms'
import { currentTokyoDate, periodFromMonth } from './period'
import { TRANSACTIONS_HEADING_ID, transactionLabelNames } from './transactionLabels'
import { PageHeader } from './PageHeader'
import { TransactionRows } from './TransactionRows'

type TransactionEntryDraft = { id: string; accountId: string; side: 'DEBIT' | 'CREDIT'; amountJpy: string }

function TransactionSplitEditor({ total, side, categoryAccounts, initialRows, onApply, onCancel }: { total: number; side: 'DEBIT' | 'CREDIT'; categoryAccounts: readonly AccountDto[]; initialRows: readonly TransactionEntryDraft[]; onApply: (rows: readonly TransactionEntryDraft[]) => void; onCancel: () => void }) {
  const [rows, setRows] = useState<readonly TransactionEntryDraft[]>(() => initialRows.length === 1 ? [...initialRows, { id: crypto.randomUUID(), accountId: '', side, amountJpy: '' }] : initialRows)
  const allocated = rows.reduce((sum, row) => sum + (/^\d+$/.test(row.amountJpy) ? Number(row.amountJpy) : 0), 0)
  const remainder = total - allocated
  const valid = rows.length >= 2 && remainder === 0 && rows.every((row) => row.accountId && /^\d+$/.test(row.amountJpy) && Number(row.amountJpy) > 0)
  const update = (id: string, change: Partial<TransactionEntryDraft>) => setRows((current) => current.map((row) => row.id === id ? { ...row, ...change } : row))
  return <section className="transaction-split-editor" aria-label={localize("取引の分割")}><header><div><strong>{localize("取引を分割")}</strong><span>{localize("カテゴリごとの金額を入力してください。仕訳の合計は変わりません。")}</span></div><button className="icon-btn" aria-label={localize("分割編集を閉じる")} onClick={onCancel}><X size={16} /></button></header><div className="split-row-list">{rows.map((row, index) => <div className="split-row" key={row.id}><span>{index + 1}</span><select aria-label={localize(`分割${index + 1}のカテゴリ`)} value={row.accountId} onChange={(event) => update(row.id, { accountId: event.target.value })}><option value="">{localize("カテゴリを選択")}</option>{categoryAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select><input aria-label={localize(`分割${index + 1}の金額`)} inputMode="numeric" value={row.amountJpy} onChange={(event) => update(row.id, { amountJpy: event.target.value.replace(/\D/g, '') })} placeholder="0" /><button className="text-btn" disabled={rows.length <= 2} onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}>{localize("削除")}</button></div>)}</div><button className="secondary-btn split-add" onClick={() => setRows((current) => [...current, { id: crypto.randomUUID(), accountId: '', side, amountJpy: '' }])}>{localize("＋ 分割行を追加")}</button><footer><div className={remainder === 0 ? 'split-remainder complete' : 'split-remainder'}><span>{localize("残り")}</span><strong>{yen(remainder)}</strong>{remainder === 0 && <Check size={15} aria-label={localize("分割金額一致")} />}</div><button className="secondary-btn" onClick={onCancel}>{localize("キャンセル")}</button><button className="primary-btn" disabled={!valid} onClick={() => onApply(rows)}>{localize("分割を適用")}</button></footer></section>
}

function statementFieldsFromRecords(records: readonly SourceRecordViewDto[]): readonly (readonly [string, string])[] {
  for (const record of records) {
    try {
      const payload: unknown = JSON.parse(record.payloadJson)
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) continue
      const fields = (payload as { fields?: unknown }).fields
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue
      const entries = Object.entries(fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      const names = new Set(entries.map(([name]) => name))
      if (names.has('利用日') && (names.has('利用店名・商品名') || names.has('利用店名')) && names.has('支払方法')) return entries
    } catch { /* A malformed source row remains available in the raw evidence viewer. */ }
  }
  return []
}

function CardStatementSourceFields({ records }: { records: readonly SourceRecordViewDto[] }) {
  const entries = statementFieldsFromRecords(records)
  if (entries.length === 0) return null
  return <section className="card-statement-source-fields" aria-label={localize("カード明細情報")}><header><h3>{localize("カード明細情報")}</h3><span>{localize("原本の列名と値")}</span></header><dl>{entries.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value || '—'}</dd></div>)}</dl></section>
}

function TransactionDetailPanel({ detail, accounts, members, returnFocus, onClose, onSave, onChanged }: { detail: TransactionDetailDto; accounts: readonly AccountDto[]; members: readonly HouseholdMemberDto[]; returnFocus: HTMLElement | null; onClose: () => void; onSave: (input: UpdatePostedTransactionInputDto) => Promise<void>; onChanged: () => void }) {
  const { text } = useI18n()
  const [occurredOn, setOccurredOn] = useState(detail.occurredOn)
  const [transactionType, setTransactionType] = useState(detail.transactionType)
  const [payee, setPayee] = useState(detail.payee ?? '')
  const [description, setDescription] = useState(detail.description ?? '')
  const [attribution, setAttribution] = useState(detail.attributedMemberId ?? 'HOUSEHOLD')
  const [audience, setAudience] = useState(detail.audienceMemberId ?? 'SHARED')
  const [calculationTarget, setCalculationTarget] = useState(detail.calculationTarget)
  const [sourceAudiences, setSourceAudiences] = useState<Record<string, string>>(() => Object.fromEntries(detail.sourceEvidence.map((evidence) => [evidence.sourceDocumentId, evidence.audienceMemberId ?? 'SHARED'])))
  const [entries, setEntries] = useState<readonly TransactionEntryDraft[]>(() => detail.entries.map((entry) => ({ id: entry.id, accountId: entry.accountId, side: entry.side, amountJpy: String(entry.amountJpy) })))
  const [splitOpen, setSplitOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [sourceRecords, setSourceRecords] = useState<readonly SourceRecordViewDto[]>([])
  const [sourceHashes, setSourceHashes] = useState<Record<string, string>>({})
  const [selectedSourceRecordId, setSelectedSourceRecordId] = useState<string | null>(null)
  const [sourceBusy, setSourceBusy] = useState(false)
  const [sourceImagePreview, setSourceImagePreview] = useState<SourceImagePreviewDto | null>(null)
  const [sourceImageSize, setSourceImageSize] = useState<{ width: number; height: number } | null>(null)
  const [ruleBusy, setRuleBusy] = useState(false)
  const dialogRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
    return () => { if (returnFocus?.isConnected) returnFocus.focus() }
  }, [returnFocus])
  useEffect(() => {
    let active = true
    void Promise.all(detail.sourceEvidence.map(async (evidence) => [evidence.sourceDocumentId, (await platformClient.getSourceDocument(detail.householdId, evidence.sourceDocumentId)).sha256] as const)).then((items) => {
      if (active) setSourceHashes(Object.fromEntries(items))
    }).catch(() => undefined)
    return () => { active = false }
  }, [detail.householdId, detail.sourceEvidence])
  useEffect(() => {
    let active = true
    if (detail.sourceEvidence.length > 0) {
      void platformClient.listTransactionSourceRecords(detail.householdId, detail.id)
        .then((records) => { if (active) setSourceRecords(records) })
        .catch(() => undefined)
    }
    return () => { active = false }
  }, [detail.householdId, detail.id, detail.sourceEvidence.length])
  useEffect(() => {
    const evidenceList = dialogRef.current?.querySelector<HTMLElement>('.evidence-list')
    const verifiedHash = Object.values(sourceHashes)[0]
    if (evidenceList && verifiedHash) evidenceList.dataset.sha256 = verifiedHash
  }, [sourceHashes])
  useEffect(() => {
    const closeEvidence = () => setSelectedSourceRecordId(null)
    globalThis.addEventListener('kakeflow:evidence-close', closeEvidence)
    return () => globalThis.removeEventListener('kakeflow:evidence-close', closeEvidence)
  }, [])
  const debitTotal = entries.filter((entry) => entry.side === 'DEBIT').reduce((sum, entry) => sum + (Number(entry.amountJpy) || 0), 0)
  const creditTotal = entries.filter((entry) => entry.side === 'CREDIT').reduce((sum, entry) => sum + (Number(entry.amountJpy) || 0), 0)
  const splitShape = transactionType === 'INCOME' || transactionType === 'INTEREST'
    ? { side: 'CREDIT' as const, kind: 'INCOME' as const }
    : transactionType === 'REFUND'
      ? { side: 'CREDIT' as const, kind: 'EXPENSE' as const }
      : transactionType === 'EXPENSE' || transactionType === 'CARD_PURCHASE' || transactionType === 'FEE'
        ? { side: 'DEBIT' as const, kind: 'EXPENSE' as const }
        : null
  const splitCategoryAccounts = splitShape ? accounts.filter((account) => account.accountKind === splitShape.kind) : []
  const splitCategoryIds = new Set(splitCategoryAccounts.map((account) => account.id))
  const splitEntries = splitShape ? entries.filter((entry) => entry.side === splitShape.side && splitCategoryIds.has(entry.accountId)) : []
  const splitTotal = splitEntries.reduce((sum, entry) => sum + (Number(entry.amountJpy) || 0), 0)
  const applySplit = (rows: readonly TransactionEntryDraft[]) => {
    if (!splitShape) return
    setEntries((current) => [...current.filter((entry) => !(entry.side === splitShape.side && splitCategoryIds.has(entry.accountId))), ...rows])
    setSplitOpen(false)
    setNotice(localize("分割を仕訳へ反映しました。「変更を保存」で確定してください。"))
  }
  const updateEntry = (index: number, change: Partial<(typeof entries)[number]>) => setEntries((current) => current.map((entry, currentIndex) => currentIndex === index ? { ...entry, ...change } : entry))
  const showSourceRecord = async (sourceRecordId: string) => {
    setSelectedSourceRecordId(sourceRecordId)
    setSourceImagePreview(null); setSourceImageSize(null)
    setSourceBusy(true)
    try {
      if (!sourceRecords.some((record) => record.id === sourceRecordId)) setSourceRecords(await platformClient.listTransactionSourceRecords(detail.householdId, detail.id))
      const evidence = detail.sourceEvidence.find((item) => item.sourceRecordId === sourceRecordId)
      if (evidence && !sourceHashes[evidence.sourceDocumentId]) {
        const sourceDocument = await platformClient.getSourceDocument(detail.householdId, evidence.sourceDocumentId)
        setSourceHashes((current) => ({ ...current, [evidence.sourceDocumentId]: sourceDocument.sha256 }))
      }
      if (evidence?.mediaType.startsWith('image/')) {
        try {
          const preview = await sourceImagePreviewPlatform.get(detail.householdId, evidence.sourceDocumentId)
          setSourceImagePreview(preview)
          const image = new Image()
          image.onload = () => setSourceImageSize({ width: image.naturalWidth, height: image.naturalHeight })
          image.src = preview.dataUrl
        } catch {
          setNotice(localize("原本行は読み込みましたが、画像プレビューを表示できませんでした。"))
        }
      }
    }
    catch { setNotice(localize("原本レコードを読み込めませんでした。")) }
    finally { setSourceBusy(false) }
  }
  const selectedSource = sourceRecords.find((record) => record.id === selectedSourceRecordId) ?? null
  const formattedSourcePayload = (() => {
    if (!selectedSource) return ''
    try { return JSON.stringify(JSON.parse(selectedSource.payloadJson), null, 2) }
    catch { return selectedSource.payloadJson }
  })()
  const documentEvidence = selectedSource ? buildDocumentEvidence(selectedSource) : null
  const selectedSourceEvidence = detail.sourceEvidence.find((evidence) => evidence.sourceRecordId === selectedSourceRecordId)
  const selectedSourceFilename = selectedSourceEvidence?.originalFilename
  const applyBestRule = async () => {
    setRuleBusy(true); setNotice('')
    try {
      const preview = await platformClient.previewClassificationRules({ householdId: detail.householdId, merchant: detail.payee, description: detail.description })
      const winner = preview.matches.find((rule) => rule.id === preview.winningRuleId)
      if (!winner) { setNotice(localize("この取引に一致する有効な分類ルールはありません。")); return }
      await platformClient.applyClassificationRule({ householdId: detail.householdId, transactionId: detail.id, ruleId: winner.id, expectedTransactionUpdatedAt: detail.updatedAt })
      setNotice(localize(`${winner.name} を適用し、${winner.categoryName} に分類しました。`)); onChanged()
    } catch { setNotice(localize("分類ルールを適用できませんでした。取引が更新されている可能性があります。")) }
    finally { setRuleBusy(false) }
  }
  const waitsForRefund = detail.tags?.includes(REFUND_WAITING) ?? false
  const toggleRefund = async () => {
    setBusy(true); setNotice('')
    try {
      await platformClient.bulkUpdateTransactionMetadata({ householdId: detail.householdId, transactionIds: [detail.id], addLabels: [], removeLabels: [], addTags: waitsForRefund ? [] : [REFUND_WAITING], removeTags: waitsForRefund ? [REFUND_WAITING] : [REFUND_DONE] })
      showToast(waitsForRefund ? localize("返金待ちをやめました。") : localize("返金を待ちます。戻ってきたらホームでお知らせします。")); onChanged(); onClose()
    } catch { setNotice(localize("保存できませんでした。もう一度お試しください。")) } finally { setBusy(false) }
  }
  const saveDossier = async () => {
    setBusy(true)
    try {
      const saved = await accountGroupExportPlatform.saveEvidenceDossier(detail.householdId, detail.id, currentTokyoDate())
      if (saved) showToast(localize("証拠書類PDFを保存しました。"))
    } catch { setNotice(localize("証拠書類PDFを作成できませんでした。")); showToast(localize("証拠書類PDFを作成できませんでした。"), 'error') } finally { setBusy(false) }
  }
  const save = async () => {
    if (entries.length < 2 || debitTotal <= 0 || debitTotal !== creditTotal || entries.some((entry) => !entry.accountId || !/^\d+$/.test(entry.amountJpy) || Number(entry.amountJpy) <= 0)) {
      setNotice(localize("借方と貸方を同額にし、すべての口座と金額を入力してください。")); return
    }
    setBusy(true); setNotice('')
    try {
      await onSave({
        householdId: detail.householdId, transactionId: detail.id, occurredOn, postedOn: detail.postedOn,
        transactionType, payee: payee.trim() || null, description: description.trim() || null,
        calculationTarget,
        attributionKind: attribution === 'HOUSEHOLD' ? 'HOUSEHOLD' : 'MEMBER', attributedMemberId: attribution === 'HOUSEHOLD' ? null : attribution,
        audienceVisibility: audience === 'SHARED' ? 'SHARED' : 'PERSONAL', audienceMemberId: audience === 'SHARED' ? null : audience,
        entries: entries.map((entry) => ({ id: entry.id || crypto.randomUUID(), accountId: entry.accountId, side: entry.side, amountJpy: Number(entry.amountJpy) })),
      })
    } catch { setNotice(localize("変更を保存できませんでした。入力内容を確認してください。")) }
    finally { setBusy(false) }
  }
  const updateSourceAudience = async (sourceDocumentId: string) => {
    const selected = sourceAudiences[sourceDocumentId] ?? 'SHARED'
    setSourceBusy(true); setNotice('')
    try {
      await platformClient.updateSourceDocumentAudience({ householdId: detail.householdId, sourceDocumentId, audienceVisibility: selected === 'SHARED' ? 'SHARED' : 'PERSONAL', audienceMemberId: selected === 'SHARED' ? null : selected })
      setNotice(localize("原本の表示区分を更新しました。リンク先取引の帰属・表示区分は変更していません。"))
    } catch { setNotice(localize("原本の表示区分を更新できませんでした。")) }
    finally { setSourceBusy(false) }
  }
  const assignmentMembers = (currentId: string | null) => members.filter((member) => member.status === 'ACTIVE' || member.id === currentId)
  const pageImages = sourceImagePreview && sourceImageSize ? { 1: { src: sourceImagePreview.dataUrl, width: sourceImageSize.width, height: sourceImageSize.height, alt: localize(`${sourceImagePreview.filename} 原本`) } } : undefined
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') { if (!busy) { event.preventDefault(); onClose() }; return }
    if (event.key !== 'Tab') return
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])') ?? [])]
    if (focusable.length === 0) { event.preventDefault(); headingRef.current?.focus(); return }
    const activeIndex = focusable.indexOf(document.activeElement as HTMLElement)
    if (event.shiftKey && activeIndex <= 0) { event.preventDefault(); focusable[focusable.length - 1].focus() }
    else if (!event.shiftKey && (activeIndex === -1 || activeIndex === focusable.length - 1)) { event.preventDefault(); focusable[0].focus() }
  }
  return <div className="detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section ref={dialogRef} className="transaction-detail-panel" role="dialog" aria-modal="true" aria-labelledby="transaction-detail-title" onKeyDown={handleKeyDown}><div className="panel-head"><div><p>{localize("取引詳細")}</p><h2 ref={headingRef} tabIndex={-1} id="transaction-detail-title">{detail.payee ?? detail.description ?? detail.id}</h2><span className={calculationTarget ? 'calculation-badge included' : 'calculation-badge excluded'}>{calculationTarget ? localize("計算対象") : localize("集計対象外")}</span></div><button className="icon-btn" aria-label={localize("取引詳細を閉じる")} disabled={busy} onClick={onClose}><X size={18} /></button></div>{transactionType === 'CARD_PAYMENT' && <aside className="card-payment-info"><Repeat2 size={16} /><span><strong>{localize("カード支払・振替")}</strong><small>{localize("支出ではありません — 購入時に計上済み")}</small></span></aside>}<div className="detail-fields"><label>{localize("取引日")}<input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} /></label><label>{localize("取引種別")}<select value={transactionType} onChange={(event) => { setTransactionType(event.target.value as ManualTransactionTypeDto); setSplitOpen(false) }}>{['EXPENSE', 'INCOME', 'TRANSFER', 'CARD_PURCHASE', 'CARD_PAYMENT', 'REFUND', 'FEE', 'INTEREST', 'ADJUSTMENT'].map((type) => <option key={type} value={type}>{transactionTypeLabel(type, text)}</option>)}</select></label><label>{localize("支払先")}<input value={payee} onChange={(event) => setPayee(event.target.value)} /></label><label>{localize("メモ")}<input value={description} onChange={(event) => setDescription(event.target.value)} /></label></div><div className="family-assignment-fields"><fieldset><legend>{localize("家族内の帰属")}</legend><p>{localize("誰の支出・収入として集計するかを設定します。支払口座の所有者とは別です。")}</p><select aria-label={localize("取引の家族内の帰属")} value={attribution} onChange={(event) => setAttribution(event.target.value)}><option value="HOUSEHOLD">{localize("世帯共通")}</option>{assignmentMembers(detail.attributedMemberId).map((member) => <option key={member.id} value={member.id}>{member.displayName}{member.status === 'ARCHIVED' ? localize("（アーカイブ済み）") : ''}</option>)}</select></fieldset><fieldset><legend>{localize("表示区分")}</legend><p>{localize("「個人」もこの端末内の整理用ラベルであり、閲覧制限ではありません。")}</p><select aria-label={localize("取引の表示区分")} value={audience} onChange={(event) => setAudience(event.target.value)}><option value="SHARED">{localize("共有")}</option>{assignmentMembers(detail.audienceMemberId).map((member) => <option key={member.id} value={member.id}>{localize("個人・")}{member.displayName}{member.status === 'ARCHIVED' ? localize("（アーカイブ済み）") : ''}</option>)}</select></fieldset></div><label className="calculation-target-control"><input type="checkbox" checked={calculationTarget} onChange={(event) => setCalculationTarget(event.target.checked)} /><span><strong>{localize("家計の集計に含める")}</strong><small>{localize("オフにするとダッシュボード、予算、レポートの集計から外れます。台帳の仕訳は削除されず、口座・カード残高も変わりません。")}</small></span></label><div className="detail-section-head"><div><h3>{localize("仕訳")}</h3><span>{localize("借方")} {yen(debitTotal)} {localize("/ 貸方")} {yen(creditTotal)}</span></div><div><button className="secondary-btn" disabled={ruleBusy} onClick={() => void applyBestRule()}>{ruleBusy ? localize("照合中…") : localize("分類ルールを適用")}</button>{splitShape && splitEntries.length > 0 && <button className="secondary-btn" aria-expanded={splitOpen} onClick={() => setSplitOpen((value) => !value)}>{localize("取引を分割…")}</button>}<button className="secondary-btn" onClick={() => setEntries((current) => [...current, { id: crypto.randomUUID(), accountId: '', side: 'DEBIT' as const, amountJpy: '' }])}>{localize("仕訳行を追加")}</button></div></div>{splitOpen && splitShape && <TransactionSplitEditor total={splitTotal} side={splitShape.side} categoryAccounts={splitCategoryAccounts} initialRows={splitEntries} onApply={applySplit} onCancel={() => setSplitOpen(false)} />}<div className="journal-editor">{entries.map((entry, index) => <div className="journal-line" key={entry.id}><select aria-label={localize(`仕訳${index + 1}の借貸`)} value={entry.side} onChange={(event) => updateEntry(index, { side: event.target.value as 'DEBIT' | 'CREDIT' })}><option value="DEBIT">{localize("借方")}</option><option value="CREDIT">{localize("貸方")}</option></select><select aria-label={localize(`仕訳${index + 1}の口座`)} value={entry.accountId} onChange={(event) => updateEntry(index, { accountId: event.target.value })}><option value="">{localize("口座を選択")}</option>{accounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select><input aria-label={localize(`仕訳${index + 1}の金額`)} inputMode="numeric" value={entry.amountJpy} onChange={(event) => updateEntry(index, { amountJpy: event.target.value })} /><button className="text-btn" aria-label={localize(`仕訳${index + 1}を削除`)} disabled={entries.length <= 2} onClick={() => setEntries((current) => current.filter((_, currentIndex) => currentIndex !== index))}>{localize("削除")}</button></div>)}</div><CardStatementSourceFields records={sourceRecords} /><div className="evidence-list"><h3>{localize("原本・証跡")}</h3><p className="source-audience-help">{localize("原本自体の整理ラベルです。リンク先取引の帰属・表示区分とは別に管理します。")}</p>{detail.sourceEvidence.length === 0 ? <p>{localize("手動入力のため原本はありません。")}</p> : detail.sourceEvidence.map((evidence) => { const sourceAudience = sourceAudiences[evidence.sourceDocumentId] ?? (evidence.audienceMemberId ?? 'SHARED'); return <div className="source-evidence-item" key={evidence.sourceDocumentId + '-' + evidence.sourceRecordId}><button type="button" className={'source-evidence-button ' + (selectedSourceRecordId === evidence.sourceRecordId ? 'active' : '')} onClick={() => void showSourceRecord(evidence.sourceRecordId)}><FileCheck2 size={16} /><span><strong>{evidence.originalFilename}</strong><small>{sourceTypeLabel(evidence.sourceType, text)} {localize("・ 行")} {evidence.rowNumber} ・ {evidenceRoleLabel(evidence.evidenceRole, text)}</small><small>{localize("原本:")} {sourceAudience === 'SHARED' ? localize("共有") : localize("個人・") + (members.find((member) => member.id === sourceAudience)?.displayName ?? evidence.audienceMemberName ?? localize("メンバー"))}</small></span><em>{sourceBusy && selectedSourceRecordId === evidence.sourceRecordId ? localize("読込中…") : localize("原本行を表示")}</em></button><div className="source-audience-editor"><label>{localize("原本の表示区分")}<select aria-label={evidence.originalFilename + localize("の原本表示区分")} value={sourceAudience} onChange={(event) => setSourceAudiences((current) => ({ ...current, [evidence.sourceDocumentId]: event.target.value }))}><option value="SHARED">{localize("共有")}</option>{assignmentMembers(evidence.audienceMemberId).map((member) => <option key={member.id} value={member.id}>{localize("個人・")}{member.displayName}{member.status === 'ARCHIVED' ? localize("（アーカイブ済み）") : ''}</option>)}</select></label><button className="secondary-btn" aria-label={evidence.originalFilename + localize("の原本区分を保存")} disabled={sourceBusy} onClick={() => void updateSourceAudience(evidence.sourceDocumentId)}>{localize("原本区分を保存")}</button></div></div> })}</div>{selectedSource && (documentEvidence ? <DocumentEvidenceViewer evidence={documentEvidence} filename={selectedSourceFilename} pageImages={pageImages} pdfSource={selectedSourceEvidence?.mediaType === 'application/pdf' ? { householdId: detail.householdId, sourceDocumentId: selectedSourceEvidence.sourceDocumentId } : undefined} /> : <section className="source-record-viewer" aria-label={localize("原本レコード")}><div><strong>{evidenceRoleLabel(selectedSource.evidenceRole ?? 'PRIMARY', text)} {localize("・ 行")} {selectedSource.rowNumber}</strong><small>{localize("改変されていない取込時の値")}</small></div><pre>{formattedSourcePayload}</pre></section>)}{notice && <p role="status">{notice}</p>}<div className="detail-actions"><span>{detail.sourceEvidence.length > 0 ? localize("原本とのリンクを保持したまま修正します。") : localize("手動取引")}</span>{platformClient.runtime === 'tauri' && ['EXPENSE', 'CARD_PURCHASE'].includes(detail.transactionType) && <button className="secondary-btn" aria-pressed={waitsForRefund} disabled={busy} onClick={() => void toggleRefund()}>{waitsForRefund ? localize("返金待ちをやめる") : localize("返金を待つ")}</button>}{platformClient.runtime === 'tauri' && <button className="secondary-btn" disabled={busy} onClick={() => void saveDossier()}>{localize("証拠書類PDF")}</button>}<button className="secondary-btn" disabled={busy} onClick={onClose}>{localize("キャンセル")}</button><button className="primary-btn" disabled={busy || debitTotal !== creditTotal} onClick={() => void save()}>{busy ? localize("保存中…") : localize("変更を保存")}</button></div></section></div>
}

export function TransactionsPage({ householdId, accountGroupId, accountGroups, onAccountGroupChange, attributionScope, revision, month, basis, onBasisChange, accounts, members, onChanged, onSearch, tidyRequest = 0 }: { tidyRequest?: number; onSearch: (query: string) => void; householdId: string | null; accountGroupId: string | null; accountGroups: readonly AccountGroupDto[]; onAccountGroupChange: (groupId: string | null) => void; attributionScope: AttributionScopeDto; revision: number; month: string; basis: 'ACCRUAL' | 'CASH'; onBasisChange: (basis: 'ACCRUAL' | 'CASH') => void; accounts: readonly AccountDto[]; members: readonly HouseholdMemberDto[]; onChanged: () => void }) {
  const { text } = useI18n()
  const [query, setQuery] = useState('')
  const [globalAmountRange, setGlobalAmountRange] = useState<{ min: number | null; max: number | null }>({ min: null, max: null })
  const amountFiltered = globalAmountRange.min !== null || globalAmountRange.max !== null
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER_PAYMENT' | 'REFUND'>('ALL')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportNotice, setExportNotice] = useState('')
  const [calculationFilter, setCalculationFilter] = useState<'ALL' | 'INCLUDED' | 'EXCLUDED'>('ALL')
  const [labelFilter, setLabelFilter] = useState<TransactionLabelDto | ''>('')
  const [tagFilter, setTagFilter] = useState('')
  const [liveRows, setLiveRows] = useState<readonly TransactionRowDto[]>([])
  const [liveTotals, setLiveTotals] = useState<DashboardMonthlyTotalsDto | null>(null)
  const [ledgerPage, setLedgerPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [totalItems, setTotalItems] = useState(0)
  const [loadError, setLoadError] = useState(false)
  const [tidying, setTidying] = useState(tidyRequest > 0)
  const loadTidyRows = useCallback(() => householdId ? loadAllRows(platformClient.queryTransactions, householdId) : Promise.resolve([]), [householdId])
  const [showManual, setShowManual] = useState(false)
  const [manualDate, setManualDate] = useState(`${month}-01`)
  const [manualType, setManualType] = useState<ManualTransactionTypeDto>('EXPENSE')
  const [manualPayee, setManualPayee] = useState('')
  const [manualDescription, setManualDescription] = useState('')
  const [manualAmount, setManualAmount] = useState('')
  const [manualDebit, setManualDebit] = useState('')
  const [manualCredit, setManualCredit] = useState('')
  const [manualAttribution, setManualAttribution] = useState('HOUSEHOLD')
  const [manualAudience, setManualAudience] = useState('SHARED')
  const [manualBusy, setManualBusy] = useState(false)
  const [manualNotice, setManualNotice] = useState('')
  const [selectedDetail, setSelectedDetail] = useState<TransactionDetailDto | null>(null)
  const detailReturnFocus = useRef<HTMLElement | null>(null)
  const [detailNotice, setDetailNotice] = useState('')
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<ReadonlySet<string>>(new Set())
  const [metadataOperation, setMetadataOperation] = useState<'ADD' | 'REMOVE'>('ADD')
  const [metadataLabel, setMetadataLabel] = useState<TransactionLabelDto | ''>('')
  const [metadataTags, setMetadataTags] = useState('')
  const [bulkCategoryAccountId, setBulkCategoryAccountId] = useState('')
  const [bulkCalculationTarget, setBulkCalculationTarget] = useState<'INCLUDED' | 'EXCLUDED' | ''>('')
  const [bulkAttribution, setBulkAttribution] = useState('')
  const [metadataBusy, setMetadataBusy] = useState(false)
  const [metadataNotice, setMetadataNotice] = useState('')
  const desktop = platformClient.runtime === 'tauri'

  useEffect(() => {
    const receiveGlobalSearch = (event: Event) => {
      const search = (event as CustomEvent<LedgerSearch>).detail
      setGlobalAmountRange({ min: search.min, max: search.max })
      setQuery(search.text)
    }
    globalThis.addEventListener('kakeflow:global-search', receiveGlobalSearch)
    const receiveManualEntry = () => setShowManual(true)
    globalThis.addEventListener('kakeflow:manual-entry', receiveManualEntry)
    return () => { globalThis.removeEventListener('kakeflow:global-search', receiveGlobalSearch); globalThis.removeEventListener('kakeflow:manual-entry', receiveManualEntry) }
  }, [])

  useEffect(() => {
    if (!desktop || !householdId) return
    let active = true
    const period = periodFromMonth(month)
    const request = { householdId, accountGroupId, attributionScope, accountingBasis: basis, calculationTargetFilter: calculationFilter, label: labelFilter || null, tag: tagFilter.trim() || null, fromDate: period.fromDate, toDate: period.toDate, search: storedSearchText(query.trim(), accounts, localizeName) || null }
    // Amounts are compared here, not in the ledger, so an amount search needs the whole month at once.
    const loadLedger = async () => {
      if (!amountFiltered) return platformClient.queryTransactions({ ...request, page: ledgerPage, pageSize: 25 })
      const first = await platformClient.queryTransactions({ ...request, page: 1, pageSize: 100 })
      const items = [...first.items]
      for (let page = 2; page <= first.totalPages; page += 1) items.push(...(await platformClient.queryTransactions({ ...request, page, pageSize: 100 })).items)
      return { ...first, items, totalPages: 1 }
    }
    setLoadError(false)
    void Promise.all([
      loadLedger(),
      platformClient.queryDashboard({ householdId, accountGroupId, attributionScope, month: period.month, accountingBasis: basis }),
    ]).then(([page, totals]) => {
      if (active) { setLiveRows(page.items); setLiveTotals(totals); setTotalPages(page.totalPages); setTotalItems(page.totalItems) }
    }).catch(() => {
      if (active) { setLiveRows([]); setLiveTotals(null); setTotalPages(0); setTotalItems(0); setLoadError(true) }
    })
    return () => { active = false }
  }, [accountGroupId, accounts, amountFiltered, attributionScope, basis, calculationFilter, desktop, householdId, labelFilter, ledgerPage, month, query, revision, tagFilter])

  useEffect(() => { setLedgerPage(1) }, [accountGroupId, attributionScope, basis, calculationFilter, householdId, labelFilter, month, query, tagFilter])
  useEffect(() => { setManualDate(`${month}-01`) }, [month])
  useEffect(() => { setSelectedTransactionIds(new Set()); setMetadataNotice('') }, [householdId, month])

  const basisTransactions = transactions.filter((transaction) => basis === 'ACCRUAL' ? transaction.accountingEffect !== 'CASH_ONLY' : transaction.accountingEffect !== 'ACCRUAL_ONLY')
  const displayRows = desktop ? liveRows.map(toTransactionViewModel) : basisTransactions
  const searchedRows = (desktop ? displayRows : displayRows.filter((t) => `${t.merchant}${t.category}${t.account}`.toLowerCase().includes(query.toLowerCase()))).filter((transaction) => {
    const amount = Math.abs(transaction.amount)
    return (globalAmountRange.min === null || amount >= globalAmountRange.min) && (globalAmountRange.max === null || amount <= globalAmountRange.max)
  })
  // Net of the selected rows on this page (expenses are negative), shown next to the selection count.
  const selectedNetJpy = displayRows.reduce((sum, transaction) => selectedTransactionIds.has(transaction.id) ? sum + transaction.amount : sum, 0)
  const visible = searchedRows.filter((transaction) => {
    const type = transaction.transactionType ?? (transaction.amount >= 0 ? 'INCOME' : 'EXPENSE')
    if (transactionTypeFilter === 'ALL') return true
    if (transactionTypeFilter === 'TRANSFER_PAYMENT') return type === 'TRANSFER' || type === 'CARD_PAYMENT'
    return type === transactionTypeFilter
  })
  const basisExpense = desktop ? liveTotals?.expenseJpy ?? 0 : basis === 'ACCRUAL' ? currentMonthMetrics.expense : currentMonthMetrics.cashOutflow
  const basisIncome = desktop ? liveTotals?.incomeJpy ?? 0 : currentMonthMetrics.income
  const openDetail = async (transactionId: string, trigger: HTMLElement | null) => {
    if (!desktop || !householdId) return
    setDetailNotice('')
    detailReturnFocus.current = trigger
    try { setSelectedDetail(await platformClient.getTransactionDetail(householdId, transactionId)) }
    catch { setDetailNotice(localize("取引詳細を読み込めませんでした。")) }
  }
  // Other screens (the Simple-mode "Edit" toast) open a transaction's detail through this event.
  const openDetailRef = useRef(openDetail)
  openDetailRef.current = openDetail
  useEffect(() => {
    const receiveOpenTransaction = (event: Event) => {
      const transactionId = (event as CustomEvent<{ transactionId?: unknown }>).detail?.transactionId
      // Opened from outside the page, so there is no row to go back to: closing the panel focuses the page heading.
      if (typeof transactionId === 'string' && transactionId) void openDetailRef.current(transactionId, document.getElementById(TRANSACTIONS_HEADING_ID))
    }
    globalThis.addEventListener('kakeflow:open-transaction', receiveOpenTransaction)
    return () => globalThis.removeEventListener('kakeflow:open-transaction', receiveOpenTransaction)
  }, [])
  const saveDetail = async (input: UpdatePostedTransactionInputDto) => {
    await platformClient.updateTransaction(input)
    setSelectedDetail(null); onChanged(); setDetailNotice(localize("取引と仕訳を更新しました。"))
  }
  const toggleTransactionSelection = (transactionId: string, selected: boolean) => {
    setSelectedTransactionIds((current) => {
      const next = new Set(current)
      if (selected) {
        if (next.size >= 200) { setMetadataNotice(localize("一度に編集できる取引は200件までです。")); return current }
        next.add(transactionId)
      } else next.delete(transactionId)
      return next
    })
  }
  const toggleVisibleTransactions = () => {
    const visibleIds = visible.map((transaction) => transaction.id)
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedTransactionIds.has(id))
    setSelectedTransactionIds((current) => {
      const next = new Set(current)
      if (allSelected) visibleIds.forEach((id) => next.delete(id))
      else visibleIds.slice(0, Math.max(0, 200 - next.size)).forEach((id) => next.add(id))
      return next
    })
  }
  const applyBulkMetadata = async () => {
    if (!householdId || selectedTransactionIds.size === 0) { setMetadataNotice(localize("編集する取引を選択してください。")); return }
    const tags = [...new Set(metadataTags.split(',').map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))]
    if (!metadataLabel && tags.length === 0) { setMetadataNotice(localize("ラベルまたはタグを入力してください。")); return }
    if (tags.length > 20 || tags.some((tag) => tag.length > 64)) { setMetadataNotice(localize("タグは一度に20個、1個64文字以内で入力してください。")); return }
    setMetadataBusy(true); setMetadataNotice('')
    try {
      const labels = metadataLabel ? [metadataLabel] : []
      const result = await platformClient.bulkUpdateTransactionMetadata({
        householdId, transactionIds: [...selectedTransactionIds],
        addLabels: metadataOperation === 'ADD' ? labels : [], removeLabels: metadataOperation === 'REMOVE' ? labels : [],
        addTags: metadataOperation === 'ADD' ? tags : [], removeTags: metadataOperation === 'REMOVE' ? tags : [],
      })
      setSelectedTransactionIds(new Set()); setMetadataTags(''); setMetadataLabel(''); onChanged()
      setMetadataNotice(localize(`${result.updatedCount}件のラベル・タグを${metadataOperation === 'ADD' ? localize("追加") : localize("削除")}しました。カテゴリーと仕訳は変更していません。`))
      showToast(localize(`${result.updatedCount}件を更新しました。`))
    } catch { setMetadataNotice(localize("ラベル・タグを更新できませんでした。選択内容を確認してください。")); showToast(localize("一括更新に失敗しました。"), 'error') }
    finally { setMetadataBusy(false) }
  }
  const assignCategory = async (transactionIds: readonly string[], categoryAccountId: string, onProgress: (done: number) => void) => {
    const categoryAccount = accounts.find((account) => account.id === categoryAccountId)
    if (!householdId || !categoryAccount) return { updated: 0, skipped: transactionIds.length }
    return changeTransactions(platformClient, householdId, transactionIds, { categoryAccount }, onProgress)
  }
  const rememberMerchant = async (merchant: string, categoryAccountId: string) => {
    if (!householdId) return async () => undefined
    const rule = await platformClient.createClassificationRule({ id: crypto.randomUUID(), householdId, name: merchant, priority: 100, isEnabled: true, merchantContains: merchant, descriptionContains: null, categoryAccountId, labels: [], tags: [] })
    return () => platformClient.deleteClassificationRule(householdId, rule.id)
  }
  const applyBulkLedgerChange = async (kind: 'CATEGORY' | 'CALCULATION' | 'ATTRIBUTION') => {
    if (!householdId || selectedTransactionIds.size === 0) { setMetadataNotice(localize("編集する取引を選択してください。")); return }
    const categoryAccount = accounts.find((account) => account.id === bulkCategoryAccountId)
    if (kind === 'CATEGORY' && !categoryAccount) { setMetadataNotice(localize("変更先のカテゴリーを選択してください。")); return }
    if (kind === 'CALCULATION' && !bulkCalculationTarget) { setMetadataNotice(localize("計算対象の状態を選択してください。")); return }
    if (kind === 'ATTRIBUTION' && !bulkAttribution) { setMetadataNotice(localize("変更先の帰属を選択してください。")); return }
    setMetadataBusy(true); setMetadataNotice('')
    const { updated, skipped } = await changeTransactions(platformClient, householdId, [...selectedTransactionIds], kind === 'CATEGORY'
      ? { categoryAccount }
      : kind === 'CALCULATION'
        ? { calculationTarget: bulkCalculationTarget === 'INCLUDED' }
        : { attributedMemberId: bulkAttribution === 'HOUSEHOLD' ? null : bulkAttribution })
    if (updated > 0) { onChanged(); setSelectedTransactionIds(new Set()) }
    const action = kind === 'CATEGORY' ? localize("カテゴリー") : kind === 'CALCULATION' ? localize("計算対象") : localize("家族内の帰属")
    setMetadataNotice(localize(`${updated}件の${action}を更新しました。${skipped ? `${skipped}件は取引種別または照合状態により変更できませんでした。` : ''}`))
    showToast(localize(`${updated}件の${action}を更新しました。`), skipped ? 'info' : 'success')
    setMetadataBusy(false)
  }
  const createManual = async () => {
    const amount = Number(manualAmount)
    if (!householdId || !/^\d+$/.test(manualAmount) || !Number.isSafeInteger(amount) || amount <= 0 || !manualDebit || !manualCredit || manualDebit === manualCredit) {
      setManualNotice(localize("金額と異なる借方・貸方口座を正しく入力してください。")); return
    }
    setManualBusy(true); setManualNotice('')
    try {
      await platformClient.createManualTransaction({
        id: crypto.randomUUID(), householdId, occurredOn: manualDate, postedOn: null, transactionType: manualType,
        payee: manualPayee.trim() || null, description: manualDescription.trim() || null,
        attributionKind: manualAttribution === 'HOUSEHOLD' ? 'HOUSEHOLD' : 'MEMBER', attributedMemberId: manualAttribution === 'HOUSEHOLD' ? null : manualAttribution,
        audienceVisibility: manualAudience === 'SHARED' ? 'SHARED' : 'PERSONAL', audienceMemberId: manualAudience === 'SHARED' ? null : manualAudience,
        entries: [
          { id: crypto.randomUUID(), accountId: manualDebit, side: 'DEBIT', amountJpy: amount },
          { id: crypto.randomUUID(), accountId: manualCredit, side: 'CREDIT', amountJpy: amount },
        ],
      })
      setManualPayee(''); setManualDescription(''); setManualAmount(''); setManualAttribution('HOUSEHOLD'); setManualAudience('SHARED'); setShowManual(false); setLedgerPage(1); onChanged(); setManualNotice(localize("手動取引を台帳に記録しました。")); showToast(localize("手動取引を台帳に記録しました。"))
    } catch { setManualNotice(localize("取引を記録できませんでした。日付と口座を確認してください。")) }
    finally { setManualBusy(false) }
  }
  const exportLedger = async (format: 'CSV' | 'XLSX' | 'PDF') => {
    if (!desktop || !householdId) { setExportNotice(localize("保存はデスクトップ版で利用できます。")); return }
    setExportBusy(true); setExportNotice('')
    const period = periodFromMonth(month)
    const request = { householdId, exportKind: 'TRANSACTIONS' as const, accountingBasis: basis, groupId: accountGroupId, attributionScope, fromDate: period.fromDate, toDate: period.toDate }
    try {
      const saved = format === 'CSV'
        ? await accountGroupExportPlatform.saveCsv(request)
        : format === 'XLSX'
          ? await accountGroupExportPlatform.saveTransactionLedgerXlsx(request)
          : await accountGroupExportPlatform.saveTransactionLedgerPdf(request)
      setExportNotice(saved ? localize(`${format}を保存しました。`) : localize("保存をキャンセルしました。"))
      if (saved) showToast(localize(`${format}を保存しました。`))
    } catch { setExportNotice(localize(`${format}を書き出せませんでした。`)); showToast(localize(`${format}を書き出せませんでした。`), 'error') }
    finally { setExportBusy(false) }
  }
  const manualAmountValue = Number(manualAmount)
  const manualBalanced = /^\d+$/.test(manualAmount) && Number.isSafeInteger(manualAmountValue) && manualAmountValue > 0 && Boolean(manualDebit) && Boolean(manualCredit) && manualDebit !== manualCredit

  return <>
    <PageHeader eyebrow={localize("取引台帳")} title={localize("すべての取引")} description={localize("確定した取引と元データを一か所で管理します。")} headingId={TRANSACTIONS_HEADING_ID}>
      {desktop && !tidying && <button className="secondary-btn" onClick={() => setTidying(true)}>{localize("お店ごとに整理")}</button>}
      {desktop && <button className="primary-btn page-manual-entry" onClick={() => setShowManual((value) => !value)}>{showManual ? localize("入力を閉じる") : localize("＋ 手入力取引")}</button>}
    </PageHeader>
    {showManual && <div className="manual-transaction-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !manualBusy) setShowManual(false) }}><section className="panel manual-transaction-dialog" role="dialog" aria-modal="true" aria-labelledby="manual-transaction-title"><div className="panel-head"><div><h2 id="manual-transaction-title">{localize("手入力取引（複式）")}</h2><p>{localize("借方と貸方を明示し、貸借差額が ¥0 の取引だけを確定台帳へ転記します。")}</p></div><button className="icon-btn" aria-label={localize("手動取引を閉じる")} disabled={manualBusy} onClick={() => setShowManual(false)}><X size={18} /></button></div><div className="manual-transaction-grid"><label>{localize("日付")}<input aria-label={localize("取引日")} type="date" value={manualDate} onChange={(event) => setManualDate(event.target.value)} /></label><label>{localize("取引種別")}<select aria-label={localize("手動取引種別")} value={manualType} onChange={(event) => setManualType(event.target.value as ManualTransactionTypeDto)}>{['EXPENSE', 'INCOME', 'TRANSFER', 'CARD_PURCHASE', 'CARD_PAYMENT', 'REFUND', 'FEE', 'INTEREST', 'ADJUSTMENT'].map((type) => <option key={type} value={type}>{transactionTypeLabel(type, text)}</option>)}</select></label><label>{localize("支払先")}<input aria-label={localize("手動取引の支払先")} value={manualPayee} onChange={(event) => setManualPayee(event.target.value)} placeholder={localize("店舗・支払先")} /></label><label>{localize("摘要")}<input aria-label={localize("手動取引のメモ")} value={manualDescription} onChange={(event) => setManualDescription(event.target.value)} placeholder={localize("任意")} /></label><label className="manual-amount-field">{localize("金額 (JPY)")}<input aria-label={localize("手動取引の金額")} inputMode="numeric" value={manualAmount} onChange={(event) => setManualAmount(event.target.value)} placeholder="1500" /></label><fieldset className="compact-assignment"><legend>{localize("家族内の帰属")}</legend><select aria-label={localize("手動取引の家族内の帰属")} value={manualAttribution} onChange={(event) => setManualAttribution(event.target.value)}><option value="HOUSEHOLD">{localize("世帯共通")}</option>{members.filter((member) => member.status === 'ACTIVE').map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select></fieldset><label className="manual-journal-side debit"><span>{localize("借方")}</span><select aria-label={localize("手動取引の借方口座")} value={manualDebit} onChange={(event) => setManualDebit(event.target.value)}><option value="">{localize("口座を選択")}</option>{accounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select><b>{manualAmountValue > 0 ? yen(manualAmountValue) : '—'}</b></label><label className="manual-journal-side credit"><span>{localize("貸方")}</span><select aria-label={localize("手動取引の貸方口座")} value={manualCredit} onChange={(event) => setManualCredit(event.target.value)}><option value="">{localize("口座を選択")}</option>{accounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select><b>{manualAmountValue > 0 ? yen(manualAmountValue) : '—'}</b></label><fieldset className="compact-assignment"><legend>{localize("表示区分")}</legend><select aria-label={localize("手動取引の表示区分")} value={manualAudience} onChange={(event) => setManualAudience(event.target.value)}><option value="SHARED">{localize("共有")}</option>{members.filter((member) => member.status === 'ACTIVE').map((member) => <option key={member.id} value={member.id}>{localize("個人・")}{member.displayName}</option>)}</select></fieldset></div><p className="local-label-help">{localize("家族内帰属は分析対象、表示区分は端末内の整理ラベルです。「個人」も閲覧制限ではありません。")}</p><div className={`manual-balance-check${manualBalanced ? ' balanced' : ''}`}><span>{localize("貸借差額")}</span><strong>{manualBalanced ? '¥0 ✓' : localize("入力を確認")}</strong></div>{manualNotice && <p role="status">{manualNotice}</p>}<div className="manual-dialog-actions"><button className="secondary-btn" disabled={manualBusy} onClick={() => setShowManual(false)}>{localize("キャンセル")}</button><button className="primary-btn" disabled={manualBusy || !manualBalanced} onClick={() => void createManual()}>{manualBusy ? localize("転記中…") : localize("転記")}</button></div></section></div>}
    {!showManual && manualNotice && <div className="import-notice" role="status">{manualNotice}</div>}
    {detailNotice && <div className="import-notice" role="status">{detailNotice}</div>}
    {desktop && tidying && householdId && <TidyPanel accounts={accounts} loadRows={loadTidyRows} assign={assignCategory} remember={rememberMerchant} onChanged={onChanged} onClose={() => setTidying(false)} />}
    {desktop && <TransferPairStrip householdId={householdId} rows={liveRows} revision={revision} onChanged={onChanged} />}
    <section className="panel table-panel">
      <div className="table-toolbar"><form className="search table-search" role="search" onSubmit={(event) => { event.preventDefault(); if (query.trim()) onSearch(query) }}><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={text('店舗、カテゴリー、口座を検索')} aria-label={text('台帳を検索')} /></form><div className="transaction-export-actions" aria-label={localize("取引を書き出す")}><button className="secondary-btn" disabled={exportBusy} onClick={() => void exportLedger('CSV')}>CSV</button><button className="secondary-btn" disabled={exportBusy} onClick={() => void exportLedger('XLSX')}>Excel</button><button className="secondary-btn" disabled={exportBusy} onClick={() => void exportLedger('PDF')}><Download size={15} /> PDF</button></div></div>
      <div className="transaction-filter-row"><div className="transaction-type-filters" aria-label={localize("取引種別フィルター")}>{([['ALL', localize("すべて")], ['INCOME', localize("収入")], ['EXPENSE', localize("支出")], ['TRANSFER_PAYMENT', localize("振替・カード支払")], ['REFUND', localize("返金")]] as const).map(([value, label]) => <button key={value} className={transactionTypeFilter === value ? 'active' : ''} aria-pressed={transactionTypeFilter === value} onClick={() => setTransactionTypeFilter(value)}>{localize(label)}</button>)}</div><button className="secondary-btn advanced-filter-trigger" aria-expanded={showAdvancedFilters} onClick={() => setShowAdvancedFilters((value) => !value)}><Layers size={15} />{localize("詳細フィルタ")}</button></div>
      {showAdvancedFilters && <div className="metadata-filters advanced-filter-panel" role="group" aria-label={localize("詳細フィルター")}><div className="basis-toggle" aria-label={text('計上基準')}><button className={basis === 'ACCRUAL' ? 'active' : ''} onClick={() => onBasisChange('ACCRUAL')}>{text('発生ベース')}</button><button className={basis === 'CASH' ? 'active' : ''} onClick={() => onBasisChange('CASH')}>{text('資金移動')}</button><button disabled title={localize("残高ベースは読み取りモデル対応後に有効になります")}>{localize("残高")}</button></div><label>{localize("計算対象")}<select aria-label={localize("計算対象で絞り込み")} value={calculationFilter} onChange={(event) => setCalculationFilter(event.target.value as typeof calculationFilter)}><option value="ALL">{localize("すべて")}</option><option value="INCLUDED">{localize("対象のみ")}</option><option value="EXCLUDED">{localize("対象外のみ")}</option></select></label>{desktop && <><label>{localize("ラベル")}<select aria-label={localize("ラベルで絞り込み")} value={labelFilter} onChange={(event) => setLabelFilter(event.target.value as TransactionLabelDto | '')}><option value="">{localize("すべて")}</option>{Object.entries(transactionLabelNames).map(([value, label]) => <option key={value} value={value}>{localize(label)}</option>)}</select></label><label>{localize("タグ")}<input aria-label={localize("タグで絞り込み")} value={tagFilter} onChange={(event) => setTagFilter(event.target.value.replace(/^#/, ''))} placeholder={localize("旅行")} /></label><label>{localize("口座グループ")}<select aria-label={localize("口座グループで絞り込み")} value={accountGroupId ?? ''} onChange={(event) => onAccountGroupChange(event.target.value || null)}><option value="">{localize("すべての口座")}</option>{accountGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label></>}<button className="text-btn" onClick={() => { setGlobalAmountRange({ min: null, max: null }); setCalculationFilter('ALL'); setLabelFilter(''); setTagFilter(''); onAccountGroupChange(null) }}>{localize("クリア")}</button></div>}
      {(calculationFilter !== 'ALL' || labelFilter || tagFilter || accountGroupId || amountFiltered) && <div className="active-filter-chips" aria-label={localize("適用中のフィルター")}>{amountFiltered && <button onClick={() => setGlobalAmountRange({ min: null, max: null })}>{globalAmountRange.min !== null && yen(globalAmountRange.min)} – {globalAmountRange.max !== null && yen(globalAmountRange.max)} <X size={12} /></button>}{calculationFilter !== 'ALL' && <button onClick={() => setCalculationFilter('ALL')}>{calculationFilter === 'INCLUDED' ? localize("計算対象") : localize("集計対象外")} <X size={12} /></button>}{labelFilter && <button onClick={() => setLabelFilter('')}>{localize("ラベル:")} {localize(transactionLabelNames[labelFilter])} <X size={12} /></button>}{tagFilter && <button onClick={() => setTagFilter('')}>#{tagFilter} <X size={12} /></button>}{accountGroupId && <button onClick={() => onAccountGroupChange(null)}>{localize("口座:")} {accountGroups.find((group) => group.id === accountGroupId)?.name ?? accountGroupId} <X size={12} /></button>}<button className="clear" onClick={() => { setGlobalAmountRange({ min: null, max: null }); setCalculationFilter('ALL'); setLabelFilter(''); setTagFilter(''); onAccountGroupChange(null) }}>{localize("すべてクリア")}</button></div>}
      {desktop && selectedTransactionIds.size > 0 && <section className="bulk-metadata-toolbar" aria-label={localize("選択した取引の一括編集")}><div className="bulk-selection"><button type="button" className="secondary-btn" onClick={toggleVisibleTransactions}>{visible.length > 0 && visible.every((row) => selectedTransactionIds.has(row.id)) ? localize("表示中の選択を解除") : localize("表示中を選択")}</button><strong>{selectedTransactionIds.size}{localize("件選択")}</strong><strong className="bulk-selection-total" aria-label={localize("選択中の合計")}>{yen(selectedNetJpy)}</strong><small>{localize("最大200件")}</small><button type="button" className="text-btn" onClick={() => setSelectedTransactionIds(new Set())}>{localize("すべて解除")}</button></div><div className="bulk-edit-group"><strong>{localize("カテゴリー")}</strong><select aria-label={localize("一括変更するカテゴリー")} value={bulkCategoryAccountId} onChange={(event) => setBulkCategoryAccountId(event.target.value)}><option value="">{localize("変更先を選択")}</option><optgroup label={localize("支出")}>{accounts.filter((account) => account.accountKind === 'EXPENSE').map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</optgroup><optgroup label={localize("収入")}>{accounts.filter((account) => account.accountKind === 'INCOME').map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</optgroup></select><button type="button" className="secondary-btn" disabled={metadataBusy || !bulkCategoryAccountId} onClick={() => void applyBulkLedgerChange('CATEGORY')}>{localize("一括変更")}</button></div><div className="bulk-edit-group"><strong>{localize("集計")}</strong><select aria-label={localize("一括変更する計算対象")} value={bulkCalculationTarget} onChange={(event) => setBulkCalculationTarget(event.target.value as 'INCLUDED' | 'EXCLUDED' | '')}><option value="">{localize("状態を選択")}</option><option value="INCLUDED">{localize("計算対象")}</option><option value="EXCLUDED">{localize("集計対象外")}</option></select><button type="button" className="secondary-btn" disabled={metadataBusy || !bulkCalculationTarget} onClick={() => void applyBulkLedgerChange('CALCULATION')}>{localize("一括変更")}</button></div><div className="bulk-edit-group"><strong>{localize("帰属")}</strong><select aria-label={localize("一括変更する家族内の帰属")} value={bulkAttribution} onChange={(event) => setBulkAttribution(event.target.value)}><option value="">{localize("変更先を選択")}</option><option value="HOUSEHOLD">{localize("世帯共通")}</option>{members.filter((member) => member.status === 'ACTIVE').map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select><button type="button" className="secondary-btn" disabled={metadataBusy || !bulkAttribution} onClick={() => void applyBulkLedgerChange('ATTRIBUTION')}>{localize("帰属を変更")}</button></div><div className="bulk-edit-group bulk-label-group"><strong>{localize("ラベル・タグ")}</strong><select aria-label={localize("ラベルとタグの操作")} value={metadataOperation} onChange={(event) => setMetadataOperation(event.target.value as 'ADD' | 'REMOVE')}><option value="ADD">{localize("追加")}</option><option value="REMOVE">{localize("削除")}</option></select><select aria-label={localize("一括編集するラベル")} value={metadataLabel} onChange={(event) => setMetadataLabel(event.target.value as TransactionLabelDto | '')}><option value="">{localize("ラベル変更なし")}</option>{Object.entries(transactionLabelNames).map(([value, label]) => <option key={value} value={value}>{localize(label)}</option>)}</select><input aria-label={localize("一括編集するタグ")} value={metadataTags} onChange={(event) => setMetadataTags(event.target.value)} placeholder={localize("タグ（カンマ区切り）")} /><button type="button" className="primary-btn" disabled={metadataBusy} onClick={() => void applyBulkMetadata()}>{metadataBusy ? localize("更新中…") : localize(`${metadataOperation === 'ADD' ? localize("追加") : localize("削除")}を適用`)}</button></div><p>{localize("帰属の変更は原本の表示区分を変更しません。カテゴリー変更できないカード支払・振替は安全にスキップします。")}</p></section>}
      {metadataNotice && <div className="bulk-metadata-notice" role="status">{metadataNotice}</div>}
      {exportNotice && <div className="bulk-metadata-notice" role="status">{exportNotice}</div>}
      <div className="table-summary"><span>{month}・{basis === 'ACCRUAL' ? localize("発生ベース") : localize("資金移動ベース")}{localize("・家計集計は計算対象のみ")}</span><strong>{localize("収入")} {yen(basisIncome)}</strong><strong>{basis === 'ACCRUAL' ? localize("支出") : localize("現金流出")} {yen(basisExpense)}</strong><em>{desktop ? localize(`${totalItems}件中 ${visible.length}件`) : localize(`${visible.length}件を表示`)}</em></div>
      {loadError ? <p className="empty-state">{text('台帳を読み込めませんでした。')}</p> : visible.length > 0 ? <TransactionRows compact={false} rows={visible} onSelect={desktop ? (id, trigger) => void openDetail(id, trigger) : undefined} selectedIds={selectedTransactionIds} onToggleSelection={toggleTransactionSelection} /> : <p className="empty-state">{localize("該当する取引がありません")}</p>}
      {desktop && totalPages > 1 && <div className="pagination"><button className="secondary-btn" disabled={ledgerPage <= 1} onClick={() => setLedgerPage((value) => value - 1)}>{text('前へ')}</button><span>{ledgerPage} / {totalPages}</span><button className="secondary-btn" disabled={ledgerPage >= totalPages} onClick={() => setLedgerPage((value) => value + 1)}>{text('次へ')}</button></div>}
    </section>
    {selectedDetail && <TransactionDetailPanel key={selectedDetail.updatedAt} detail={selectedDetail} accounts={accounts} members={members} returnFocus={detailReturnFocus.current} onClose={() => setSelectedDetail(null)} onSave={saveDetail} onChanged={onChanged} />}
  </>
}
