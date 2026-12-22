import { useState } from 'react'
import { localize } from '../../i18n'
const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`
import type { BudgetSuggestion } from './budgetSuggestions'

interface Props {
  /** Reads the suggestions (the months before, minus categories that already have a budget). */
  readonly load: () => Promise<readonly BudgetSuggestion[]>
  /** Saves all of them as this month's budgets. */
  readonly apply: (suggestions: readonly BudgetSuggestion[]) => Promise<void>
}

/** One-tap budget setup: shows what the last three months suggest and applies it all at once. */
export function BudgetSuggestionPanel({ load, apply }: Props) {
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'busy' } | { kind: 'ready'; items: readonly BudgetSuggestion[] } | { kind: 'empty' } | { kind: 'done' } | { kind: 'failed' }>({ kind: 'idle' })
  const run = async (action: () => Promise<void>) => { setState({ kind: 'busy' }); try { await action() } catch { setState({ kind: 'failed' }) } }
  return <section className="panel budget-suggestions" aria-label={localize("予算の提案")}>
    <div className="panel-head"><div><h2>{localize("予算の提案")}</h2><p>{localize("過去3か月の平均から、カテゴリーごとの上限を提案します。")}</p></div>
      {state.kind !== 'ready' && <button className="secondary-btn" disabled={state.kind === 'busy'} onClick={() => void run(async () => { const items = await load(); setState(items.length === 0 ? { kind: 'empty' } : { kind: 'ready', items }) })}>{localize("提案を見る")}</button>}
    </div>
    {state.kind === 'empty' && <p className="empty-state" role="status">{localize("提案できる支出がまだありません。")}</p>}
    {state.kind === 'failed' && <p className="empty-state" role="alert">{localize("予算を提案できませんでした。")}</p>}
    {state.kind === 'done' && <p className="empty-state" role="status">{localize("提案した予算を保存しました。")}</p>}
    {state.kind === 'ready' && <>
      <ul className="budget-suggestion-list">{state.items.map((item) => <li key={item.categoryAccountId}><span>{item.name}</span><strong>{yen(item.suggestedJpy)}</strong></li>)}</ul>
      <button className="primary-btn" onClick={() => void run(async () => { await apply(state.items); setState({ kind: 'done' }) })}>{localize("この内容で予算を設定")}</button>
    </>}
  </section>
}
