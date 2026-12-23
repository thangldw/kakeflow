import { useState, type FormEvent } from 'react'
import { localize } from '../../../i18n'
import type { HouseholdMemberDto, PlatformClient } from '../../../platform/types'
import { PersonIcon } from '../categoryLook'
import { KakeChanFace } from '../KakeChan'
import { memberName } from '../memberName'

type FamilyClient = Pick<PlatformClient, 'createHouseholdMember' | 'updateHouseholdMember'>

interface Props {
  readonly householdId: string
  readonly members: readonly HouseholdMemberDto[]
  readonly client: FamilyClient
  readonly onChanged: () => Promise<void>
  readonly onOpenDetailed: () => void
}

/** The people of the household: add by name, rename by tapping. */
export function SimpleFamily({ householdId, members, client, onChanged, onOpenDetailed }: Props) {
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const active = members.filter((member) => member.status === 'ACTIVE')

  const run = async (action: () => Promise<unknown>, done: () => void) => {
    if (busy) return
    setBusy(true); setFailed(false)
    try { await action(); done(); await onChanged() } catch { setFailed(true) } finally { setBusy(false) }
  }
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    void run(() => client.createHouseholdMember({ id: crypto.randomUUID(), householdId, displayName: name.trim(), relationshipLabel: null }), () => setName(''))
  }
  const rename = (event: FormEvent, member: HouseholdMemberDto) => {
    event.preventDefault()
    if (!draft.trim()) return
    void run(() => client.updateHouseholdMember({ householdId, memberId: member.id, displayName: draft.trim(), relationshipLabel: member.relationshipLabel, sortOrder: member.sortOrder }), () => setEditing(null))
  }

  return <div className="simple-page">
    <section className="simple-card simple-empty">
      <span className="simple-empty-face"><KakeChanFace mood="happy" /></span>
      <h2>{localize("家族でつかう")}</h2>
      <p>{localize("家族を追加すると、支払いごとに「だれのお金か」を選べます。")}</p>
    </section>
    <section className="simple-card">
      <ul className="simple-envelopes">{active.map((member) => <li key={member.id}>
        <button type="button" className="simple-envelope" aria-expanded={editing === member.id} onClick={() => { setEditing(editing === member.id ? null : member.id); setDraft(memberName(member.displayName)) }}>
          <PersonIcon /><span><strong>{memberName(member.displayName)}</strong></span><small>{localize("名前を変える")}</small>
        </button>
        {editing === member.id && <form className="simple-budget-form simple-name-form" onSubmit={(event) => rename(event, member)}>
          <input aria-label={localize("新しい名前")} maxLength={60} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="primary-btn" disabled={busy || !draft.trim()}>{localize("保存")}</button>
        </form>}
      </li>)}</ul>
      <form className="simple-budget-form simple-name-form" onSubmit={add}>
        <input aria-label={localize("家族の名前")} placeholder={localize("家族の名前")} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="primary-btn" disabled={busy || !name.trim()}>{localize("追加する")}</button>
      </form>
      {failed && <p className="simple-error-text" role="alert">{localize("変更できませんでした")}</p>}
    </section>
    <button type="button" className="simple-link" onClick={onOpenDetailed}>{localize("端末間の共有など、くわしい設定")}</button>
  </div>
}
