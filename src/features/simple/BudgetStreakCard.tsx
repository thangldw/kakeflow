import { useEffect, useId, useState } from 'react'
import { localize, useI18n } from '../../i18n'
import type { HomeClient } from './homeLoader'
import { budgetStreak, previousMonths, type BudgetStreak } from './homeMath'

const shortMonth = (month: string, localeCode: string) => new Intl.DateTimeFormat(localeCode, { month: 'short' }).format(new Date(`${month}-01T12:00:00`))

/** How many finished months the streak looks back over. */
export const STREAK_MONTHS = 6

/**
 * "N months in a row within budget": the finished months before `month`, read from the budget rows
 * (budget and actual per category). Loads on its own so the Home figures never wait for it; hidden
 * until at least one earlier month had a budget, and silently hidden if a read fails.
 */
export function BudgetStreakCard({ client, householdId, month }: { readonly client: Pick<HomeClient, 'listBudgets'>; readonly householdId: string; readonly month: string }) {
  const id = useId()
  const { localeCode } = useI18n()
  const [streak, setStreak] = useState<BudgetStreak | null>(null)
  useEffect(() => {
    let active = true
    setStreak(null)
    Promise.all(previousMonths(month, STREAK_MONTHS).map(async (candidate) => {
      const rows = await client.listBudgets(householdId, candidate)
      return { month: candidate, budgeted: rows.length > 0, budgetJpy: rows.reduce((sum, row) => sum + row.budgetJpy, 0), actualJpy: rows.reduce((sum, row) => sum + row.actualJpy, 0) }
    }))
      .then((totals) => { if (active) setStreak(budgetStreak(totals)) })
      .catch(() => { if (active) setStreak(null) })
    return () => { active = false }
  }, [client, householdId, month])

  if (!streak || streak.months.every((item) => item.within === null)) return null
  const hot = streak.streak >= 3
  return <section className={`simple-card simple-streak${hot ? ' simple-streak-hot' : ''}`} aria-labelledby={`${id}-title`}>
    <div className="simple-streak-head">
      <span className="simple-streak-count" aria-hidden="true">{streak.streak}</span>
      <div>
        <h2 id={`${id}-title`} className="simple-card-label">{localize("予算内の連続月数")}</h2>
        <p className="simple-streak-text">{streak.streak === 0
          ? localize("今月から新しい記録を始めましょう")
          : <><span>{localize("連続で予算内の月数")}</span> <b>{streak.streak}</b>{hot && <span className="simple-streak-cheer">{localize("いい調子です")}</span>}</>}</p>
      </div>
    </div>
    <ol className="simple-streak-months" aria-label={localize("過去の月の結果")}>
      {streak.months.map((item) => <li key={item.month} className={item.within === null ? 'is-none' : item.within ? 'is-ok' : 'is-over'}>
        <span aria-hidden="true">{item.within === null ? '–' : item.within ? '✓' : '✕'}</span>
        <small>{shortMonth(item.month, localeCode)}</small>
        <span className="visually-hidden">{item.within === null ? localize("予算なし") : item.within ? localize("予算内") : localize("予算超過")}</span>
      </li>)}
    </ol>
  </section>
}
