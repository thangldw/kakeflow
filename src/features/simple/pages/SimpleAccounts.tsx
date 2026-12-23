import { Banknote, CreditCard, Landmark, Tag, Wallet, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { localize } from '../../../i18n'
import type { AccountDto, PlatformClient } from '../../../platform/types'
import { CategoryIcon, IconTile, type TileTone } from '../categoryLook'

type AccountClient = Pick<PlatformClient, 'createAccount' | 'renameAccount'>

interface NewKind { readonly id: string; readonly kind: AccountDto['accountKind']; readonly subtype: AccountDto['accountSubtype']; readonly icon: LucideIcon; readonly tone: TileTone }
const NEW_KINDS: readonly NewKind[] = [
  { id: 'bank', kind: 'ASSET', subtype: 'BANK', icon: Landmark, tone: 'sky' },
  { id: 'card', kind: 'LIABILITY', subtype: 'CREDIT_CARD', icon: CreditCard, tone: 'violet' },
  { id: 'wallet', kind: 'ASSET', subtype: 'WALLET', icon: Wallet, tone: 'teal' },
  { id: 'cash', kind: 'ASSET', subtype: 'CASH', icon: Banknote, tone: 'green' },
  { id: 'category', kind: 'EXPENSE', subtype: 'OTHER', icon: Tag, tone: 'mustard' },
]
const kindLabel = (id: string) => id === 'bank' ? localize("銀行") : id === 'card' ? localize("クレジットカード") : id === 'wallet' ? localize("電子マネー") : id === 'cash' ? localize("現金") : localize("支出カテゴリー")

/** Accounts and categories as two plain lists: tap to rename, one form to add. Owners and archiving stay in Full mode. */
export function SimpleAccounts({ householdId, accounts, client, onChanged }: { readonly householdId: string; readonly accounts: readonly AccountDto[]; readonly client: AccountClient; readonly onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [name, setName] = useState('')
  const [newKind, setNewKind] = useState('bank')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const run = async (action: () => Promise<unknown>, done: () => void) => {
    if (busy) return
    setBusy(true); setFailed(false)
    try { await action(); done(); await onChanged() } catch { setFailed(true) } finally { setBusy(false) }
  }
  const add = (event: FormEvent) => {
    event.preventDefault()
    const chosen = NEW_KINDS.find((item) => item.id === newKind)
    if (!chosen || !name.trim()) return
    void run(() => client.createAccount({ id: `${householdId}-${crypto.randomUUID()}`, householdId, name: name.trim(), accountKind: chosen.kind, accountSubtype: chosen.subtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' }), () => setName(''))
  }
  const list = (title: string, items: readonly AccountDto[]) => items.length > 0 && <section>
    <h3>{title}</h3>
    <ul>{items.map((account) => {
      const look = NEW_KINDS.find((item) => item.kind === account.accountKind && item.subtype === account.accountSubtype && item.id !== 'category')
      return <li key={account.id}>
        <button type="button" aria-expanded={editing === account.id} title={localize("名前を変える")} onClick={() => { setEditing(editing === account.id ? null : account.id); setDraft(account.name) }}>
          {look ? <IconTile icon={look.icon} tone={look.tone} /> : <CategoryIcon name={account.name} />}{localize(account.name)}
        </button>
        {editing === account.id && <form className="simple-budget-form simple-name-form" onSubmit={(event) => { event.preventDefault(); if (draft.trim() && draft.trim() !== account.name) void run(() => client.renameAccount({ householdId, accountId: account.id, name: draft.trim() }), () => setEditing(null)) }}>
          <input aria-label={localize("新しい名前")} maxLength={120} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="primary-btn" disabled={busy || !draft.trim() || draft.trim() === account.name}>{localize("保存")}</button>
        </form>}
      </li>
    })}</ul>
  </section>
  return <div className="simple-page simple-accounts">
    {list(localize("口座とカード"), accounts.filter((account) => account.accountKind === 'ASSET' || account.accountKind === 'LIABILITY'))}
    {list(localize("カテゴリー"), accounts.filter((account) => account.accountKind === 'EXPENSE' || account.accountKind === 'INCOME'))}
    <section>
      <h3>{localize("追加する")}</h3>
      <div className="simple-choices" role="group" aria-label={localize("種類")}>{NEW_KINDS.map((item) => <button key={item.id} type="button" aria-pressed={newKind === item.id} onClick={() => setNewKind(item.id)}><IconTile icon={item.icon} tone={item.tone} />{kindLabel(item.id)}</button>)}</div>
      <form className="simple-budget-form simple-name-form" onSubmit={add}>
        <input aria-label={localize("名前")} placeholder={localize("名前")} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="primary-btn" disabled={busy || !name.trim()}>{localize("追加する")}</button>
      </form>
      {failed && <p className="simple-error-text" role="alert">{localize("変更できませんでした")}</p>}
    </section>
  </div>
}
