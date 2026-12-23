import { useCallback, useEffect, useState } from 'react'
import { KakeChanFace } from '../KakeChan'
import { localize } from '../../../i18n'
import type { PlatformClient, SavingsGoalDto } from '../../../platform/types'
import { GoalsPanel } from '../GoalsPanel'

type SavingsClient = Pick<PlatformClient, 'listSavingsGoals' | 'createSavingsGoal' | 'updateSavingsGoal'>

/** Only the savings goals: no budgets, no simulators. */
export function SimpleSavings({ householdId, revision, client, onChanged }: { readonly householdId: string; readonly revision: number; readonly client: SavingsClient; readonly onChanged: () => void }) {
  const [goals, setGoals] = useState<readonly SavingsGoalDto[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => client.listSavingsGoals(householdId), [client, householdId])
  useEffect(() => {
    let active = true
    load().then((next) => { if (active) { setGoals(next); setFailed(false) } }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [load, revision])
  const refresh = async () => { setGoals(await load()); onChanged() }

  if (failed) return <div className="simple-page"><div className="simple-card simple-empty" role="alert"><p>{localize("読み込めませんでした")}</p><button type="button" className="secondary-btn" onClick={() => { void load().then((next) => { setGoals(next); setFailed(false) }, () => undefined) }}>{localize("再読み込み")}</button></div></div>
  if (!goals) return <div className="simple-page"><div className="simple-card simple-empty" role="status"><p>{localize("読み込み中…")}</p></div></div>
  const saved = goals.filter((goal) => goal.status !== 'CANCELLED').reduce((sum, goal) => sum + goal.savedJpy, 0)
  return <div className="simple-page">
    <section className="simple-card simple-empty">
      <span className="simple-empty-face"><KakeChanFace mood="happy" /></span>
      {goals.length === 0
        ? <><h2>{localize("何のために貯めますか？")}</h2><p>{localize("旅行、教育、もしものとき。名前をつけると続けやすくなります。")}</p></>
        : <><p>{localize("これまでに貯めたお金")}</p><strong className="simple-saved-total">¥{saved.toLocaleString('ja-JP')}</strong></>}
    </section>
    <GoalsPanel goals={goals} hideEmpty
      onCreate={async ({ name, targetJpy, targetDate }) => { await client.createSavingsGoal({ id: crypto.randomUUID(), householdId, name, targetJpy, savedJpy: 0, targetDate, status: 'ACTIVE' }); await refresh() }}
      onUpdateSaved={async (goalId, savedJpy) => {
        const goal = goals.find((item) => item.id === goalId)
        if (!goal) throw new Error('Savings goal not found')
        const status = goal.status === 'CANCELLED' || goal.status === 'PAUSED' ? goal.status : savedJpy >= goal.targetJpy ? 'COMPLETED' : 'ACTIVE'
        await client.updateSavingsGoal({ id: goal.id, householdId, name: goal.name, targetJpy: goal.targetJpy, savedJpy, targetDate: goal.targetDate, status })
        await refresh()
      }} />
  </div>
}
