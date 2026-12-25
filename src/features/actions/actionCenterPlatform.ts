import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import type { AttributionScopeDto } from '../../platform/types'

export interface ActionCenterRequestDto {
  readonly householdId: string
  readonly accountGroupId?: string | null
  readonly attributionScope: AttributionScopeDto
  readonly asOf: string
}

export type ActionPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type ActionKind =
  | 'IMPORT_REVIEW'
  | 'IMPORT_FAILED'
  | 'CARD_MISMATCH'
  | 'CARD_PAYMENT_DUE'
  | 'CARD_BALANCE_SHORTFALL'
  | 'CARD_MAPPING_REQUIRED'
  | 'BUDGET_OVERRUN'
  | 'GOAL_DUE'
  | 'SPENDING_ANOMALY'
  | 'RECURRING_PRICE_CHANGE'

export interface ActionItemDto {
  readonly id: string
  readonly kind: ActionKind
  readonly priority: ActionPriority
  readonly title: string
  readonly detail: string
  readonly dueOn: string | null
  readonly amountJpy: number | null
  readonly entityId: string | null
  readonly reasons: readonly string[]
}

export interface ActionCenterDto {
  readonly asOf: string
  /** Bank, cash and wallet balances in the ledger on that date. */
  readonly cashJpy: number
  readonly actions: readonly ActionItemDto[]
}

export type ActionCenterInvoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>

export function createActionCenterPlatform(invoke: ActionCenterInvoke = tauriInvoke): {
  query(request: ActionCenterRequestDto): Promise<ActionCenterDto>
} {
  return {
    query: async (request) => parseActionCenter(await invoke('action_center_query', { request })),
  }
}

export function parseActionCenter(value: unknown): ActionCenterDto {
  const item = record(value, 'action center')
  return {
    asOf: isoDate(item.asOf, 'asOf'),
    cashJpy: integer(item.cashJpy, 'cashJpy'),
    actions: array(item.actions, 'actions').map(parseAction),
  }
}

function parseAction(value: unknown): ActionItemDto {
  const item = record(value, 'action')
  const kind = oneOf(item.kind, 'kind', ['IMPORT_REVIEW', 'IMPORT_FAILED', 'CARD_MISMATCH', 'CARD_PAYMENT_DUE', 'CARD_BALANCE_SHORTFALL', 'CARD_MAPPING_REQUIRED', 'BUDGET_OVERRUN', 'GOAL_DUE', 'SPENDING_ANOMALY', 'RECURRING_PRICE_CHANGE'] as const)
  const priority = oneOf(item.priority, 'priority', ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const)
  return {
    id: text(item.id, 'id'),
    kind,
    priority,
    title: text(item.title, 'title'),
    detail: text(item.detail, 'detail'),
    dueOn: nullableDate(item.dueOn, 'dueOn'),
    amountJpy: nullableInteger(item.amountJpy, 'amountJpy', 0),
    entityId: nullableText(item.entityId, 'entityId'),
    reasons: strings(item.reasons, 'action reasons'),
  }
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError(field)
  return value as Record<string, unknown>
}
function array(value: unknown, field: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new TypeError(field)
  return value
}
function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(field)
  return value
}
function nullableText(value: unknown, field: string): string | null {
  return value === null ? null : text(value, field)
}
function isoDate(value: unknown, field: string): string {
  const result = text(value, field)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) throw new TypeError(field)
  return result
}
function nullableDate(value: unknown, field: string): string | null {
  return value === null ? null : isoDate(value, field)
}
function integer(value: unknown, field: string, minimum = Number.MIN_SAFE_INTEGER, maximum = Number.MAX_SAFE_INTEGER): number {
  if (!Number.isSafeInteger(value) || (value as number) < minimum || (value as number) > maximum) throw new TypeError(field)
  return value as number
}
function nullableInteger(value: unknown, field: string, minimum = Number.MIN_SAFE_INTEGER): number | null {
  return value === null ? null : integer(value, field, minimum)
}
function strings(value: unknown, field: string): readonly string[] {
  return array(value, field).map((item) => text(item, field))
}
function oneOf<const T extends readonly string[]>(value: unknown, field: string, allowed: T): T[number] {
  const result = text(value, field)
  if (!allowed.includes(result)) throw new TypeError(field)
  return result as T[number]
}
