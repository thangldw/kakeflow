import { useEffect, useState } from 'react'
import { PersonIcon } from '../categoryLook'
import { memberName } from '../memberName'
import { localize } from '../../../i18n'
import type { HouseholdMemberDto, PlatformClient } from '../../../platform/types'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`

/** The month's spending per person. Hidden for a household of one, and when nothing is marked as somebody's yet. */
export function FamilyCard({ householdId, month, revision, members, client }: { readonly householdId: string; readonly month: string; readonly revision: number; readonly members: readonly HouseholdMemberDto[]; readonly client: Pick<PlatformClient, 'queryDashboard'> }) {
  const active = members.filter((member) => member.status === 'ACTIVE')
  const ids = active.map((member) => member.id).join('|')
  const [spent, setSpent] = useState<{ readonly key: string; readonly total: number; readonly each: readonly number[] } | null>(null)
  const key = `${householdId}|${month}|${ids}`
  useEffect(() => {
    if (!ids.includes('|')) return
    let alive = true
    const read = (memberId: string | null) => client.queryDashboard({ householdId, accountGroupId: null, attributionScope: memberId === null ? { kind: 'ALL' } : { kind: 'MEMBER', memberId }, month, accountingBasis: 'ACCRUAL' }).then((result) => Math.max(0, result.expenseJpy))
    Promise.all([read(null), ...ids.split('|').map(read)]).then(([total, ...each]) => { if (alive) setSpent({ key, total, each }) }, () => { if (alive) setSpent(null) })
    return () => { alive = false }
  }, [client, householdId, ids, key, month, revision])
  if (active.length < 2 || spent?.key !== key || spent.each.every((amount) => amount === 0)) return null
  const shared = Math.max(0, spent.total - spent.each.reduce((sum, amount) => sum + amount, 0))
  const rows = [...active.map((member, index) => ({ id: member.id, name: memberName(member.displayName), amount: spent.each[index] })), { id: 'shared', name: localize("家族みんな"), amount: shared }]
  return <section className="simple-card simple-family" aria-label={localize("だれが使ったか")}>
    <h2 className="simple-card-label">{localize("だれが使ったか")}</h2>
    <ul>{rows.map((row) => <li key={row.id}><PersonIcon everybody={row.id === 'shared'} /><strong>{row.name}</strong><b>{yen(row.amount)}</b></li>)}</ul>
  </section>
}
