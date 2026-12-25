import { useEffect, useRef, useState } from 'react'
import { ArrowRight, FileCheck2, Import } from 'lucide-react'
import { previewImportFiles, sha256Text, takeFileInputSelection } from '../features/import/importService'
import type { ImportPreview } from '../features/import/importService'
import { mapParsedImportToStartImport } from '../features/import/importMapper'
import { PdfPasswordPrompt } from '../features/source-viewer/PdfPasswordPrompt'
import { CustomParserRescueDialog } from '../features/parser-profiles/CustomParserRescueDialog'
import { PendingImportHandoffPanel } from '../features/import/PendingImportHandoffPanel'
import { platformClient } from '../platform'
import type { AccountDto, HouseholdMemberDto, ImportRunCountsDto } from '../platform'
import { localize } from '../i18n'
import { bindingForReviewSource, isReviewConnectorResolutionValid, isStagedReviewBindingValid } from '../features/connectors/connectorBindingModel'
import { FOLD_REVIEWS_ABOVE, ImportBatchToolbar } from '../features/import/ImportBatchToolbar'
import { SimpleImport } from '../features/simple/pages/SimpleImport'
import { rememberImportAccount } from '../features/import/rememberedImportAccounts'
import { STANDARD_IMPORT_ACCOUNT_REQUIREMENTS, builtInAdapterVersion, hasCompatibleStandardImportAccount, hasCompleteMoneyForwardMapping, isBrokerageTransactionAdapter } from '../features/import/importAccountRequirements'
import { PageHeader } from './PageHeader'
import { hasRakutenStatementMismatch, statementLabel } from './import/importTypes'
import type { DurableFolderInboxView } from './import/importTypes'
import { DuplicateReviewGate } from './import/DuplicateReviewGate'
import { ImportReviewSection } from './import/ImportReviewSection'
import { ImportInboxDemo } from './import/ImportInboxDemo'
import { ImportAdvanced } from './import/ImportAdvanced'
import { useGoogleDriveInbox } from './import/useGoogleDriveInbox'
import { useGmailInbox } from './import/useGmailInbox'
import { useWatchedFolders } from './import/useWatchedFolders'
import { useImportMappings } from './import/useImportMappings'
import { startTrackedImport } from './import/startTrackedImport'
import type { StartTrackedImport } from './import/startTrackedImport'
import { useInvestmentImports } from './import/useInvestmentImports'
import { useDocumentReading } from './import/useDocumentReading'
import { useStagedReviews } from './import/useStagedReviews'
import { ConnectorInboxes } from './import/ConnectorInboxes'
import { ImportAccountMappings } from './import/ImportAccountMappings'
import { ImportFileList } from './import/ImportFileList'

export function ImportPage({ previews, setPreviews, householdId, accounts, members, summary, onChanged, folderInbox, initialView = 'LOCAL', simple = false }: { simple?: boolean; previews: ImportPreview[]; setPreviews: React.Dispatch<React.SetStateAction<ImportPreview[]>>; householdId: string | null; accounts: readonly AccountDto[]; members: readonly HouseholdMemberDto[]; summary: ImportRunCountsDto | null; onChanged: () => void; folderInbox: DurableFolderInboxView; initialView?: 'LOCAL' | 'CONNECTORS' }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [importView, setImportView] = useState<'LOCAL' | 'CONNECTORS'>(initialView)
  const [busy, setBusy] = useState(false)
  const [activeRun, setActiveRun] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [rescuePreviewId, setRescuePreviewId] = useState<string | null>(null)
  const rescueTriggerRef = useRef<HTMLButtonElement | null>(null)

  const drive = useGoogleDriveInbox({ householdId, setPreviews, setNotice })
  const gmail = useGmailInbox({ householdId, setPreviews, setNotice })
  const folders = useWatchedFolders({ householdId, folderInbox, setNotice })
  const { driveInboxItems, driveInboxBusy, refreshGoogleDriveInbox } = drive
  const { gmailInboxItems, gmailInboxBusy, refreshGmailInbox } = gmail
  const { watchedFolders, folderBusy, addWatchedFolder, connectIcloudFolder } = folders
  const reviewInboxRows = { drive: driveInboxItems, gmail: gmailInboxItems, watched: folderInbox.items }
  const mappings = useImportMappings({ householdId, accounts, previews, setPreviews, reviewInboxRows, setNotice })
  const {
    connectorBindings, reviewAccounts, reviewOptionsLoaded, customParserPreviews, customParserAccounts, moneyForwardAccounts, yuchoAccounts,
    standardImportAccounts, setStandardImportAccounts, reviewAccountOptionsFor, effectiveReviewAccountId, effectiveBrokerageAccountFor,
    reviewSelectionNeedsRemapping, adoptRescuedProfile,
  } = mappings
  const {
    staged, setStaged, receiptStagedIds, setReceiptStagedIds, bindingInvalidRunIds, recoveryBusy, recoveryError, setRecoveryRevision,
    recoveredReceiptRunIds, sourceResumeRequiredRunIds, pendingReviewRuns, recoveredReviewCount, stagedReviewBindingValid,
    reviewHandles, registerReviewHandle, batchPosting, commitReadyRuns, commitRun, rollbackRun, refreshAfterReceiptLink, setDuplicateResolution,
  } = useStagedReviews({ householdId, previews, folderInbox, drive, gmail, mappings, reviewInboxRows, setActiveRun, setNotice, onChanged })
  const startImport: StartTrackedImport = (...request) => startTrackedImport({ householdId, folderInbox, refreshGoogleDriveInbox, refreshGmailInbox }, ...request)
  const investments = useInvestmentImports({ householdId, accounts, effectiveBrokerageAccountFor, startTrackedImport: startImport, setActiveRun, setNotice, onChanged })
  const { portfolioImported, aggregateAssetImported } = investments
  const reading = useDocumentReading({ householdId, setPreviews, startTrackedImport: startImport, setStaged, setReceiptStagedIds, setActiveRun, setNotice, onChanged })
  const { protectedPdf, setProtectedPdf, pdfOcrRequiredIds, extractDocument } = reading

  useEffect(() => {
    setRescuePreviewId(null)
  }, [householdId])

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
      const summary = await startImport(item, mapping.request, item.fileBytes)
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
    <ConnectorInboxes previews={previews} drive={drive} gmail={gmail} folders={folders} folderInbox={folderInbox} />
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
      <ImportAccountMappings householdId={householdId} previews={previews} mappings={mappings} />
      {platformClient.runtime === 'tauri' && previews.filter(canStageAll).length > 1 && <div className="import-stage-all"><button className="primary-btn" disabled={activeRun !== null} onClick={() => void stageAllImports()}>{activeRun !== null ? localize("暗号化中…") : localize(`${previews.filter(canStageAll).length}件をまとめて取込開始`)}</button><small>{localize("口座を選択済みのファイルだけを順に取り込みます。台帳への反映はレビュー後です。")}</small></div>}
      <ImportFileList householdId={householdId} accounts={accounts} previews={previews} staged={staged} activeRun={activeRun} mappings={mappings} reading={reading} investments={investments}
        onStage={(item) => void stageImport(item)} onRescue={(item, trigger) => { rescueTriggerRef.current = trigger; setRescuePreviewId(item.id) }} />
      {protectedPdf && (() => { const item = previews.find((preview) => preview.id === protectedPdf.itemId); return item ? <PdfPasswordPrompt filename={item.filename} status={protectedPdf.status} onSubmit={(ephemeralPassword) => extractDocument(item, ephemeralPassword, protectedPdf.operation)} onCancel={() => setProtectedPdf(null)} /> : null })()}
      {rescuePreviewId && householdId && (() => { const item = previews.find((preview) => preview.id === rescuePreviewId); return item?.fileBytes ? <CustomParserRescueDialog householdId={householdId} filename={item.filename} bytes={item.fileBytes} accounts={reviewAccountOptionsFor(item)} returnFocus={rescueTriggerRef.current} onCancel={() => setRescuePreviewId(null)} onSaved={(profile, accountId) => { adoptRescuedProfile(item, profile, accountId); setRescuePreviewId(null) }} /> : null })()}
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
