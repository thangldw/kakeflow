import type { PageId } from '../../types'
import type { ActionItemDto, ActionKind, ActionPriority } from './forecastActionPlatform'

const priorityRank: Record<ActionPriority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }

export function orderActions(actions: readonly ActionItemDto[]): ActionItemDto[] {
  return [...actions].sort((left, right) => {
    const priority = priorityRank[left.priority] - priorityRank[right.priority]
    if (priority !== 0) return priority
    if (left.dueOn && right.dueOn) {
      const due = left.dueOn.localeCompare(right.dueOn)
      if (due !== 0) return due
    } else if (left.dueOn) return -1
    else if (right.dueOn) return 1
    return left.id.localeCompare(right.id)
  })
}

const actionPages: Record<ActionKind, PageId> = {
  IMPORT_REVIEW: 'import', IMPORT_FAILED: 'import',
  CARD_MISMATCH: 'cards', CARD_PAYMENT_DUE: 'cards', CARD_BALANCE_SHORTFALL: 'cards', CARD_MAPPING_REQUIRED: 'cards',
  BUDGET_OVERRUN: 'budgets', GOAL_DUE: 'budgets',
  SPENDING_ANOMALY: 'transactions', RECURRING_PRICE_CHANGE: 'transactions',
}

export function pageForAction(action: Pick<ActionItemDto, 'kind'>): PageId { return actionPages[action.kind] }

export function homeActionSlice(actions: readonly ActionItemDto[], limit = 3) {
  const ordered = orderActions(actions)
  const visible = ordered.slice(0, Math.max(0, limit))
  return { visible, remaining: Math.max(0, ordered.length - visible.length), total: ordered.length }
}

/** The Rust side writes titles as English sentences around a name. The name stays as it is; only the sentence is translated. */
const titlePatterns: readonly (readonly [RegExp, string])[] = [
  [/^Choose a payment bank for (.+)$/, 'の引落銀行を選ぶ'],
  [/^Add a payment due date for (.+)$/, 'の支払期日を入力'],
  [/^Upcoming (.+) payment$/, 'の引落予定'],
  [/^Reconcile (.+) statement$/, 'の請求が合いません'],
  [/^Review unusual spending at (.+)$/, 'でいつもと違う支出'],
  [/^Recurring price changed at (.+)$/, 'の料金が変わりました'],
  [/^(.+) is over budget$/, 'が予算を超えています'],
  [/^Fund (.+) for upcoming card settlements$/, 'のカード支払い分が不足'],
  [/^Savings goal due: (.+)$/, 'の目標期限'],
]

export function actionTitle(title: string, localize: (source: string) => string): string {
  for (const [pattern, suffix] of titlePatterns) {
    const name = pattern.exec(title)?.[1]
    if (name) return `${name}${localize(suffix)}`
  }
  return localize(title)
}

/**
 * One line per thing to do. While a card has no payment bank, none of its statements can be settled,
 * so choosing the bank is the only task shown for that card.
 */
export function mergeRepeatedActions(actions: readonly ActionItemDto[]): ActionItemDto[] {
  const cardOf = (action: ActionItemDto) => titlePatterns.slice(0, 4).map(([pattern]) => pattern.exec(action.title)?.[1]).find(Boolean)
  const withoutBank = new Set(actions.filter((action) => action.kind === 'CARD_MAPPING_REQUIRED').map(cardOf))
  const shown = new Set<string | undefined>()
  return orderActions(actions).filter((action) => {
    const card = cardOf(action)
    if (!card || !withoutBank.has(card)) return true
    if (action.kind !== 'CARD_MAPPING_REQUIRED' || shown.has(card)) return false
    shown.add(card)
    return true
  })
}
