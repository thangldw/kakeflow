import { useCallback, useEffect, useRef, useState } from 'react'
import { Banknote, ChevronDown, CreditCard, Landmark, WalletCards } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { LedgerAuditPanel } from '../features/ledger-audit/LedgerAuditPanel'
import { IncomeStatementPanel } from '../features/income-statement/IncomeStatementPanel'
import { EmergencySheetPanel } from '../features/emergency-sheet/EmergencySheetPanel'
import { BackupIntegrityPanel } from '../features/backup-integrity/BackupIntegrityPanel'
import { BackupVerifyPanel } from '../features/backup-verify/BackupVerifyPanel'
import { LocalSyncFoundationPanel } from '../features/sync/LocalSyncFoundationPanel'
import { DesktopRelayPanel } from '../features/sync/DesktopRelayPanel'
import { FamilyDeliveryPanel } from '../features/sync/FamilyDeliveryPanel'
import { MobileCaptureConnectorPanel } from '../features/capture/MobileCaptureConnectorPanel'
import { delimitedParserProfilePlatform } from '../features/parser-profiles/delimitedParserProfilePlatform'
import type { DelimitedParserProfileDto } from '../features/parser-profiles/delimitedParserProfilePlatform'
import { platformClient } from '../platform'
import type { AccountDto, AccountVisibilityDto, DashboardPreferencesDto, HouseholdMemberDto, WatchedFolderDto } from '../platform'
import { CategoryIcon, IconTile } from '../features/simple/categoryLook'
import type { UiMode } from '../features/simple/uiMode'
import { localize, localizeName, useI18n } from '../i18n'
import { accountKindLabel, accountSubtypeLabel } from '../displayLabels'
import { ConnectorControlCenter } from '../features/connectors/LocalizedConnectorControlCenter'
import { loadAllConnectorSummaries } from '../features/connectors/connectorControlModel'
import type { ConfigurationDestinationDto, ConnectorBindingDto, ConnectorRefreshBatchProgressDto, ConnectorSummaryDto } from '../platform/types'
import { SimpleAccounts } from '../features/simple/pages/SimpleAccounts'
import type { TileTone } from '../features/simple/categoryLook'
import { AppearanceCard, ArtTile, SettingsHello } from '../features/settings/SettingsHome'
import type { SettingsArt } from '../features/settings/settingsArt'
import type { DashboardPreferenceChange } from './dashboardLayout'
import { PageHeader } from './PageHeader'
import { accountGroupExportPlatform } from './platforms'
import { currentTokyoDate } from './period'

const ACCOUNT_ICONS: Partial<Record<AccountDto['accountSubtype'], { readonly icon: LucideIcon; readonly tone: TileTone }>> = {
  BANK: { icon: Landmark, tone: 'sky' }, CREDIT_CARD: { icon: CreditCard, tone: 'violet' }, WALLET: { icon: WalletCards, tone: 'teal' }, CASH: { icon: Banknote, tone: 'green' },
}

function AccountEditor({ householdId, account, members, onChanged, setNotice }: { householdId: string; account: AccountDto; members: readonly HouseholdMemberDto[]; onChanged: () => Promise<void>; setNotice: (notice: string) => void }) {
  const { text } = useI18n()
  const [name, setName] = useState(account.name)
  const shownName = localizeName(account.name)
  const [owner, setOwner] = useState(account.ownerMemberId ?? 'HOUSEHOLD')
  const [visibility, setVisibility] = useState<AccountVisibilityDto>(account.visibility)
  const [busy, setBusy] = useState(false)
  const nameChanged = Boolean(name.trim()) && name.trim() !== account.name
  const ownershipChanged = owner !== (account.ownerMemberId ?? 'HOUSEHOLD') || visibility !== account.visibility
  // An owner is only a question once there is somebody to choose.
  const ownable = Boolean(account.ownerMemberId) || members.some((member) => member.status === 'ACTIVE')
  const save = async () => {
    setBusy(true)
    let failure = localize("口座名を更新できませんでした。")
    try {
      if (nameChanged) await platformClient.renameAccount({ householdId, accountId: account.id, name: name.trim() })
      failure = localize("口座の所有者と共有区分を更新できませんでした。")
      if (ownershipChanged) await platformClient.updateAccountOwnership({ householdId, accountId: account.id, ownershipKind: owner === 'HOUSEHOLD' ? 'HOUSEHOLD' : 'MEMBER', ownerMemberId: owner === 'HOUSEHOLD' ? null : owner, visibility })
      await onChanged()
      setNotice(localize("保存しました。"))
    } catch { setNotice(failure) } finally { setBusy(false) }
  }
  const archive = async () => { setBusy(true); try { await platformClient.archiveAccount({ householdId, accountId: account.id }); await onChanged(); setNotice(localize("未使用の口座をアーカイブしました。")) } catch { setNotice(localize("この口座は台帳・取込・予算で使用中、または必須口座のためアーカイブできません。")) } finally { setBusy(false) } }
  const icon = ACCOUNT_ICONS[account.accountSubtype]
  return <details className="account-row" name="account-row"><summary>{icon ? <IconTile icon={icon.icon} tone={icon.tone} /> : <CategoryIcon name={account.name} />}<span><strong>{shownName}</strong>{account.ownerMemberName && <small>{account.ownerMemberName}{account.visibility === 'PERSONAL' ? ` · ${localize("個人")}` : ''}</small>}</span><ChevronDown size={15} /></summary>
    <div className="account-editor"><span>{accountKindLabel(account.accountKind, text)} / {accountSubtypeLabel(account.accountSubtype, text)}</span><input aria-label={localize(`${account.name}の口座名`)} value={name === account.name ? shownName : name} onChange={(event) => setName(event.target.value)} />{ownable && <><label>{localize("所有者")}<select aria-label={localize(`${account.name}の所有者`)} value={owner} onChange={(event) => { const next = event.target.value; setOwner(next); if (next === 'HOUSEHOLD') setVisibility('SHARED') }}><option value="HOUSEHOLD">{localize("世帯共有")}</option>{members.filter((member) => member.status === 'ACTIVE' || member.id === account.ownerMemberId).map((member) => <option key={member.id} value={member.id}>{member.displayName}{member.status === 'ARCHIVED' ? localize("（アーカイブ済み）") : ''}</option>)}</select></label><label>{localize("共有区分")}<select aria-label={localize(`${account.name}の共有区分`)} disabled={owner === 'HOUSEHOLD'} value={visibility} onChange={(event) => setVisibility(event.target.value as AccountVisibilityDto)}><option value="SHARED">{localize("共有")}</option>{owner !== 'HOUSEHOLD' && <option value="PERSONAL">{localize("個人")}</option>}</select></label></>}<div className="account-editor-actions"><button className="primary-btn" disabled={busy || !(nameChanged || ownershipChanged)} onClick={() => void save()}>{localize("保存")}</button><button className="text-btn" disabled={busy} onClick={() => void archive()}>{localize("アーカイブ")}</button></div></div>
  </details>
}

export function SettingsPage({ features, householdName, householdId, accounts, members, preferences, onPreferencesChanged, onAccountsChanged, uiMode, onUiModeChange, simple = false, openAccounts = false, integrationControl, updates, connectors, groupsExport, parsers }: { features?: React.ReactNode; householdName: string | null; simple?: boolean; openAccounts?: boolean; integrationControl: React.ReactNode; updates: React.ReactNode; connectors: React.ReactNode; groupsExport: React.ReactNode; parsers: React.ReactNode; householdId: string | null; accounts: readonly AccountDto[]; members: readonly HouseholdMemberDto[]; preferences: DashboardPreferencesDto; onPreferencesChanged: (change: DashboardPreferenceChange) => void; onAccountsChanged: () => Promise<void>; uiMode?: UiMode; onUiModeChange?: (mode: UiMode) => void }) {
  const { text } = useI18n()
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [restorePassphrase, setRestorePassphrase] = useState('')
  const [restoreConfirmation, setRestoreConfirmation] = useState('')
  const [restoreNotice, setRestoreNotice] = useState('')
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [accountNotice, setAccountNotice] = useState('')
  const [accountName, setAccountName] = useState('')
  const [accountKind, setAccountKind] = useState<AccountDto['accountKind']>('ASSET')
  const [accountSubtype, setAccountSubtype] = useState<AccountDto['accountSubtype']>('BANK')
  const [accountOwner, setAccountOwner] = useState('HOUSEHOLD')
  const [accountVisibility, setAccountVisibility] = useState<AccountVisibilityDto>('SHARED')
  const [accountBusy, setAccountBusy] = useState(false)
  const subtypes: Record<AccountDto['accountKind'], readonly AccountDto['accountSubtype'][]> = { ASSET: ['BANK', 'CASH', 'WALLET', 'SECURITIES', 'RECEIVABLE', 'OTHER'], LIABILITY: ['CREDIT_CARD', 'OTHER'], EQUITY: ['OTHER'], INCOME: ['OTHER'], EXPENSE: ['OTHER'] }

  const createAccount = async () => {
    if (!householdId || !accountName.trim()) { setAccountNotice(localize("口座名を入力してください。")); return }
    setAccountBusy(true); setAccountNotice('')
    try { await platformClient.createAccount({ id: globalThis.crypto.randomUUID(), householdId, name: accountName.trim(), accountKind, accountSubtype, currency: 'JPY', ownershipKind: accountOwner === 'HOUSEHOLD' ? 'HOUSEHOLD' : 'MEMBER', ownerMemberId: accountOwner === 'HOUSEHOLD' ? null : accountOwner, visibility: accountVisibility }); await onAccountsChanged(); setAccountName(''); setAccountNotice(localize("口座を追加しました。")) }
    catch { setAccountNotice(localize("口座を追加できませんでした。名前と種類を確認してください。")) }
    finally { setAccountBusy(false) }
  }

  const createBackup = async () => {
    if (passphrase.length < 12) { setNotice(localize("12文字以上のパスフレーズを入力してください。")); return }
    if (passphrase !== confirmation) { setNotice(localize("パスフレーズが一致しません。")); return }
    setBusy(true); setNotice('')
    try {
      const result = await platformClient.createBackup(passphrase)
      if (!result) return
      setPassphrase(''); setConfirmation('')
      setNotice(localize(`Portable v${result.formatVersion} ・ ${result.entryCount}件・${(result.plaintextBytes / 1024 / 1024).toFixed(1)} MB の暗号化バックアップを作成しました。`))
    } catch {
      setNotice(localize("バックアップを作成できませんでした。保存先とパスフレーズを確認してください。"))
    } finally { setBusy(false) }
  }

  const restoreBackup = async () => {
    if (restorePassphrase.length < 12) { setRestoreNotice(localize("バックアップ作成時の12文字以上のパスフレーズを入力してください。")); return }
    if (restorePassphrase !== restoreConfirmation) { setRestoreNotice(localize("復元用パスフレーズが一致しません。")); return }
    setRestoreBusy(true); setRestoreNotice('')
    try {
      const result = await platformClient.stageBackupRestore(restorePassphrase)
      if (!result) { setRestoreBusy(false); return }
      setRestorePassphrase(''); setRestoreConfirmation('')
      setRestoreNotice(localize(`Portable v${result.formatVersion} の復元準備が完了しました。安全に再起動します…`))
    } catch {
      setRestoreNotice(localize("バックアップを復元できませんでした。ファイルとパスフレーズを確認してください。現在のデータは変更されていません。"))
      setRestoreBusy(false)
      return
    }
    try {
      await platformClient.restartForRestore()
    } catch {
      setRestoreNotice(localize("復元準備は完了しています。復元を適用するため、KakeFlowを終了してもう一度起動してください。"))
      setRestoreBusy(false)
    }
  }

  const header = <PageHeader eyebrow={localize("ローカルデータ")} title={localize("設定")} description={localize("口座、表示環境、バックアップを管理します。")} />
  const hello = <SettingsHello name={householdName} />
  const appearance = <AppearanceCard preferences={preferences} onPreferencesChanged={onPreferencesChanged} mode={householdId ? uiMode : undefined} onModeChange={onUiModeChange} withDensity={!simple} />
  const backupPanels = <><section className="panel settings-panel"><div><h2>{localize("暗号化バックアップ")}</h2><p>{localize("SQLCipher台帳と暗号化済み原本を、認証付きアーカイブに保存します。パスフレーズを失うと復元できません。")}</p></div><div className="backup-form"><label htmlFor="backup-passphrase">{localize("パスフレーズ")}</label><input id="backup-passphrase" type="password" autoComplete="new-password" value={passphrase} onChange={(event) => setPassphrase(event.target.value)} placeholder={localize("12文字以上")} /><label htmlFor="backup-confirmation">{localize("パスフレーズを確認")}</label><input id="backup-confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /><button className="primary-btn" disabled={busy || platformClient.runtime !== 'tauri'} onClick={() => void createBackup()}>{busy ? localize("データを固定中…") : localize("バックアップを作成")}</button>{platformClient.runtime === 'web' && <small>{localize("デスクトップ版で利用できます。")}</small>}{notice && <p role="status">{notice}</p>}</div></section><SettingsDisclosure title={localize("バックアップから復元")} description={localize("保存したファイルの内容に戻す")}><section className="panel settings-panel restore-panel"><div><h2>{localize("バックアップから復元")}</h2><p><strong>{localize("注意:")}</strong> {localize("現在の台帳と原本は、選択したバックアップの内容に置き換わります。復元前に現在のバックアップを作成してください。置き換えの最終確認はOSのダイアログで行います。")}</p></div><div className="backup-form"><label htmlFor="restore-passphrase">{localize("復元用パスフレーズ")}</label><input id="restore-passphrase" type="password" autoComplete="off" value={restorePassphrase} onChange={(event) => setRestorePassphrase(event.target.value)} placeholder={localize("バックアップ作成時のパスフレーズ")} /><label htmlFor="restore-confirmation">{localize("復元用パスフレーズを確認")}</label><input id="restore-confirmation" type="password" autoComplete="off" value={restoreConfirmation} onChange={(event) => setRestoreConfirmation(event.target.value)} /><button className="danger-btn" disabled={restoreBusy || platformClient.runtime !== 'tauri'} onClick={() => void restoreBackup()}>{restoreBusy ? localize("バックアップを検証中…") : localize("バックアップを選択して復元")}</button>{platformClient.runtime === 'web' && <small>{localize("復元はデスクトップ版で利用できます。")}</small>}{restoreNotice && <p role="status">{restoreNotice}</p>}</div></section></SettingsDisclosure></>
  const backupChecks = <><BackupIntegrityPanel check={() => platformClient.checkBackupFiles()} available={platformClient.runtime === 'tauri'} /><BackupVerifyPanel verify={(secret) => platformClient.verifyBackup(secret)} available={platformClient.runtime === 'tauri'} /></>
  const ledgerAudit = platformClient.runtime === 'tauri' && householdId && <LedgerAuditPanel run={() => platformClient.runLedgerAudit(householdId)} />
  const checks = <SettingsDisclosure title={localize("点検")} description={localize("バックアップと帳簿に問題がないか確かめる")}>{backupChecks}{ledgerAudit}</SettingsDisclosure>
  const documents = <><IncomeStatementPanel available={platformClient.runtime === 'tauri' && Boolean(householdId)} save={async (months) => householdId ? (await accountGroupExportPlatform.saveIncomeStatement(householdId, currentTokyoDate().slice(0, 7), months, currentTokyoDate()))?.fileName ?? null : null} /><EmergencySheetPanel available={platformClient.runtime === 'tauri' && Boolean(householdId)} save={async () => householdId ? (await accountGroupExportPlatform.saveEmergencySheet(householdId, currentTokyoDate()))?.fileName ?? null : null} /></>
  // Simple mode shows what people actually change; everything else is still here, one row away.
  if (simple && householdId) return <>{header}{hello}{appearance}
    <SettingsDisclosure art="accounts" open={openAccounts} title={localize("口座・カテゴリー")} description={localize("名前を変える、増やす")}><SimpleAccounts householdId={householdId} accounts={accounts} client={platformClient} onChanged={onAccountsChanged} /></SettingsDisclosure>
    <SettingsDisclosure art="backup" title={localize("バックアップ")} description={localize("データを守る、元に戻す")}>{backupPanels}{checks}</SettingsDisclosure>
    <SettingsDisclosure art="services" title={localize("ふだん使わない設定")} description={localize("アプリの更新、外部サービス、書き出し")}>{updates}{documents}{integrationControl}{connectors}{groupsExport}{parsers}</SettingsDisclosure>
  </>
  const accountGroups = [
    { title: localize("口座とカード"), kinds: ['ASSET', 'LIABILITY'] },
    { title: localize("カテゴリー"), kinds: ['EXPENSE', 'INCOME'] },
    { title: localize("その他"), kinds: ['EQUITY'] },
  ].map((group) => ({ title: group.title, items: accounts.filter((account) => group.kinds.includes(account.accountKind)) })).filter((group) => group.items.length > 0)
  return <>{header}{hello}{features}{appearance}
    <SettingsDisclosure art="accounts" title={localize("口座・カテゴリー")} description={localize("名前を変える、増やす")}><div className="account-settings">{platformClient.runtime === 'tauri' && householdId ? <>
      {accountGroups.map((group) => <section key={group.title}><h3>{group.title}</h3><div className="account-list">{group.items.map((account) => <AccountEditor key={account.id} householdId={householdId} account={account} members={members} onChanged={onAccountsChanged} setNotice={setAccountNotice} />)}</div></section>)}
      <section><h3>{localize("追加する")}</h3><div className="planning-form account-create-form"><input aria-label={localize("新しい口座名")} value={accountName} onChange={(event) => setAccountName(event.target.value)} placeholder={localize("ゆうちょ銀行")} /><select aria-label={localize("口座種別")} value={accountKind} onChange={(event) => { const kind = event.target.value as AccountDto['accountKind']; setAccountKind(kind); setAccountSubtype(subtypes[kind][0]) }}>{Object.keys(subtypes).map((kind) => <option key={kind} value={kind}>{accountKindLabel(kind as AccountDto['accountKind'], text)}</option>)}</select><select aria-label={localize("口座サブタイプ")} value={accountSubtype} onChange={(event) => setAccountSubtype(event.target.value as AccountDto['accountSubtype'])}>{subtypes[accountKind].map((subtype) => <option key={subtype} value={subtype}>{accountSubtypeLabel(subtype, text)}</option>)}</select>{members.some((member) => member.status === 'ACTIVE') && <><select aria-label={localize("新しい口座の所有者")} value={accountOwner} onChange={(event) => { const next = event.target.value; setAccountOwner(next); if (next === 'HOUSEHOLD') setAccountVisibility('SHARED') }}><option value="HOUSEHOLD">{localize("世帯共有")}</option>{members.filter((member) => member.status === 'ACTIVE').map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select><select aria-label={localize("新しい口座の共有区分")} disabled={accountOwner === 'HOUSEHOLD'} value={accountVisibility} onChange={(event) => setAccountVisibility(event.target.value as AccountVisibilityDto)}><option value="SHARED">{localize("共有")}</option>{accountOwner !== 'HOUSEHOLD' && <option value="PERSONAL">{localize("個人")}</option>}</select></>}<button className="primary-btn" disabled={accountBusy} onClick={() => void createAccount()}>{localize("口座を追加")}</button></div></section>
      {accountNotice && <p role="status">{accountNotice}</p>}
      {members.length > 0 && <p className="account-visibility-note">{localize("「個人」はこの端末内の整理区分であり、閲覧制限やアクセス制御ではありません。")}</p>}
    </> : <p className="empty-state">{localize("口座管理はデスクトップ版で利用できます。")}</p>}</div></SettingsDisclosure>
    <SettingsDisclosure art="backup" title={localize("バックアップ")} description={localize("データを守る、元に戻す")}>{backupPanels}{checks}</SettingsDisclosure>
    <SettingsDisclosure art="documents" title={localize("書類と書き出し")} description={localize("収支のまとめ、緊急時シート、台帳の書き出し")}>{documents}{groupsExport}</SettingsDisclosure>
    <SettingsDisclosure art="services" title={localize("外部サービスとファイル")} description={localize("Google Drive、Gmail、iCloud、CSVの読み取り設定")}>{integrationControl}{connectors}{parsers}</SettingsDisclosure>
    <SettingsDisclosure art="updates" title={localize("アプリの更新")} description={localize("新しいバージョンを確認する")}>{updates}</SettingsDisclosure>
  </>
}

export function SyncSettingsPanels({ householdId, members }: { readonly householdId: string | null; readonly members: readonly HouseholdMemberDto[] }) {
  return <>
    <MobileCaptureConnectorPanel householdId={householdId} />
    <LocalSyncFoundationPanel householdId={householdId} />
    <DesktopRelayPanel householdId={householdId} />
    <FamilyDeliveryPanel householdId={householdId} members={members} view="CONFIG" />
  </>
}

export function SettingsConnectorControl({ householdId, onConfigure }: { readonly householdId: string | null; readonly onConfigure: (destination: ConfigurationDestinationDto) => void }) {
  const [summaries, setSummaries] = useState<readonly ConnectorSummaryDto[]>([])
  const [bindings, setBindings] = useState<readonly ConnectorBindingDto[]>([])
  const [accounts, setAccounts] = useState<readonly AccountDto[]>([])
  const [parserProfiles, setParserProfiles] = useState<readonly DelimitedParserProfileDto[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshBatch, setRefreshBatch] = useState<ConnectorRefreshBatchProgressDto | null>(null)
  const [refreshStarting, setRefreshStarting] = useState(false)
  const [refreshError, setRefreshError] = useState<string | null>(null)
  const loadRequest = useRef(0)
  const refreshGeneration = useRef(0)
  const refreshOperationInFlight = useRef(false)
  const refreshDelay = useRef<{ readonly timeout: ReturnType<typeof globalThis.setTimeout>; readonly resolve: () => void } | null>(null)

  const reload = useCallback(async (background = false) => {
    const request = ++loadRequest.current
    if (!householdId) {
      setSummaries([]); setBindings([]); setAccounts([]); setParserProfiles([]); setLoading(false); setError(null)
      return
    }
    if (!background) {
      setSummaries([])
      setLoading(true)
    }
    setError(null)
    try {
      if (platformClient.runtime === 'tauri') {
        const [nextSummaries, nextBindings, nextAccounts, nextProfiles] = await Promise.all([
          loadAllConnectorSummaries((cursor) => platformClient.listConnectorSummaries(householdId, cursor, 100)),
          platformClient.listConnectorBindings(householdId),
          platformClient.listAccounts(householdId),
          delimitedParserProfilePlatform.list(householdId),
        ])
        if (request !== loadRequest.current) return
        setSummaries(nextSummaries)
        setBindings(nextBindings)
        setAccounts(nextAccounts)
        setParserProfiles(nextProfiles.filter((profile) => profile.householdId === householdId && profile.isEnabled))
      } else {
        const nextSummaries = await loadAllConnectorSummaries((cursor) => platformClient.listConnectorSummaries(householdId, cursor, 100))
        if (request !== loadRequest.current) return
        setSummaries(nextSummaries)
        setBindings([])
        setAccounts([])
        setParserProfiles([])
      }
    } catch {
      if (request === loadRequest.current) setError('CONNECTOR_SUMMARY_UNAVAILABLE')
    } finally {
      if (!background && request === loadRequest.current) setLoading(false)
    }
  }, [householdId])
  useEffect(() => {
    void reload()
    return () => { loadRequest.current += 1 }
  }, [reload])

  const cancelRefreshPolling = useCallback(() => {
    refreshGeneration.current += 1
    const delay = refreshDelay.current
    if (delay !== null) {
      globalThis.clearTimeout(delay.timeout)
      refreshDelay.current = null
      delay.resolve()
    }
    return refreshGeneration.current
  }, [])
  useEffect(() => {
    cancelRefreshPolling()
    refreshOperationInFlight.current = false
    setRefreshBatch(null)
    setRefreshStarting(false)
    setRefreshError(null)
    return () => {
      cancelRefreshPolling()
      refreshOperationInFlight.current = false
    }
  }, [cancelRefreshPolling, householdId])

  const waitForRefreshPoll = useCallback((generation: number) => new Promise<void>((resolve) => {
    if (generation !== refreshGeneration.current) {
      resolve()
      return
    }
    const timeout = globalThis.setTimeout(() => {
      if (refreshDelay.current?.timeout === timeout) refreshDelay.current = null
      resolve()
    }, 500)
    refreshDelay.current = { timeout, resolve }
  }), [])

  const pollRefresh = useCallback(async (refreshHouseholdId: string, batchId: string, generation: number) => {
    while (generation === refreshGeneration.current) {
      let next: ConnectorRefreshBatchProgressDto
      try {
        next = await platformClient.getConnectorRefreshBatch(refreshHouseholdId, batchId)
      } catch {
        if (generation !== refreshGeneration.current) return
        setRefreshError('CONNECTOR_REFRESH_UNAVAILABLE')
        await waitForRefreshPoll(generation)
        continue
      }
      if (generation !== refreshGeneration.current) return
      setRefreshError(null)
      setRefreshBatch(next)
      if (next.status !== 'ACTIVE') {
        await reload(true)
        return
      }
      await waitForRefreshPoll(generation)
    }
  }, [reload, waitForRefreshPoll])

  useEffect(() => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    const generation = refreshGeneration.current
    refreshOperationInFlight.current = true
    setRefreshStarting(true)
    setRefreshError(null)
    void (async () => {
      try {
        while (generation === refreshGeneration.current) {
          try {
            const active = await platformClient.getActiveConnectorRefreshBatch(householdId)
            if (generation !== refreshGeneration.current) return
            setRefreshBatch(active)
            setRefreshError(null)
            if (active !== null) await pollRefresh(householdId, active.batchId, generation)
            return
          } catch {
            if (generation !== refreshGeneration.current) return
            setRefreshError('CONNECTOR_REFRESH_UNAVAILABLE')
            await waitForRefreshPoll(generation)
          }
        }
      } finally {
        if (generation === refreshGeneration.current) {
          refreshOperationInFlight.current = false
          setRefreshStarting(false)
        }
      }
    })()
  }, [householdId, pollRefresh, waitForRefreshPoll])

  const runRefresh = useCallback(async (start: (refreshHouseholdId: string) => ReturnType<typeof platformClient.startConnectorRefreshAll>) => {
    if (!householdId || platformClient.runtime !== 'tauri' || refreshOperationInFlight.current) return
    const startingGeneration = refreshGeneration.current
    refreshOperationInFlight.current = true
    setRefreshStarting(true)
    setRefreshError(null)
    let acceptedGeneration: number | null = null
    try {
      const started = await start(householdId)
      if (startingGeneration !== refreshGeneration.current) return
      acceptedGeneration = cancelRefreshPolling()
      setRefreshBatch(null)
      await pollRefresh(householdId, started.batchId, acceptedGeneration)
    } catch {
      const generation = acceptedGeneration ?? startingGeneration
      if (generation === refreshGeneration.current) setRefreshError('CONNECTOR_REFRESH_UNAVAILABLE')
    } finally {
      const generation = acceptedGeneration ?? startingGeneration
      if (generation === refreshGeneration.current) {
        refreshOperationInFlight.current = false
        setRefreshStarting(false)
      }
    }
  }, [cancelRefreshPolling, householdId, pollRefresh])

  const refreshOne = useCallback(async (summary: ConnectorSummaryDto) => {
    await runRefresh((refreshHouseholdId) => platformClient.startConnectorRefresh(refreshHouseholdId, summary.connectorKind, summary.connectionKey))
  }, [runRefresh])
  const refreshAll = useCallback(async () => {
    await runRefresh((refreshHouseholdId) => platformClient.startConnectorRefreshAll(refreshHouseholdId))
  }, [runRefresh])
  const disconnect = useCallback(async (summary: ConnectorSummaryDto) => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    const generation = refreshGeneration.current
    setRefreshError(null)
    try {
      if (summary.connectorKind === 'GOOGLE_DRIVE') await platformClient.disconnectGoogleDrive(householdId, summary.connectionKey)
      else if (summary.connectorKind === 'GMAIL') await platformClient.disconnectGmail(householdId, summary.connectionKey)
      else if (summary.connectorKind === 'WATCHED_FOLDER') await platformClient.removeWatchedFolder(householdId, summary.connectionKey)
      else return
      if (generation !== refreshGeneration.current) return
      await reload(true)
    } catch {
      if (generation === refreshGeneration.current) setRefreshError('CONNECTOR_DISCONNECT_UNAVAILABLE')
    }
  }, [householdId, reload])
  const saveBinding = useCallback(async (input: Parameters<typeof platformClient.upsertConnectorBinding>[0]) => {
    await platformClient.upsertConnectorBinding(input)
    await reload()
  }, [reload])
  const removeBinding = useCallback(async (input: Parameters<typeof platformClient.deleteConnectorBinding>[0]) => {
    await platformClient.deleteConnectorBinding(input)
    await reload()
  }, [reload])

  return <ConnectorControlCenter summaries={summaries} loading={loading} error={error} onConfigure={onConfigure} bindingManagementUnavailable={platformClient.runtime !== 'tauri'} bindingManagement={householdId && platformClient.runtime === 'tauri' ? {
    householdId, bindings, accounts, parserProfiles, onSave: saveBinding, onRemove: removeBinding, onReload: reload,
  } : undefined} refreshManagement={householdId && platformClient.runtime === 'tauri' ? {
    batch: refreshBatch, starting: refreshStarting, error: refreshError, onRefresh: refreshOne, onRefreshAll: refreshAll, onDisconnect: disconnect,
  } : undefined} />
}

export function SettingsDisclosure({ title, description, children, art, open = false }: { readonly art?: SettingsArt; readonly open?: boolean; readonly title: string; readonly description: string; readonly children: React.ReactNode }) {
  return <details className="panel settings-disclosure" open={open || undefined}><summary>{art && <ArtTile art={art} />}<span><strong>{title}</strong><small>{description}</small></span><ChevronDown size={17} /></summary><div className="settings-disclosure-content">{children}</div></details>
}

export function IcloudDriveInboxSettingsPanel({ householdId }: { readonly householdId: string | null }) {
  const [folders, setFolders] = useState<readonly WatchedFolderDto[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!householdId || platformClient.runtime !== 'tauri') { setFolders([]); return }
    let active = true
    void platformClient.listWatchedFolders(householdId)
      .then((items) => { if (active) setFolders(items.filter((folder) => folder.provider === 'ICLOUD')) })
      .catch(() => { if (active) setNotice(localize("iCloud Drive Inbox の接続状態を読み込めませんでした。")) })
    return () => { active = false }
  }, [householdId])
  const connect = async () => {
    if (!householdId) return
    setBusy(true); setNotice('')
    try {
      const selected = await platformClient.selectIcloudFolder(householdId, 'iCloud Drive Inbox')
      if (!selected) { setNotice(localize("iCloud Drive フォルダーの接続をキャンセルしました。")); return }
      setFolders((current) => [...current.filter((folder) => folder.id !== selected.id), selected])
      await platformClient.scanWatchedFolder(householdId, selected.id)
      setNotice(localize("iCloud Drive の同期済みローカルフォルダーを永続 Inbox に接続しました。"))
    } catch {
      setNotice(localize("iCloud Drive フォルダーを接続できませんでした。macOS または Windows の iCloud Drive がローカルに同期済みか確認してください。"))
    } finally { setBusy(false) }
  }
  return <section className="panel settings-panel" aria-labelledby="icloud-inbox-settings-title"><div><h2 id="icloud-inbox-settings-title">iCloud Drive Inbox</h2><p>{localize("Apple API への直接接続ではありません。macOS、または Windows の iCloud Drive が端末へ同期したフォルダーをKakeFlowがローカルで監視します。")}</p>{folders.map((folder) => <small key={folder.id}>{localize("接続済み ・ iCloud Drive ・")} {folder.displayName}</small>)}</div><div className="backup-form"><button className="primary-btn" disabled={busy || platformClient.runtime !== 'tauri' || !householdId} onClick={() => void connect()}>{busy ? localize("iCloud Drive を接続中…") : localize("iCloud Drive を接続")}</button><small>{localize("新着ファイルは確認候補になり、台帳へ自動反映されません。")}</small>{notice && <p role="status">{notice}</p>}</div></section>
}
