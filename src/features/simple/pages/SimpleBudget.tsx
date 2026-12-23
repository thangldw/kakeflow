import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { KakeChanFace } from '../KakeChan'
import { localize, useI18n } from '../../../i18n'
import { formatMonthLabel } from '../../../monthLabel'
import type { AccountDto, MonthlyCategoryBudgetDto, PlatformClient } from '../../../platform/types'
import { YenInput } from '../../../ui/YenInput'
import { suggestBudgets, type BudgetSuggestion } from '../../budgets/budgetSuggestions'
import { CategoryIcon } from '../categoryLook'
import { findBudgetMonth } from '../homeLoader'
import { computeRemainingToSpend, previousMonths, tokyoDate, type RemainingToSpend } from '../homeMath'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`

type BudgetClient = Pick<PlatformClient, 'listBudgets' | 'queryDashboard' | 'upsertBudget' | 'copyBudgets'>

interface Loaded {
  readonly key: string
  readonly remaining: RemainingToSpend
  /** The month the budgets were set for; earlier than the shown month while they are carried over. */
  readonly budgetMonth: string | null
  readonly budgets: readonly MonthlyCategoryBudgetDto[]
  readonly spent: ReadonlyMap<string, number>
  readonly suggestions: readonly BudgetSuggestion[]
}

interface Props {
  readonly householdId: string
  readonly month: string
  readonly revision: number
  readonly accounts: readonly AccountDto[]
  readonly client: BudgetClient
  readonly onChanged: () => void
}

/** Budgets as envelopes: what is left in each, and a starting point taken from past months. */
export function SimpleBudget({ householdId, month, revision, accounts, client, onChanged }: Props) {
  const { localeCode } = useI18n()
  const [data, setData] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const key = `${householdId}|${month}`

  const load = useCallback(async (): Promise<Loaded> => {
    const dashboard = (target: string) => client.queryDashboard({ householdId, accountGroupId: null, attributionScope: { kind: 'ALL' }, month: target, accountingBasis: 'ACCRUAL' })
    const [current, found, ...before] = await Promise.all([dashboard(month), findBudgetMonth(month, (candidate) => client.listBudgets(householdId, candidate)), ...previousMonths(month, 3).map(dashboard)])
    const expenseIds = new Set(accounts.filter((account) => account.accountKind === 'EXPENSE').map((account) => account.id))
    const budgets = found.budgets.filter((budget) => expenseIds.has(budget.categoryAccountId))
    return {
      key: `${householdId}|${month}`, budgetMonth: found.month, budgets,
      spent: new Map(current.expenseCategories.map((row) => [row.accountId, row.amountJpy])),
      remaining: computeRemainingToSpend({ month, today: tokyoDate(), budgetMonth: found.month, budgets, categoryActuals: current.expenseCategories, expenseJpy: current.expenseJpy, incomeJpy: current.incomeJpy }),
      suggestions: suggestBudgets(before.map((item) => item.expenseCategories.filter((row) => expenseIds.has(row.accountId))), new Set(budgets.map((budget) => budget.categoryAccountId))),
    }
  }, [accounts, client, householdId, month])
  useEffect(() => {
    let active = true
    load().then((next) => { if (active) { setData(next); setFailed(false) } }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [load, revision])

  const save = async (items: readonly { readonly categoryAccountId: string; readonly budgetJpy: number }[]) => {
    if (busy || !data) return
    setBusy(true); setSaveFailed(false)
    try {
      // The first change in a month that still uses an earlier month's budgets copies them here first, so none is lost.
      if (data.budgetMonth !== null && data.budgetMonth !== month && data.budgets.length > 0) await client.copyBudgets({ householdId, fromMonth: data.budgetMonth, toMonth: month })
      for (const item of items) await client.upsertBudget({ householdId, month, ...item })
      setEditing(null)
      setData(await load()); onChanged()
    } catch { setSaveFailed(true) } finally { setBusy(false) }
  }

  if (failed) return <div className="simple-page"><div className="simple-card simple-empty" role="alert"><p>{localize("読み込めませんでした")}</p><button type="button" className="secondary-btn" onClick={() => { void load().then((next) => { setData(next); setFailed(false) }, () => undefined) }}>{localize("再読み込み")}</button></div></div>
  if (!data || data.key !== key) return <div className="simple-page"><div className="simple-card simple-empty" role="status"><p>{localize("読み込み中…")}</p></div></div>

  const error = saveFailed && <p className="simple-error-text" role="alert">{localize("予算を保存できませんでした")}</p>
  if (data.budgets.length === 0) {
    const total = data.suggestions.reduce((sum, item) => sum + item.suggestedJpy, 0)
    return <div className="simple-page">
      <section className="simple-card simple-empty">
        <span className="simple-empty-face"><KakeChanFace mood="happy" /></span>
        <h2>{localize("はじめての予算を作りましょう")}</h2>
        {data.suggestions.length === 0
          ? <p>{localize("記録がたまると、ぴったりの金額を提案します。先に自分で決めることもできます。")}</p>
          : <>
            <p>{localize("過去3か月の使い方から用意しました。あとでいつでも変えられます。")}</p>
            <button type="button" className="primary-btn" disabled={busy} onClick={() => void save(data.suggestions.map((item) => ({ categoryAccountId: item.categoryAccountId, budgetJpy: item.suggestedJpy })))}>{localize("この予算ではじめる")} ({yen(total)})</button>
            <ul className="simple-envelopes">{data.suggestions.map((item) => <li key={item.categoryAccountId}><div className="simple-envelope"><CategoryIcon name={item.name} /><span><strong>{localize(item.name)}</strong></span><b>{yen(item.suggestedJpy)}</b></div></li>)}</ul>
          </>}
        {error}
      </section>
      {data.suggestions.length === 0 && <AddBudget accounts={accounts.filter((account) => account.accountKind === 'EXPENSE')} busy={busy} onSave={(categoryAccountId, budgetJpy) => void save([{ categoryAccountId, budgetJpy }])} />}
    </div>
  }

  const { remaining } = data
  const over = remaining.remainingJpy < 0
  const budgeted = new Set(data.budgets.map((budget) => budget.categoryAccountId))
  const names = new Map(accounts.map((account) => [account.id, account.name]))
  const suggested = new Map(data.suggestions.map((item) => [item.categoryAccountId, item.suggestedJpy]))
  const loose = [...data.spent].filter(([id, amount]) => amount > 0 && !budgeted.has(id) && names.has(id)).sort((left, right) => right[1] - left[1])
  return <div className="simple-page">
    <section className={`simple-card simple-budget-total${over ? ' is-over' : ''}`}>
      <p>{over ? localize("予算を超えています") : localize("残り金額")}</p>
      <strong>{yen(Math.abs(remaining.remainingJpy))}</strong>
      <small>{localize("使った金額")} {yen(remaining.spentJpy)} / {localize("予算の合計")} {yen(remaining.totalBudgetJpy)}</small>
      {data.budgetMonth !== null && data.budgetMonth !== month && <small>{localize("以前の月の予算を使っています")} {formatMonthLabel(data.budgetMonth, localeCode)}</small>}
    </section>
    <section className="simple-card">
      <h2 className="simple-panel-title">{localize("カテゴリーごとの月予算")}</h2>
      <ul className="simple-envelopes">{[...data.budgets].sort((left, right) => right.budgetJpy - left.budgetJpy).map((budget) => <Envelope key={budget.categoryAccountId} name={names.get(budget.categoryAccountId) ?? budget.categoryName} budgetJpy={budget.budgetJpy} spentJpy={Math.max(0, data.spent.get(budget.categoryAccountId) ?? 0)}
        open={editing === budget.categoryAccountId} busy={busy} onToggle={() => setEditing((current) => current === budget.categoryAccountId ? null : budget.categoryAccountId)}
        onSave={(budgetJpy) => void save([{ categoryAccountId: budget.categoryAccountId, budgetJpy }])} />)}</ul>
      {error}
    </section>
    {loose.length > 0 && <section className="simple-card">
      <h2 className="simple-panel-title">{localize("予算のないカテゴリーの支出")}</h2>
      <ul className="simple-envelopes">{loose.map(([id, amount]) => {
        const offer = suggested.get(id) ?? Math.ceil(amount / 1000) * 1000
        return <li key={id}><div className="simple-envelope"><CategoryIcon name={names.get(id)} /><span><strong>{localize(names.get(id) ?? '')}</strong><small>{yen(amount)} {localize("使いました")}</small></span>
          <button type="button" className="secondary-btn" disabled={busy} onClick={() => void save([{ categoryAccountId: id, budgetJpy: offer }])}>{localize("予算にする")} {yen(offer)}</button></div></li>
      })}</ul>
    </section>}
  </div>
}

function Envelope({ name, budgetJpy, spentJpy, open, busy, onToggle, onSave }: { readonly name: string; readonly budgetJpy: number; readonly spentJpy: number; readonly open: boolean; readonly busy: boolean; readonly onToggle: () => void; readonly onSave: (budgetJpy: number) => void }) {
  const left = budgetJpy - spentJpy
  const ratio = budgetJpy > 0 ? spentJpy / budgetJpy : spentJpy > 0 ? 1 : 0
  const state = left < 0 ? 'over' : ratio >= 0.8 ? 'near' : 'fine'
  return <li>
    <button type="button" className="simple-envelope" aria-expanded={open} onClick={onToggle}>
      <CategoryIcon name={name} />
      <span><strong>{localize(name)}</strong><small>{yen(spentJpy)} / {yen(budgetJpy)}</small><i className={`simple-meter is-${state}`} aria-hidden="true"><u style={{ width: `${Math.min(100, Math.round(ratio * 100))}%` }} /></i></span>
      <b className={state === 'over' ? 'simple-over-amount' : ''}><small>{left < 0 ? localize("超過") : localize("残り金額")}</small>{yen(Math.abs(left))}</b>
    </button>
    {open && <BudgetForm name={name} initial={budgetJpy} busy={busy} onSave={onSave} />}
  </li>
}

function BudgetForm({ name, initial, busy, onSave }: { readonly name: string; readonly initial: number; readonly busy: boolean; readonly onSave: (budgetJpy: number) => void }) {
  const [draft, setDraft] = useState(initial)
  const [valid, setValid] = useState(true)
  return <form className="simple-budget-form" onSubmit={(event: FormEvent) => { event.preventDefault(); if (valid && draft !== initial) onSave(draft) }}>
    <YenInput aria-label={`${localize(name)} ${localize("月の予算")}`} value={draft} onChange={setDraft} onValidityChange={setValid} />
    <button type="submit" className="primary-btn" disabled={busy || !valid || draft === initial}>{localize("予算を保存する")}</button>
  </form>
}

function AddBudget({ accounts, busy, onSave }: { readonly accounts: readonly AccountDto[]; readonly busy: boolean; readonly onSave: (categoryAccountId: string, budgetJpy: number) => void }) {
  const id = useId()
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const chosen = accounts.find((account) => account.id === categoryId)
  return <section className="simple-card" aria-labelledby={id}>
    <h2 id={id} className="simple-panel-title">{localize("自分で決める")}</h2>
    <div className="simple-choices">{accounts.map((account) => <button key={account.id} type="button" aria-pressed={account.id === categoryId} onClick={() => setCategoryId(account.id)}><CategoryIcon name={account.name} />{localize(account.name)}</button>)}</div>
    {chosen && <BudgetForm key={chosen.id} name={chosen.name} initial={0} busy={busy} onSave={(budgetJpy) => onSave(chosen.id, budgetJpy)} />}
  </section>
}
