import { localize } from '../../../i18n'
import type { AccountDto, PostingDecisionDto } from '../../../platform/types'

/** The one question Simple mode asks about an imported payment; the journal is shown only on request. */
export function SimpleReviewControls({ decision, accounts, name, detailed, onDecision, onToggle }: { decision: PostingDecisionDto; accounts: readonly AccountDto[]; name: string; detailed: boolean; onDecision: (decision: PostingDecisionDto) => void; onToggle: () => void }) {
  const categories = accounts.filter((account) => account.accountKind === 'EXPENSE')
  const entry = decision.entries.find((item) => categories.some((account) => account.id === item.accountId))
  return <>
    {entry && <select className="review-category" aria-label={`${name} — ${localize("カテゴリー")}`} value={entry.accountId} onChange={(event) => onDecision({ ...decision, entries: decision.entries.map((item) => item.id === entry.id ? { ...item, accountId: event.target.value } : item), classificationRuleId: undefined })}>
      {categories.map((account) => <option key={account.id} value={account.id}>{localize(account.name)}</option>)}
    </select>}
    <button type="button" className="review-detail" aria-expanded={detailed} onClick={onToggle}>{detailed ? localize("閉じる") : localize("くわしく")}</button>
  </>
}
