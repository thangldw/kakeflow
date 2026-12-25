import { useEffect, useRef, useState } from 'react'
import { Goal, Sparkles } from 'lucide-react'
import { goalPace } from '../domain/goalPace'
import { budgetByCategory } from '../metrics'
import { platformClient } from '../platform'
import type { AccountDto, MonthlyCategoryBudgetDto, SavingsGoalDto } from '../platform'
import { findBudgetMonth } from '../features/simple/homeLoader'
import { localize, localizeName, useI18n } from '../i18n'
import { formatMonthLabel } from '../monthLabel'
import { EnvelopeCarryPanel } from '../features/budgets/EnvelopeCarryPanel'
import { PlanningTools } from '../features/gemini/GeminiFeatureSuite'
import { BudgetSuggestionPanel } from '../features/budgets/BudgetSuggestionPanel'
import { suggestBudgets } from '../features/budgets/budgetSuggestions'
import { PageHeader } from './PageHeader'
import { yen } from './yen'
import { shiftMonth } from './period'

export function BudgetsPage({ householdId, accounts, month, revision, onChanged, focusGoalsRequest = 0 }: { householdId: string | null; accounts: readonly AccountDto[]; month: string; revision: number; onChanged: () => void; focusGoalsRequest?: number }) {
  const desktop = platformClient.runtime === 'tauri'
  const [loaded, setLoaded] = useState(false)
  const handledFocusRequest = useRef(0)
  const [budgets, setBudgets] = useState<readonly MonthlyCategoryBudgetDto[]>([])
  const [goals, setGoals] = useState<readonly SavingsGoalDto[]>([])
  const [budgetAccountId, setBudgetAccountId] = useState('')
  const [budgetAmount, setBudgetAmount] = useState('')
  const [showGoalForm, setShowGoalForm] = useState(false)
  const [goalName, setGoalName] = useState('')
  const [goalTarget, setGoalTarget] = useState('')
  const [goalDate, setGoalDate] = useState(`${Number(month.slice(0, 4)) + 1}-${month.slice(5)}-01`)
  const [goalDrafts, setGoalDrafts] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  // Set synchronously, so a second click or Enter before the disabled button renders cannot start a second save.
  const savingBudget = useRef(false)
  // The earlier month whose budgets the Simple Home uses while this month has none (null once the month has rows).
  const [carriedOver, setCarriedOver] = useState<{ readonly householdId: string; readonly forMonth: string; readonly month: string; readonly budgets: readonly MonthlyCategoryBudgetDto[] } | null>(null)
  const { localeCode } = useI18n()
  const expenseAccounts = accounts.filter((account) => account.accountKind === 'EXPENSE')
  // The rows a save would copy into this month: only a lookup made for this household and month counts (one left from
  // another month must not be copied here), and only rows for current expense categories. The note is shown only when
  // at least one row would be copied, so it never promises a copy that will not happen.
  const expenseIds = new Set(expenseAccounts.map((account) => account.id))
  const carryRows = carriedOver && carriedOver.householdId === householdId && carriedOver.forMonth === month
    ? carriedOver.budgets.filter((row) => expenseIds.has(row.categoryAccountId))
    : []

  const reload = async () => {
    if (!desktop || !householdId) return
    // The same lookup as the Simple Home, so the page knows which month Home budgets this month from.
    const [found, nextGoals] = await Promise.all([findBudgetMonth(month, (candidate) => platformClient.listBudgets(householdId, candidate)), platformClient.listSavingsGoals(householdId)])
    const own = found.month === month
    setBudgets(own ? found.budgets : []); setGoals(nextGoals)
    setCarriedOver(!own && found.month !== null ? { householdId, forMonth: month, month: found.month, budgets: found.budgets } : null)
    setGoalDrafts(Object.fromEntries(nextGoals.map((goal) => [goal.id, String(goal.savedJpy)])))
    setBudgetAccountId((current) => current || expenseAccounts[0]?.id || '')
  }

  useEffect(() => { void reload().catch(() => { setBudgets([]); setGoals([]); setCarriedOver(null); setNotice(localize("予算と目標を読み込めませんでした。")) }).finally(() => setLoaded(true)) }, [desktop, householdId, month, revision]) // eslint-disable-line react-hooks/exhaustive-deps

  // Each new request scrolls to the goals once, after the first load, so rows that load later cannot push the panel away.
  useEffect(() => {
    if (focusGoalsRequest === 0 || handledFocusRequest.current === focusGoalsRequest || (desktop && !loaded)) return
    // Deferred past the shell's scroll-to-top on navigation, which runs after this child effect in the same commit.
    // The request counts as handled only when the timer fires, so a re-run that clears it schedules it again.
    const timer = globalThis.setTimeout(() => {
      handledFocusRequest.current = focusGoalsRequest
      const goals = document.getElementById('goals')
      if (goals && typeof goals.scrollIntoView === 'function') goals.scrollIntoView({ block: 'start' })
    }, 0)
    return () => globalThis.clearTimeout(timer)
  }, [desktop, focusGoalsRequest, loaded])

  const saveBudget = async () => {
    if (!householdId || !budgetAccountId || !/^\d+$/.test(budgetAmount)) { setNotice(localize("カテゴリーと0円以上の予算を入力してください。")); return }
    if (savingBudget.current) return
    savingBudget.current = true
    setBusy(true); setNotice('')
    try {
      // Home budgets this month from an earlier month until it has rows of its own, so the first save copies all of
      // those rows here before the edit; otherwise every other category would drop out of "Left to spend".
      // The copy is one atomic operation that never overwrites a row: a failed copy writes nothing and leaves `carriedOver`
      // in place, so the next save copies again.
      if (carriedOver && carryRows.length > 0) {
        await platformClient.copyBudgets({ householdId, fromMonth: carriedOver.month, toMonth: month })
      }
      await platformClient.upsertBudget({ householdId, month, categoryAccountId: budgetAccountId, budgetJpy: Number(budgetAmount) })
      // The month has rows now; cleared before the reload, so a failed reload cannot copy over this edit on a later save.
      setCarriedOver(null)
      await reload(); onChanged(); setBudgetAmount(''); setNotice(localize("月間予算を保存しました。"))
    }
    catch { setNotice(localize("月間予算を保存できませんでした。")) }
    finally { savingBudget.current = false; setBusy(false) }
  }

  const createGoal = async () => {
    if (!householdId || !goalName.trim() || !/^\d+$/.test(goalTarget) || Number(goalTarget) <= 0) { setNotice(localize("目標名と1円以上の目標額を入力してください。")); return }
    setBusy(true); setNotice('')
    try { await platformClient.createSavingsGoal({ id: crypto.randomUUID(), householdId, name: goalName.trim(), targetJpy: Number(goalTarget), savedJpy: 0, targetDate: goalDate, status: 'ACTIVE' }); await reload(); onChanged(); setGoalName(''); setGoalTarget(''); setShowGoalForm(false); setNotice(localize("貯蓄目標を追加しました。")) }
    catch { setNotice(localize("貯蓄目標を追加できませんでした。")) }
    finally { setBusy(false) }
  }

  const updateGoal = async (goal: SavingsGoalDto) => {
    const saved = goalDrafts[goal.id]
    if (!/^\d+$/.test(saved ?? '')) { setNotice(localize("貯蓄済み金額を0円以上で入力してください。")); return }
    setBusy(true)
    try { await platformClient.updateSavingsGoal({ id: goal.id, householdId: goal.householdId, name: goal.name, targetJpy: goal.targetJpy, savedJpy: Number(saved), targetDate: goal.targetDate, status: Number(saved) >= goal.targetJpy ? 'COMPLETED' : goal.status === 'COMPLETED' ? 'ACTIVE' : goal.status }); await reload(); onChanged(); setNotice(localize("貯蓄額を更新しました。")) }
    catch { setNotice(localize("貯蓄額を更新できませんでした。")) }
    finally { setBusy(false) }
  }

  const deleteGoal = async (goal: SavingsGoalDto) => {
    setBusy(true)
    try { await platformClient.deleteSavingsGoal(goal.householdId, goal.id); await reload(); onChanged(); setNotice(localize("貯蓄目標を削除しました。")) }
    catch { setNotice(localize("貯蓄目標を削除できませんでした。")) }
    finally { setBusy(false) }
  }

  if (!desktop) {
    const demoGoals = [{ name: localize("家族旅行"), saved: 362_000, target: 600_000, date: '2027-03-31', pace: 22_800 }, { name: localize("教育資金"), saved: 1_480_000, target: 3_000_000, date: '2030-04-01', pace: 33_100 }]
    return <><PageHeader eyebrow={localize("プランニング")} title={localize("予算・貯蓄目標")} description={localize("計画値と確定済み元帳を比較し、家族の目標を追跡します。")} /><section className="budget-layout"><article className="panel budget-panel"><div className="panel-head"><div><h2>{localize("カテゴリー予算")}</h2><p>{localize("2026年7月")}</p></div><strong>{yen(budgetByCategory.reduce((sum, item) => sum + item.amount, 0))}</strong></div>{budgetByCategory.map((item) => { const rate = Math.round(item.amount / item.budget * 100); return <div className={`budget-row budget-row-${rate > 100 ? 'over' : rate > 85 ? 'review' : 'ok'}`} key={item.name}><div><strong>{item.name}</strong><small>{rate > 100 ? localize(`⚠ 超過 ${rate - 100}%`) : `${rate}%`}</small></div><span>{yen(item.amount)} <small>/ {yen(item.budget)}</small></span><div className="progress"><span style={{ width: `${Math.min(100, rate)}%` }} /></div></div>})}<p className="budget-caption">{localize("予算=計画値 / 実績=確定済み元帳値（発生ベース）")}</p></article><article className="panel goal-panel" id="goals"><div className="panel-head"><div><h2>{localize("貯蓄目標")}</h2><p>{demoGoals.length}{localize("件進行中")}</p></div><Goal size={19} /></div>{demoGoals.map((goal) => <div className="goal-editor demo-goal" key={goal.name}><div><strong>{goal.name}</strong><small>{localize("目標日")} {goal.date}</small></div><span>{yen(goal.saved)} / {yen(goal.target)}</span><div className="progress"><span style={{ width: `${goal.saved / goal.target * 100}%` }} /></div><p>{localize("必要ペース:")} {yen(goal.pace)} {localize("/ 月 —")} <b>{localize("順調")}</b></p></div>)}</article></section><PlanningTools /></>
  }

  const totalBudget = budgets.reduce((sum, budget) => sum + budget.budgetJpy, 0)
  const totalActual = budgets.reduce((sum, budget) => sum + budget.actualJpy, 0)
  const palette = ['#ed714d', '#6f7d57', '#e4aa45', '#7f9ba5']
  return <>
    <PageHeader eyebrow={localize(`${month.replace('-', localize("年"))}月`)} title={localize("予算・貯蓄目標")} description={localize("確定済み台帳の支出と月間予算を比較します。")}><button className="primary-btn" onClick={() => setShowGoalForm((value) => !value)}><Goal size={17} /> {localize("目標を追加")}</button></PageHeader>
    {notice && <div className="import-notice" role="status">{notice}</div>}
    {showGoalForm && <section className="panel planning-form"><input aria-label={localize("目標名")} value={goalName} onChange={(event) => setGoalName(event.target.value)} placeholder={localize("家族旅行")} /><input aria-label={localize("目標額")} type="number" min="1" value={goalTarget} onChange={(event) => setGoalTarget(event.target.value)} placeholder="1000000" /><input aria-label={localize("目標日")} type="date" value={goalDate} onChange={(event) => setGoalDate(event.target.value)} /><button className="primary-btn" disabled={busy} onClick={() => void createGoal()}>{localize("保存")}</button></section>}
    <section className="budget-layout"><article className="panel budget-panel"><div className="panel-head"><div><h2>{localize("カテゴリー予算")}</h2><p>{localize(`${budgets.length}カテゴリー`)}</p></div><strong>{yen(totalActual)} / {yen(totalBudget)}</strong></div><div className="planning-form"><select aria-label={localize("予算カテゴリー")} value={budgetAccountId} onChange={(event) => setBudgetAccountId(event.target.value)}><option value="">{localize("カテゴリーを選択")}</option>{expenseAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select><input aria-label={localize("月間予算")} type="number" min="0" value={budgetAmount} onChange={(event) => setBudgetAmount(event.target.value)} placeholder="50000" /><button className="secondary-btn" disabled={busy || expenseAccounts.length === 0} onClick={() => void saveBudget()}>{localize("予算を保存")}</button></div>{budgets.length === 0 ? carriedOver && carryRows.length > 0 ? <p className="import-notice" role="note">{localize("この月の予算はまだありません。予算を保存すると、引き継ぎ元の月のカテゴリー予算をすべてこの月にコピーしてから、変更を反映します。")}<br /><span>{localize("予算の引き継ぎ元")}</span> <strong>{formatMonthLabel(carriedOver.month, localeCode)}</strong></p> : <p className="empty-state">{localize("カテゴリー予算はまだありません。")}</p> : budgets.map((budget, index) => { const used = budget.budgetJpy === 0 ? (budget.actualJpy > 0 ? Infinity : 0) : budget.actualJpy / budget.budgetJpy; const over = budget.remainingJpy < 0; return <div className={`budget-row${over ? ' budget-row-over' : used >= 0.9 ? ' budget-row-review' : ''}`} key={budget.categoryAccountId}><div><i style={{ background: palette[index % palette.length] }} /><strong>{budget.categoryName}</strong>{over && Number.isFinite(used) && <small>{localize("⚠ 超過 ")}{Math.round((used - 1) * 100)}%</small>}</div><span>{yen(budget.actualJpy)} <small>/ {yen(budget.budgetJpy)}</small></span><div className="progress"><span style={{ width: `${budget.budgetJpy === 0 ? 100 : Math.min(100, budget.actualJpy / budget.budgetJpy * 100)}%`, background: budget.remainingJpy < 0 ? '#c95b4c' : palette[index % palette.length] }} /></div></div> })}</article><article className="panel goal-panel" id="goals"><div className="panel-head"><div><h2>{localize("貯蓄目標")}</h2><p>{goals.filter((goal) => goal.status === 'ACTIVE').length}{localize("件進行中")}</p></div><Sparkles size={20} /></div>{goals.length === 0 ? <p className="empty-state">{localize("貯蓄目標はまだありません。")}</p> : goals.map((goal) => { const pace = goalPace(goal); return <div className={`goal-editor goal-editor-${pace.overdue ? 'overdue' : goal.status.toLowerCase()}`} key={goal.id}><strong>{goal.name}</strong><span>{yen(goal.savedJpy)} / {yen(goal.targetJpy)} {localize("・ 目標日")} {goal.targetDate}</span><div className="progress"><span style={{ width: `${Math.min(100, goal.savedJpy / goal.targetJpy * 100)}%` }} /></div><p className="goal-pace">{pace.remaining === 0 ? <b>{localize("目標達成")}</b> : pace.overdue ? <b>{localize("期限超過・残り")} {yen(pace.remaining)}</b> : <>{localize("必要ペース:")} <b>{yen(pace.monthly)} {localize("/ 月")}</b>{localize("・残り")} {pace.months}{localize("か月")}</>}</p><div><input aria-label={localize(`${goal.name}の貯蓄済み金額`)} type="number" min="0" value={goalDrafts[goal.id] ?? ''} onChange={(event) => setGoalDrafts((current) => ({ ...current, [goal.id]: event.target.value }))} /><button className="secondary-btn" disabled={busy} onClick={() => void updateGoal(goal)}>{localize("更新")}</button><button className="text-btn" disabled={busy} onClick={() => void deleteGoal(goal)}>{localize("削除")}</button></div></div> })}</article></section>
    {householdId && <BudgetSuggestionPanel
      load={async () => {
        const months = await Promise.all([1, 2, 3].map((back) => platformClient.queryDashboard({ householdId, accountGroupId: null, attributionScope: { kind: 'ALL' }, month: shiftMonth(month, -back), accountingBasis: 'ACCRUAL' })))
        const covered = new Set([...budgets, ...carryRows].map((row) => row.categoryAccountId))
        return suggestBudgets(months.map((dashboard) => dashboard.expenseCategories.filter((row) => expenseIds.has(row.accountId))), covered)
      }}
      apply={async (suggestions) => {
        if (carriedOver && carryRows.length > 0) await platformClient.copyBudgets({ householdId, fromMonth: carriedOver.month, toMonth: month })
        for (const item of suggestions) await platformClient.upsertBudget({ householdId, month, categoryAccountId: item.categoryAccountId, budgetJpy: item.suggestedJpy })
        setCarriedOver(null)
        await reload(); onChanged()
      }}
    />}
    <EnvelopeCarryPanel householdId={householdId} month={month} revision={revision} onChanged={onChanged} />
    <PlanningTools />
  </>
}
