import type { LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type TouchEvent, type ReactNode } from 'react'
import { CategoryIcon, IconTile, type TileTone } from './categoryLook'
import { goalPace } from '../../domain/goalPace'
import { localize, useI18n } from '../../i18n'
import { formatMonthLabel } from '../../monthLabel'
import type { SavingsGoalDto } from '../../platform/types'
import { YenInput } from '../../ui/YenInput'
import { loadSimpleHome, type HomeClient, type SimpleHomeData, type SpendingBreakdown } from './homeLoader'
import { daysLeftInMonth, digestWeeks, goalMilestone, monthElapsedRatio, shiftMonth, tokyoDate, type RemainingToSpend } from './homeMath'
import { BudgetStreakCard } from './BudgetStreakCard'
import { KakeChan } from './KakeChan'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`
// A signed amount without a hyphen glued to the yen mark.
const signedYen = (value: number) => value < 0 ? `− ${yen(-value)}` : yen(value)
const percent = (ratio: number) => `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`

interface SimpleHomeProps {
  readonly householdId: string | null
  readonly householdName: string
  readonly month: string
  readonly revision: number
  readonly onSetLimit: () => void
  readonly onOpenBudgets: () => void
  readonly onOpenSavings: () => void
  /** Switches the shown month back to the current Tokyo month; offered when another month is shown. */
  readonly onGoToCurrentMonth?: () => void
  /** Moves the shown month by one (-1 earlier, 1 later); enables the month arrows and the horizontal swipe. */
  readonly onShiftMonth?: (delta: -1 | 1) => void
  /** Set to false where the surrounding chrome already has a month stepper (the desktop top bar); the swipe stays. */
  readonly monthArrows?: boolean
  /** Offered next to the budget action while the month has no figures yet. */
  readonly onOpenImport?: () => void
  /** Opens the shop-by-shop filing of payments that have no real category yet. */
  readonly onTidy?: () => void
  /** What the person most often comes here to do; shown as a grid of tiles. */
  readonly actions?: readonly HomeAction[]
  /** Spending per person, when the household has more than one. */
  readonly familyCard?: ReactNode
  /** Total spent between two dates (inclusive); enables the Monday/Tuesday last-week digest. */
  readonly weekExpenseTotal?: (from: string, to: string) => Promise<number>
  /** The ledger client: the desktop app passes its platform client, the PWA its own adapter. */
  readonly client: HomeClient
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error' }
  | { readonly kind: 'ready'; readonly key: string; readonly data: SimpleHomeData }

/**
 * Simple-mode Home: how much is left to spend this month, the nearest savings
 * goal and at most one category that needs attention. Always reads the whole
 * household on the accrual basis.
 */
export function SimpleHome({ householdId, householdName, month, revision, onSetLimit, onOpenBudgets, onOpenSavings, onGoToCurrentMonth, onShiftMonth, monthArrows = true, onOpenImport, onTidy, actions, familyCard, weekExpenseTotal, client }: SimpleHomeProps) {
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  // The milestone each goal had when last shown in this session; a higher one after a save is celebrated.
  const seenMilestones = useRef(new Map<string, number>())
  const key = `${householdId ?? ''}|${month}`
  const swipe = useHorizontalSwipe((direction) => {
    if (!onShiftMonth) return
    if (direction === 1 && shiftMonth(month, 1) > tokyoDate().slice(0, 7)) return
    onShiftMonth(direction)
  })

  useEffect(() => {
    if (!householdId) return
    let active = true
    // Keep figures of the same household and month on screen while refreshing; anything else shows the skeleton.
    setState((current) => current.kind === 'ready' && current.key === key ? current : { kind: 'loading' })
    Promise.resolve()
      .then(() => loadSimpleHome(client, householdId, month))
      .then((data) => { if (active) setState({ kind: 'ready', key, data }) })
      .catch(() => { if (active) setState({ kind: 'error' }) })
    return () => { active = false }
  }, [client, householdId, month, key, revision, reloadKey])

  if (!householdId) return null
  const reload = () => setReloadKey((value) => value + 1)

  if (state.kind === 'error') {
    return <div className="simple-home">
      <p className="simple-home-household">{householdName}</p>
      <div className="simple-card simple-home-error" role="alert">
        <p>{localize("読み込めませんでした")}</p>
        <button type="button" className="secondary-btn" onClick={reload}>{localize("再読み込み")}</button>
      </div>
    </div>
  }

  if (state.kind === 'loading' || state.key !== key) {
    return <div className="simple-home" role="status" aria-busy="true" aria-label={localize("ホームを準備中")}>
      <p className="simple-home-household">{householdName}</p>
      <div className="skeleton simple-skeleton-hero" />
      <div className="skeleton simple-skeleton-card" />
    </div>
  }

  const { remaining, goal, breakdown } = state.data
  let celebrate: number | null = null
  if (goal) {
    const reached = goalMilestone(goal.savedJpy, goal.targetJpy), before = seenMilestones.current.get(goal.id)
    if (before !== undefined && reached > before) celebrate = reached
    seenMilestones.current.set(goal.id, reached)
  }
  const canGoLater = shiftMonth(month, 1) <= tokyoDate().slice(0, 7)
  return <div className="simple-home" onTouchStart={swipe.start} onTouchEnd={swipe.end}>
    <div className="simple-home-head">
      <p className="simple-home-household">{householdName}</p>
      {onShiftMonth && monthArrows && <div className="simple-month-nav">
        <button type="button" aria-label={localize("前の月")} onClick={() => onShiftMonth(-1)}>‹</button>
        <button type="button" aria-label={localize("次の月")} disabled={!canGoLater} onClick={() => onShiftMonth(1)}>›</button>
      </div>}
    </div>
    <div className={`simple-summary${remaining.overByJpy > 0 && remaining.basis === 'BUDGET' ? ' is-over' : ''}`}>
    <KakeChan remaining={remaining} today={tokyoDate()} />
    <RemainingCard remaining={remaining} month={month} onSetLimit={onSetLimit} onGoToCurrentMonth={onGoToCurrentMonth} onOpenImport={onOpenImport} />
    </div>
    {remaining.nearLimit && !remaining.mostOver && <NearLimit name={remaining.nearLimit.name} usedPercent={remaining.nearLimit.usedPercent} leftJpy={remaining.nearLimit.leftJpy} onOpenBudgets={onOpenBudgets} />}
    {remaining.mostOver && <NeedsAttention name={remaining.mostOver.name} overJpy={remaining.mostOver.overJpy} onOpenBudgets={onOpenBudgets} />}
    {actions && <HomeActions actions={actions} />}
    <div className="simple-columns"><div>
    {breakdown.categories.length > 0 && <BreakdownCard breakdown={breakdown} onTidy={onTidy} />}
    </div><div>
    {weekExpenseTotal && <WeeklyDigest weekExpenseTotal={weekExpenseTotal} revision={revision} />}
    {familyCard}
    {goal
      ? <GoalCard key={`${goal.id}:${goal.savedJpy}`} goal={goal} client={client} onSaved={reload} celebrate={celebrate} />
      : <NoGoalCard onOpenSavings={onOpenSavings} />}
    <BudgetStreakCard client={client} householdId={householdId} month={month} />
    </div></div>
  </div>
}

export interface HomeAction {
  readonly id: string
  readonly icon: LucideIcon
  readonly tone: TileTone
  readonly title: string
  readonly detail: string
  readonly onSelect: () => void
}

/** "What would you like to do?": the everyday jobs, each one click away. */
function HomeActions({ actions }: { readonly actions: readonly HomeAction[] }) {
  const id = useId()
  return <section className="simple-actions" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{localize("何をしますか？")}</h2>
    <div>{actions.map((action) => <button key={action.id} type="button" onClick={action.onSelect}>
      <IconTile icon={action.icon} tone={action.tone} /><span><strong>{action.title}</strong><small>{action.detail}</small></span>
    </button>)}</div>
  </section>
}

const BREAKDOWN_ROWS = 5
/** Below this share the catch-all category is not worth interrupting for. */
const TIDY_FROM_RATIO = 0.2

/** Answers "where did the money go": the largest categories of the month as bars. */
function BreakdownCard({ breakdown, onTidy }: { readonly breakdown: SpendingBreakdown; readonly onTidy?: () => void }) {
  const id = useId()
  const shown = breakdown.categories.slice(0, BREAKDOWN_ROWS)
  const rest = breakdown.categories.slice(BREAKDOWN_ROWS).reduce((sum, row) => sum + row.amountJpy, 0)
  return <section className="simple-card simple-breakdown" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="simple-card-label">{localize("何に使ったか")}</h2>
    <ul>{shown.map((row) => <li key={row.id}>
      <CategoryIcon name={row.name} /><span>{localize(row.name)}</span><strong>{yen(row.amountJpy)}</strong><small>{row.ratio < 0.01 ? '<1%' : percent(row.ratio)}</small>
      <i aria-hidden="true"><b style={{ width: percent(row.ratio) }} /></i>
    </li>)}</ul>
    {rest > 0 && <p className="simple-note"><span>{localize("そのほかのカテゴリー")}</span> <strong>{yen(rest)}</strong></p>}
    {onTidy && breakdown.uncategorisedRatio >= TIDY_FROM_RATIO && <div className="simple-tidy">
      <p>{localize("分類されていない支払いが多く、内訳がまだ正確ではありません。")}</p>
      <button type="button" className="primary-btn" onClick={onTidy}>{localize("お店ごとに整理")}</button>
    </div>}
  </section>
}

/** Swiping right shows the earlier month (-1), left the later one (1); mostly-vertical or short drags are ignored. */
function useHorizontalSwipe(onSwipe: (direction: -1 | 1) => void) {
  const origin = useRef<{ x: number; y: number } | null>(null)
  return {
    start: (event: TouchEvent<HTMLElement>) => {
      const touch = event.touches[0]
      origin.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null
    },
    end: (event: TouchEvent<HTMLElement>) => {
      const from = origin.current, touch = event.changedTouches[0]
      origin.current = null
      if (!from || !touch) return
      const dx = touch.clientX - from.x, dy = touch.clientY - from.y
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return
      onSwipe(dx > 0 ? -1 : 1)
    },
  }
}

/** Last week's spending against the week before. A failed read just hides the card. */
function WeeklyDigest({ weekExpenseTotal, revision }: { readonly weekExpenseTotal: (from: string, to: string) => Promise<number>; readonly revision: number }) {
  const weeks = digestWeeks(tokyoDate())
  const [totals, setTotals] = useState<{ readonly last: number; readonly before: number } | null>(null)
  const from = weeks?.from, to = weeks?.to, previousFrom = weeks?.previousFrom, previousTo = weeks?.previousTo
  useEffect(() => {
    if (!from || !to || !previousFrom || !previousTo) return
    let active = true
    Promise.all([weekExpenseTotal(from, to), weekExpenseTotal(previousFrom, previousTo)])
      .then(([last, before]) => { if (active) setTotals({ last, before }) })
      .catch(() => { if (active) setTotals(null) })
    return () => { active = false }
  }, [weekExpenseTotal, from, to, previousFrom, previousTo, revision])
  if (!weeks || !totals) return null
  const diff = totals.last - totals.before
  return <section className="simple-card simple-digest" aria-label={localize("先週のまとめ")}>
    <h2 className="simple-card-label">{localize("先週のまとめ")}</h2>
    <p className="simple-digest-total"><strong>{yen(totals.last)}</strong> <span>{localize("使いました")}</span></p>
    <p className="simple-note">{diff === 0 ? localize("その前の週と同じです") : <>{localize("その前の週より")} <b>{yen(Math.abs(diff))}</b> {diff > 0 ? localize("多い") : localize("少ない")}</>}</p>
  </section>
}

function RemainingCard({ remaining, month, onSetLimit, onGoToCurrentMonth, onOpenImport }: { readonly remaining: RemainingToSpend; readonly month: string; readonly onSetLimit: () => void; readonly onGoToCurrentMonth?: () => void; readonly onOpenImport?: () => void }) {
  const id = useId()
  const { localeCode } = useI18n()
  // The month comes from the saved month selection, so it can be an earlier (or later) month than today's.
  // It is written the way the top bar writes it ("September 2026"), never as the raw "2026-09".
  const otherMonth = month !== tokyoDate().slice(0, 7)
  const monthLine = otherMonth && <p className="simple-hero-month">{formatMonthLabel(month, localeCode)}</p>
  const backToThisMonth = otherMonth && onGoToCurrentMonth
    && <button type="button" className="secondary-btn simple-hero-action" onClick={onGoToCurrentMonth}>{localize("今月に戻る")}</button>

  // Without any recorded income "income − spending" is just the spending with a minus sign, which reads like a debt.
  if (remaining.basis === 'INCOME_MINUS_EXPENSE' && remaining.spentJpy > 0 && remaining.remainingJpy === -remaining.spentJpy) {
    return <section className="simple-card simple-hero" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="simple-hero-label">{otherMonth ? localize("使った金額") : localize("今月使った金額")}</h2>
      {monthLine}
      <p className="simple-hero-value">{yen(remaining.spentJpy)}</p>
      <button type="button" className="primary-btn simple-hero-action" onClick={onSetLimit}>{localize("月の上限を決める")}</button>
      {backToThisMonth}
    </section>
  }

  if (remaining.basis === 'INCOME_MINUS_EXPENSE') {
    return <section className="simple-card simple-hero" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="simple-hero-label">{localize("収入 − 支出（予算は未設定）")}</h2>
      {monthLine}
      <p className="simple-hero-value">{signedYen(remaining.remainingJpy)}</p>
      <button type="button" className="primary-btn simple-hero-action" onClick={onSetLimit}>{localize("月の上限を決める")}</button>
      {remaining.remainingJpy === 0 && onOpenImport && <button type="button" className="secondary-btn simple-hero-action" onClick={onOpenImport}>{localize("明細ファイルを取り込む")}</button>}
      {backToThisMonth}
    </section>
  }

  // Exactly zero left is not over budget (ruling R8).
  const over = remaining.remainingJpy < 0
  const showPerDay = remaining.remainingJpy > 0 && remaining.perDayJpy !== null
  // The "today" marker only means something while the shown month is the running one.
  const elapsed = otherMonth ? null : monthElapsedRatio(tokyoDate())
  const barLabel = `${localize("使った金額")} ${yen(remaining.spentJpy)} / ${localize("予算の合計")} ${yen(remaining.totalBudgetJpy)}${elapsed === null ? '' : ` · ${localize("月の経過")} ${percent(elapsed)}`}`
  return <section className={`simple-card simple-hero${over ? ' simple-hero-over' : ''}`} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="simple-hero-label">{over ? localize("予算を超えています") : otherMonth ? localize("残り金額") : localize("今月あと使える金額")}</h2>
    {monthLine}
    <p className="simple-hero-value">{over ? yen(remaining.overByJpy) : yen(remaining.remainingJpy)}</p>
    <div className="simple-bar" role="img" aria-label={barLabel}>
      <span style={{ width: percent(remaining.usedRatio) }} />
      {elapsed !== null && <i className="simple-bar-pace" style={{ left: percent(elapsed) }} />}
    </div>
    <dl className="simple-figures">
      <div><dt>{localize("使った金額")}</dt><dd>{yen(remaining.spentJpy)}</dd></div>
      <div><dt>{localize("予算の合計")}</dt><dd>{yen(remaining.totalBudgetJpy)}</dd></div>
      {showPerDay && <>
        <div><dt>{localize("1日あたりの目安")}</dt><dd>{yen(remaining.perDayJpy ?? 0)}</dd></div>
        <div><dt>{localize("残り日数")}</dt><dd>{daysLeftInMonth(tokyoDate())}</dd></div>
      </>}
    </dl>
    {remaining.unbudgetedSpentJpy > 0 && <p className="simple-note"><span>{localize("予算のないカテゴリーの支出")}</span> <strong>{yen(remaining.unbudgetedSpentJpy)}</strong></p>}
    {remaining.budgetMonth !== null && remaining.budgetMonth !== month && <p className="simple-note"><span>{localize("以前の月の予算を使っています")}</span> <strong>{formatMonthLabel(remaining.budgetMonth, localeCode)}</strong></p>}
    {backToThisMonth}
  </section>
}

function NearLimit({ name, usedPercent, leftJpy, onOpenBudgets }: { readonly name: string; readonly usedPercent: number; readonly leftJpy: number; readonly onOpenBudgets: () => void }) {
  const id = useId()
  return <section className="simple-card simple-attention simple-near" aria-labelledby={`${id}-title`}>
    <div>
      <h2 id={`${id}-title`} className="simple-card-label">{localize("予算の上限が近いカテゴリー")}</h2>
      <p className="simple-attention-detail"><strong>{name}</strong> <span>{usedPercent}%</span> <span>{localize("上限まで")} {yen(leftJpy)}</span></p>
    </div>
    <button type="button" className="secondary-btn" onClick={onOpenBudgets}>{localize("見る")}</button>
  </section>
}

function NeedsAttention({ name, overJpy, onOpenBudgets }: { readonly name: string; readonly overJpy: number; readonly onOpenBudgets: () => void }) {
  const id = useId()
  return <section className="simple-card simple-attention" aria-labelledby={`${id}-title`}>
    <div>
      <h2 id={`${id}-title`} className="simple-card-label">{localize("予算を超えたカテゴリー")}</h2>
      <p className="simple-attention-detail"><strong>{name}</strong> <span className="simple-over-amount">+{yen(overJpy)}</span></p>
    </div>
    <button type="button" className="secondary-btn" onClick={onOpenBudgets}>{localize("見る")}</button>
  </section>
}

const MILESTONES = [0.25, 0.5, 0.75, 1] as const

function GoalCard({ goal, client, onSaved, celebrate = null }: { readonly goal: SavingsGoalDto; readonly client: HomeClient; readonly onSaved: () => void; readonly celebrate?: number | null }) {
  const id = useId()
  const [draft, setDraft] = useState(goal.savedJpy)
  // YenInput keeps invalid text to itself, so the last valid draft must not be saved while the field is flagged.
  const [draftValid, setDraftValid] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const pace = goalPace(goal)
  const ratio = goal.targetJpy > 0 ? goal.savedJpy / goal.targetJpy : 1
  const amounts = `${yen(goal.savedJpy)} / ${yen(goal.targetJpy)}`

  const save = async () => {
    if (!draftValid) return
    setBusy(true); setFailed(false)
    try {
      await client.updateSavingsGoal({
        id: goal.id, householdId: goal.householdId, name: goal.name, targetJpy: goal.targetJpy,
        savedJpy: draft, targetDate: goal.targetDate, status: goal.status,
      })
      onSaved()
    } catch { setFailed(true) } finally { setBusy(false) }
  }

  return <section className="simple-card simple-goal" aria-labelledby={`${id}-title`}>
    <p className="simple-card-label">{localize("貯蓄の目標")}</p>
    <h2 id={`${id}-title`} className="simple-goal-name">{goal.name}</h2>
    <p className="simple-goal-amounts">{amounts}</p>
    <div className="simple-bar simple-bar-goal" role="img" aria-label={`${localize("貯蓄の目標")} ${goal.name} ${amounts}`}>
      <span style={{ width: percent(ratio) }} />
    </div>
    <ol className="simple-milestones" aria-label={localize("マイルストーン")}>
      {MILESTONES.map((mark) => { const done = ratio >= mark; return <li key={mark} className={done ? 'is-done' : ''}><span aria-hidden="true">{done ? '★' : '☆'}</span>{Math.round(mark * 100)}%<span className="visually-hidden">{done ? localize("達成") : localize("未達成")}</span></li> })}
    </ol>
    {celebrate !== null && <p className="simple-celebrate" role="status"><span className="simple-celebrate-burst" aria-hidden="true" />{celebrate >= 1 ? localize("目標を達成しました！おめでとうございます") : <>{localize("マイルストーン達成")} <b>{Math.round(celebrate * 100)}%</b></>}</p>}
    {/* Each figure is a label and a value, so no translated word is glued to a number. */}
    <p className="simple-goal-pace">{pace.remaining === 0
      ? <b>{localize("目標を達成しました")}</b>
      : pace.overdue
        ? <><span>{localize("目標日を過ぎています")}</span><span>{localize("あと必要な金額")} <b>{yen(pace.remaining)}</b></span></>
        : <><span>{localize("必要な月額")} <b>{yen(pace.monthly)}</b></span><span>{localize("残りの月数")} <b>{pace.months}</b></span></>}</p>
    <form className="simple-goal-update" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <label>{localize("貯蓄済みの金額")}<YenInput value={draft} onChange={setDraft} onValidityChange={setDraftValid} /></label>
      <button type="submit" className="secondary-btn" disabled={busy || !draftValid}>{localize("貯蓄済みを更新")}</button>
    </form>
    {failed && <p className="simple-error-text" role="alert">{localize("更新できませんでした")}</p>}
  </section>
}

function NoGoalCard({ onOpenSavings }: { readonly onOpenSavings: () => void }) {
  const id = useId()
  return <section className="simple-card simple-goal" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="simple-card-label">{localize("貯蓄の目標")}</h2>
    <button type="button" className="primary-btn" onClick={onOpenSavings}>{localize("目標を作る")}</button>
  </section>
}
