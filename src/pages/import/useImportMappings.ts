import { useCallback, useEffect, useRef, useState } from 'react'
import type { ImportPreview } from '../../features/import/importService'
import type { CustomDelimitedPreview } from '../../ingestion'
import { delimitedParserProfilePlatform } from '../../features/parser-profiles/delimitedParserProfilePlatform'
import type { DelimitedParserProfileDto } from '../../features/parser-profiles/delimitedParserProfilePlatform'
import { parseCustomDelimitedBytes } from '../../ingestion'
import { platformClient } from '../../platform'
import type { AccountDto } from '../../platform'
import { localize } from '../../i18n'
import { filterReviewAccountOptions, filterReviewParserOptions } from '../../features/connectors/connectorBindingModel'
import type { ReviewInboxRows } from '../../features/connectors/connectorBindingModel'
import type { ConnectorBindingDto } from '../../platform/types'
import { loadRememberedImportAccounts } from '../../features/import/rememberedImportAccounts'
import { STANDARD_IMPORT_ACCOUNT_REQUIREMENTS, dedicatedBrokerageImport } from '../../features/import/importAccountRequirements'
import type { SetState } from './importTypes'

export type ImportMappings = ReturnType<typeof useImportMappings>

/** Which account and which parser profile each file goes to. A choice only counts while the connector still allows it. */
export function useImportMappings({ householdId, accounts, previews, setPreviews, reviewInboxRows, setNotice }: { readonly householdId: string | null; readonly accounts: readonly AccountDto[]; readonly previews: readonly ImportPreview[]; readonly setPreviews: SetState<ImportPreview[]>; readonly reviewInboxRows: ReviewInboxRows; readonly setNotice: (notice: string) => void }) {
  const [parserProfiles, setParserProfiles] = useState<readonly DelimitedParserProfileDto[]>([])
  const [selectedParserProfiles, setSelectedParserProfiles] = useState<Record<string, string>>({})
  const [selectedParserProfileVersions, setSelectedParserProfileVersions] = useState<Record<string, number>>({})
  const [connectorBindings, setConnectorBindings] = useState<readonly ConnectorBindingDto[]>([])
  const [reviewAccounts, setReviewAccounts] = useState<readonly AccountDto[]>(() => platformClient.runtime === 'web' ? accounts : [])
  const [reviewOptionsLoaded, setReviewOptionsLoaded] = useState(platformClient.runtime === 'web')
  const [customParserPreviews, setCustomParserPreviews] = useState<Record<string, CustomDelimitedPreview>>({})
  const [customParserAccounts, setCustomParserAccounts] = useState<Record<string, string>>({})
  const [moneyForwardAccounts, setMoneyForwardAccounts] = useState<Record<string, Record<string, string>>>({})
  const [yuchoAccounts, setYuchoAccounts] = useState<Record<string, string>>({})
  const [standardImportAccounts, setStandardImportAccounts] = useState<Record<string, string>>({})
  const [investmentImportAccounts, setInvestmentImportAccounts] = useState<Record<string, string>>({})
  const [originalParserPreviews, setOriginalParserPreviews] = useState<Record<string, ImportPreview>>({})
  const reviewOptionsRequestRef = useRef(0)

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
    setMoneyForwardAccounts({})
    setYuchoAccounts({})
    setStandardImportAccounts({})
    setInvestmentImportAccounts({})
    setSelectedParserProfiles({})
    setSelectedParserProfileVersions({})
  }, [householdId])

  useEffect(() => { if (platformClient.runtime === 'tauri') void reloadReviewOptions() }, [reloadReviewOptions])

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

  /** A profile made from a file that could not be read is chosen for that file straight away. */
  const adoptRescuedProfile = (item: ImportPreview, profile: DelimitedParserProfileDto, accountId: string) => {
    setParserProfiles((current) => [...current.filter((candidate) => candidate.id !== profile.id), profile])
    setSelectedParserProfiles((current) => ({ ...current, [item.id]: profile.id }))
    setSelectedParserProfileVersions((current) => ({ ...current, [item.id]: profile.version }))
    applyCustomParserProfile(item, profile, accountId)
  }

  return {
    connectorBindings, reviewAccounts, reviewOptionsLoaded, reloadReviewOptions, parserProfiles, customParserPreviews,
    customParserAccounts, setCustomParserAccounts, moneyForwardAccounts, setMoneyForwardAccounts, yuchoAccounts, setYuchoAccounts,
    standardImportAccounts, setStandardImportAccounts, setInvestmentImportAccounts,
    reviewAccountOptionsFor, reviewParserOptionsFor, effectiveReviewAccountId, brokerageAccountOptionsFor, effectiveBrokerageAccountFor,
    effectiveReviewParser, reviewSelectionNeedsRemapping, chooseStandardAccount, applyCustomParserProfile, selectCustomParserProfile, adoptRescuedProfile,
  }
}
