import { Archive, BookOpen, ChevronRight, Receipt, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BudgetEditor } from '../features/simple/BudgetEditor'
import { GoalsPanel, type NewGoalInput } from '../features/simple/GoalsPanel'
import { findBudgetMonth, spendingBetween } from '../features/simple/homeLoader'
import { shiftMonth, tokyoDate } from '../features/simple/homeMath'
import type { QuickAddKind } from '../features/simple/quickAdd'
import { QuickAddSheet } from '../features/simple/QuickAddSheet'
import { SimpleHome } from '../features/simple/SimpleHome'
import { UiModeSwitch } from '../features/simple/SimpleMorePage'
import { SimpleTabBar } from '../features/simple/SimpleTabBar'
import type { SimpleTab } from '../features/simple/simpleNavigation'
import { localize, useI18n } from '../i18n'
import type { PwaLedgerClient } from '../platform/pwa/client'
import type { PasskeyAuthenticator } from '../platform/pwa/passkey'
import type { Account, Household, MonthlyBudgetRow, Transaction } from '../platform/pwa/types'
import type { AccountDto, SavingsGoalDto } from '../platform/types'
import { addQuickAddEssentials } from './defaultChart'
import { backupReminderDue } from './backupReminder'
import { formatJpy } from './formatJpy'
import { LanguageSwitch } from './LanguageSwitch'
import { PostedLedgerList } from './PostedLedgerList'
import { PwaTaxCard } from './PwaTaxCard'
import { QuickUnlockCard } from './QuickUnlockCard'
import { createSimpleAdapter, type SimpleAdapter } from './simpleAdapter'

export type PwaPage = 'import' | 'ledger' | 'backup'

interface SimpleShellProps {
  readonly client: PwaLedgerClient
  readonly household: Household
  /** Names this vault's quick-add usage history in localStorage (`<databaseName>:<householdId>`), so vaults on one device stay apart. */
  readonly usageKey: string
  /** Opens one of the classic PWA pages (receipt import, the posted ledger with its evidence, backup). */
  readonly onOpenPage: (page: PwaPage) => void
  readonly onSwitchToClassic: () => void
  /** Called when the user moves on (another tab, accounts set up), so a notice shown around the shell can clear. */
  readonly onActivity?: () => void
  /** The WebAuthn adapter for the quick unlock card; the card uses the browser's when omitted (tests inject a fake). */
  readonly passkeyAuthenticator?: PasskeyAuthenticator
}

/** How long the "Saved ¥X · category" line stays after a quick add. */
const SAVED_STATUS_MS = 4000

const currentMonth = () => tokyoDate().slice(0, 7)

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`
}

/**
 * Simple mode in the PWA: the five-tab bar (Today, History, Budget, Savings, More), the floating
 * "+ Add spending" button and the quick-add sheet, all served from the vault through the Simple adapter.
 */
export function SimpleShell({ client, household, usageKey, onOpenPage, onSwitchToClassic, onActivity, passkeyAuthenticator }: SimpleShellProps) {
  // Subscribes the shell to the language, so every tab re-renders when it changes.
  const { text } = useI18n()
  const adapter = useMemo(() => createSimpleAdapter(client, household.id), [client, household.id])
  const [tab, setTab] = useState<SimpleTab>('today')
  const [month, setMonth] = useState(currentMonth)
  // Bumped after every write, so whatever is on screen reloads.
  const [revision, setRevision] = useState(0)
  const [accounts, setAccounts] = useState<readonly AccountDto[]>([])
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [savedText, setSavedText] = useState('')
  const [setupFailed, setSetupFailed] = useState(false)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A second tap while the accounts are being created must not create them again.
  const settingUp = useRef(false)
  const changed = useCallback(() => setRevision((value) => value + 1), [])
  const weekExpenseTotal = useCallback(async (from: string, to: string) => spendingBetween(await client.listTransactions(household.id), from, to), [client, household.id])

  useEffect(() => {
    let active = true
    adapter.listAccountDtos().then((next) => { if (active) setAccounts(next) }, () => { if (active) setAccounts([]) })
    return () => { active = false }
  }, [adapter, revision])

  useEffect(() => () => { if (savedTimer.current) clearTimeout(savedTimer.current) }, [])

  // Checked on mount and whenever the user comes back to Today, so downloading an archive clears it.
  const [backupDue, setBackupDue] = useState(false)
  useEffect(() => { setBackupDue(backupReminderDue(usageKey)) }, [usageKey, tab])

  const selectTab = (next: SimpleTab) => {
    setTab(next)
    setSetupFailed(false)
    onActivity?.()
    // A new tab starts at its top, like a new page.
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0
  }

  const quickAddSaved = ({ amountJpy, categoryName }: { amountJpy: number; categoryName: string }) => {
    setQuickAddOpen(false)
    changed()
    setSavedText(`${localize("保存しました")} ${formatJpy(amountJpy)} · ${categoryName}`)
    if (savedTimer.current) clearTimeout(savedTimer.current)
    savedTimer.current = setTimeout(() => setSavedText(''), SAVED_STATUS_MS)
  }

  const setupAccounts = async (kind: QuickAddKind) => {
    if (settingUp.current) return
    settingUp.current = true
    setSetupFailed(false)
    try {
      await addQuickAddEssentials(client, household.id, kind, text)
      onActivity?.()
    } catch {
      setSetupFailed(true)
    } finally {
      settingUp.current = false
      changed()
    }
  }

  return <div className="pwa-simple">
    <main className="pwa-simple-main">
      {backupDue && tab === 'today' && <p className="pwa-simple-backup-reminder" role="status">
        <span>{localize("最後のバックアップから1週間以上たちました。ブラウザの保存領域は消えることがあるため、暗号化アーカイブを保存してください。")}</span>
        <button type="button" className="secondary-btn" onClick={() => onOpenPage('backup')}>{localize("バックアップを開く")}</button>
      </p>}
      {setupFailed && <p className="pwa-error pwa-simple-page" role="alert">{localize("既定の口座を追加できませんでした")}</p>}
      {tab === 'today' && <SimpleHome
        householdId={household.id} householdName={household.name} month={month} revision={revision} client={adapter}
        onSetLimit={() => selectTab('budget')} onOpenBudgets={() => selectTab('budget')} onOpenSavings={() => selectTab('savings')}
        onGoToCurrentMonth={() => setMonth(currentMonth())} onShiftMonth={(delta) => setMonth(shiftMonth(month, delta))}
        weekExpenseTotal={weekExpenseTotal}
      />}
      {tab === 'transactions' && <HistoryTab client={client} householdId={household.id} revision={revision} />}
      {tab === 'budget' && <BudgetTab client={client} householdId={household.id} month={month} onChanged={changed} />}
      {tab === 'savings' && <SavingsTab adapter={adapter} client={client} householdId={household.id} revision={revision} onChanged={changed} />}
      {tab === 'more' && <MoreTab client={client} householdId={household.id} passkeyAuthenticator={passkeyAuthenticator} onOpenPage={onOpenPage} onSwitchToClassic={onSwitchToClassic} />}
    </main>
    {/* Always present so screen readers announce the text when it appears. */}
    <p className="pwa-simple-saved" role="status">{savedText}</p>
    <button type="button" className="primary-btn simple-add-fab" onClick={() => setQuickAddOpen(true)}>{localize("＋ 支出を記録")}</button>
    <SimpleTabBar active={tab} onSelect={selectTab} />
    <QuickAddSheet
      open={quickAddOpen} householdId={household.id} usageKey={usageKey} accounts={accounts} client={adapter}
      onClose={() => setQuickAddOpen(false)} onSaved={quickAddSaved} onSetupAccounts={(kind) => { void setupAccounts(kind) }}
    />
  </div>
}

type Load<T> = { readonly kind: 'loading' } | { readonly kind: 'error' } | { readonly kind: 'ready'; readonly data: T }

/** Loads `load()` whenever `key` changes; `retry` loads again. */
function useLoad<T>(load: () => Promise<T>, key: string): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    load().then((data) => { if (active) setState({ kind: 'ready', data }) }, () => { if (active) setState({ kind: 'error' }) })
    return () => { active = false }
  }, [key, attempt]) // eslint-disable-line react-hooks/exhaustive-deps -- `key` names everything `load` reads
  return [state, () => { setState({ kind: 'loading' }); setAttempt((value) => value + 1) }]
}

function LoadProblem({ state, retry }: { readonly state: Load<unknown>; readonly retry: () => void }) {
  if (state.kind === 'loading') return <div className="pwa-simple-page" aria-busy="true"><div className="skeleton simple-skeleton-card" /></div>
  return <div className="pwa-simple-page"><div className="simple-card simple-home-error" role="alert">
    <p>{localize("読み込めませんでした")}</p>
    <button type="button" className="secondary-btn" onClick={retry}>{localize("再読み込み")}</button>
  </div></div>
}

function HistoryTab({ client, householdId, revision }: { readonly client: PwaLedgerClient; readonly householdId: string; readonly revision: number }) {
  const [state, retry] = useLoad<Transaction[]>(() => client.listTransactions(householdId), `${householdId}|${revision}`)
  return <section className="pwa-simple-page pwa-simple-history" aria-labelledby="pwa-simple-history-title">
    <h2 id="pwa-simple-history-title" className="simple-panel-title">{localize("取引一覧")}</h2>
    {state.kind === 'ready'
      ? <PostedLedgerList transactions={state.data} emptyText={localize("取引はまだ記録されていません")} />
      : <LoadProblem state={state} retry={retry} />}
  </section>
}

interface BudgetData {
  readonly categories: readonly Account[]
  readonly budgets: readonly MonthlyBudgetRow[]
  /** The earlier month the budgets come from when the month has none of its own (the month Home falls back to). */
  readonly carriedOverFrom: string | null
}

function BudgetTab({ client, householdId, month, onChanged }: { readonly client: PwaLedgerClient; readonly householdId: string; readonly month: string; readonly onChanged: () => void }) {
  // Reloaded only for the month, after a new category and after a carry-over; rows are keyed by category, so a saved
  // amount stays in its row (which keeps its "Saved" note).
  const [reload, setReload] = useState(0)
  const [state, retry] = useLoad<BudgetData>(async () => {
    const [accounts, found] = await Promise.all([
      client.listAccounts(householdId),
      findBudgetMonth<MonthlyBudgetRow>(month, (candidate) => client.listBudgets(householdId, candidate)),
    ])
    return {
      categories: accounts.filter((account) => account.kind === 'EXPENSE'),
      budgets: found.budgets,
      carriedOverFrom: found.month !== null && found.month !== month ? found.month : null,
    }
  }, `${householdId}|${month}|${reload}`)
  // The one copy of an earlier month's budgets into this month, shared by saves that race.
  const carryOver = useRef<{ readonly month: string; readonly done: Promise<void> } | null>(null)
  if (state.kind !== 'ready') return <LoadProblem state={state} retry={retry} />
  const data = state.data

  /**
   * Home budgets a month from the nearest earlier month until the month has rows of its own. The first save in such a
   * month therefore copies all those rows into the month before the edit, so no other category drops out of "Left to
   * spend". The copy is one atomic write that never overwrites a row.
   */
  const carryOverOnce = (from: string) => {
    if (carryOver.current?.month !== month) {
      const categoryIds = new Set(data.categories.map((category) => category.id))
      const copies = data.budgets.some((row) => row.month === from && categoryIds.has(row.categoryAccountId))
      const done = (async () => {
        if (copies) await client.copyBudgets({ householdId, fromMonth: from, toMonth: month })
      })()
      carryOver.current = { month, done }
      // A failed copy writes nothing and is tried again by the next save.
      done.catch(() => { if (carryOver.current?.done === done) carryOver.current = null })
    }
    return carryOver.current.done
  }

  return <div className="pwa-simple-page">
    <BudgetEditor
      month={month}
      categories={data.categories}
      budgets={data.budgets}
      carriedOverFrom={data.carriedOverFrom}
      onSave={async (categoryAccountId, budgetJpy) => {
        if (data.carriedOverFrom !== null) await carryOverOnce(data.carriedOverFrom)
        await client.upsertBudget({ householdId, month, categoryAccountId, budgetJpy })
        if (data.carriedOverFrom !== null) setReload((value) => value + 1)
        onChanged()
      }}
      onAddCategory={async (name) => {
        await client.createAccount({ id: newId('expense'), householdId, name, kind: 'EXPENSE' })
        setReload((value) => value + 1)
        onChanged()
      }}
    />
  </div>
}

function SavingsTab({ adapter, client, householdId, revision, onChanged }: { readonly adapter: SimpleAdapter; readonly client: PwaLedgerClient; readonly householdId: string; readonly revision: number; readonly onChanged: () => void }) {
  const [state, retry] = useLoad<readonly SavingsGoalDto[]>(() => adapter.listSavingsGoals(householdId), `${householdId}|${revision}`)
  if (state.kind !== 'ready') return <LoadProblem state={state} retry={retry} />
  return <GoalsPanel
    goals={state.data}
    onCreate={async ({ name, targetJpy, targetDate }: NewGoalInput) => {
      await client.createSavingsGoal({ id: newId('goal'), householdId, name, targetJpy, savedJpy: 0, targetDate })
      onChanged()
    }}
    onUpdateSaved={async (goalId, savedJpy) => {
      const goal = state.data.find((item) => item.id === goalId)
      if (!goal) throw new Error('Savings goal not found')
      await adapter.updateSavingsGoal({ ...goal, savedJpy })
      onChanged()
    }}
  />
}

const MORE_ENTRIES: readonly { readonly page: PwaPage; readonly icon: LucideIcon }[] = [
  { page: 'import', icon: Receipt },
  { page: 'ledger', icon: BookOpen },
  { page: 'backup', icon: Archive },
]

function MoreTab({ client, householdId, passkeyAuthenticator, onOpenPage, onSwitchToClassic }: {
  readonly client: PwaLedgerClient
  readonly householdId: string
  readonly passkeyAuthenticator?: PasskeyAuthenticator
  readonly onOpenPage: (page: PwaPage) => void
  readonly onSwitchToClassic: () => void
}) {
  // Literal calls, so the PWA catalog generator collects these keys (it skips labels passed through a variable).
  const labels: Record<PwaPage, string> = {
    import: localize("レシートを取り込む"),
    ledger: localize("元帳と証跡"),
    backup: localize("バックアップと復元"),
  }
  return <div className="simple-more">
    <ul className="simple-more-list">
      {MORE_ENTRIES.map((entry) => <li key={entry.page}>
        <button type="button" className="simple-more-item" data-page={entry.page} onClick={() => onOpenPage(entry.page)}>
          <entry.icon size={20} aria-hidden="true" />
          <span>{labels[entry.page]}</span>
          <ChevronRight size={18} aria-hidden="true" className="simple-more-chevron" />
        </button>
      </li>)}
    </ul>
    <QuickUnlockCard client={client} authenticator={passkeyAuthenticator} />
    <PwaTaxCard client={client} householdId={householdId} />
    <div className="simple-card"><UiModeSwitch mode="simple" onChange={(mode) => { if (mode === 'full') onSwitchToClassic() }} /></div>
    <div className="simple-card"><LanguageSwitch /></div>
  </div>
}
