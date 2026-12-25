import { useCallback, useEffect, useRef, useState } from 'react'
import type { ImportPreview } from '../../features/import/importService'
import { platformClient } from '../../platform'
import type { ImportPreviewDto, PendingReviewRunDto, PostingDecisionDto } from '../../platform'
import { localize } from '../../i18n'
import { showToast } from '../../toast'
import { bindingForReviewSource, isReviewConnectorResolutionValid, isStagedReviewBindingValid } from '../../features/connectors/connectorBindingModel'
import type { ReviewInboxRows } from '../../features/connectors/connectorBindingModel'
import type { ImportReviewHandle } from '../../features/import/ImportBatchToolbar'
import { builtInAdapterVersion } from '../../features/import/importAccountRequirements'
import type { DurableFolderInboxView } from './importTypes'
import type { GoogleDriveInbox } from './useGoogleDriveInbox'
import type { GmailInbox } from './useGmailInbox'
import type { ImportMappings } from './useImportMappings'

/** Imports waiting for approval: restored after a restart, then posted to the ledger or taken back. */
export function useStagedReviews({ householdId, previews, folderInbox, drive, gmail, mappings, reviewInboxRows, setActiveRun, setNotice, onChanged }: { readonly householdId: string | null; readonly previews: readonly ImportPreview[]; readonly folderInbox: DurableFolderInboxView; readonly drive: GoogleDriveInbox; readonly gmail: GmailInbox; readonly mappings: ImportMappings; readonly reviewInboxRows: ReviewInboxRows; readonly setActiveRun: (id: string | null) => void; readonly setNotice: (notice: string) => void; readonly onChanged: () => void }) {
  const { driveInboxItems, repreviewGoogleDriveInboxItem } = drive
  const { gmailInboxItems, repreviewGmailInboxItem } = gmail
  const { connectorBindings, reviewAccounts, reviewOptionsLoaded, reloadReviewOptions, customParserPreviews } = mappings
  const [staged, setStaged] = useState<Record<string, ImportPreviewDto>>({})
  const [receiptStagedIds, setReceiptStagedIds] = useState<ReadonlySet<string>>(() => new Set())
  const [bindingInvalidRunIds, setBindingInvalidRunIds] = useState<ReadonlySet<string>>(() => new Set())
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const [recoveryError, setRecoveryError] = useState('')
  const [recoveryRevision, setRecoveryRevision] = useState(0)
  const [recoveredReceiptRunIds, setRecoveredReceiptRunIds] = useState<ReadonlySet<string>>(() => new Set())
  const [sourceResumeRequiredRunIds, setSourceResumeRequiredRunIds] = useState<ReadonlySet<string>>(() => new Set())
  const [pendingReviewRuns, setPendingReviewRuns] = useState<readonly PendingReviewRunDto[]>([])
  const hydratedStagedRunsRef = useRef(new Set<string>())
  const inFlightRunsRef = useRef(new Set<string>())
  const recoveredReviewCount = Object.keys(staged).filter((key) => key.startsWith('recovered:')).length

  useEffect(() => {
    hydratedStagedRunsRef.current.clear()
    setStaged({})
    setReceiptStagedIds(new Set())
    setRecoveredReceiptRunIds(new Set())
    setSourceResumeRequiredRunIds(new Set())
    setPendingReviewRuns([])
    setBindingInvalidRunIds(new Set())
  }, [householdId])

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
        await repreviewGoogleDriveInboxItem(driveInboxItemId)
      }
      const gmailInboxItemId = previewId.startsWith('gmail:')
        ? previewId.slice('gmail:'.length)
        : previews.find((preview) => preview.id === previewId)?.gmailInboxItemId
          ?? gmailInboxItems.find((item) => item.householdId === householdId && item.importRunId === runId)?.id
      if (gmailInboxItemId && householdId) {
        await platformClient.reopenGmailInboxItem(householdId, gmailInboxItemId, runId)
        await repreviewGmailInboxItem(gmailInboxItemId)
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

  return {
    staged, setStaged, receiptStagedIds, setReceiptStagedIds, bindingInvalidRunIds, recoveryBusy, recoveryError, setRecoveryRevision,
    recoveredReceiptRunIds, sourceResumeRequiredRunIds, pendingReviewRuns, recoveredReviewCount, stagedReviewBindingValid,
    reviewHandles, registerReviewHandle, batchPosting, commitReadyRuns, commitRun, rollbackRun, refreshAfterReceiptLink, setDuplicateResolution,
  }
}
