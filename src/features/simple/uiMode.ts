export type UiMode = 'simple' | 'full'

/** A recently saved quick-add entry, offered again as a one-tap template. */
export interface QuickAddTemplate {
  readonly kind: 'EXPENSE' | 'INCOME'
  readonly amountJpy: number
  readonly categoryId: string
  readonly payingAccountId: string
  readonly note: string
}

export interface QuickAddUsage {
  readonly categoryCounts: Readonly<Record<string, number>>
  readonly lastPayingAccountId: string | null
  /** Most recent first, distinct, at most MAX_RECENT_TEMPLATES. */
  readonly recent?: readonly QuickAddTemplate[]
}

export const MAX_RECENT_TEMPLATES = 4

const UI_MODE_STORAGE_KEY = 'kakeflow.uiMode'
const USAGE_STORAGE_KEY_PREFIX = 'kakeflow.simpleUsage.'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readUiModes(): Record<string, UiMode> {
  try {
    const value = globalThis.localStorage?.getItem(UI_MODE_STORAGE_KEY)
    if (!value) return {}
    const parsed = JSON.parse(value) as unknown
    if (!isPlainObject(parsed)) return {}
    // Object.fromEntries defines own properties, so odd keys such as "__proto__" stay plain data.
    return Object.fromEntries(Object.entries(parsed).filter(([, mode]) => mode === 'simple' || mode === 'full')) as Record<string, UiMode>
  } catch { return {} }
}

// Simple is the default home; a household opens in Full only after someone picks Full for it.
// With no household yet (first run, locked vault) there is nothing to show either way, so this stays 'full'.
export const DEFAULT_UI_MODE: UiMode = 'simple'
let defaultUiMode: UiMode = DEFAULT_UI_MODE

/** Test seam: the suite's Full-screen tests run with Full as the default (see src/test/setup.ts). */
export function setDefaultUiModeForTests(mode: UiMode): void { defaultUiMode = mode }

export function readUiMode(householdId: string | null): UiMode {
  if (householdId === null) return 'full'
  const modes = readUiModes()
  return Object.hasOwn(modes, householdId) ? modes[householdId] : defaultUiMode
}

export function writeUiMode(householdId: string, mode: UiMode): void {
  try {
    const entries = Object.entries(readUiModes()).filter(([id]) => id !== householdId)
    // Both modes are stored: before Simple became the default, 'full' was stored as no entry,
    // so an explicit entry is the only way a later default change cannot undo someone's choice.
    entries.push([householdId, mode])
    globalThis.localStorage?.setItem(UI_MODE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch { /* storage unavailable: the mode simply is not remembered */ }
}

const EMPTY_USAGE: QuickAddUsage = Object.freeze({ categoryCounts: Object.freeze({}), lastPayingAccountId: null, recent: Object.freeze([]) })

export function readQuickAddUsage(householdId: string): QuickAddUsage {
  try {
    const value = globalThis.localStorage?.getItem(`${USAGE_STORAGE_KEY_PREFIX}${householdId}`)
    if (!value) return EMPTY_USAGE
    const parsed = JSON.parse(value) as unknown
    if (!isPlainObject(parsed)) return EMPTY_USAGE
    const counts = parsed.categoryCounts
    const categoryCounts = isPlainObject(counts)
      ? Object.fromEntries(Object.entries(counts).filter(([, count]) => typeof count === 'number' && Number.isInteger(count) && count >= 0))
      : {}
    const lastPayingAccountId = typeof parsed.lastPayingAccountId === 'string' ? parsed.lastPayingAccountId : null
    return { categoryCounts: categoryCounts as Record<string, number>, lastPayingAccountId, recent: parseRecentTemplates(parsed.recent) }
  } catch { return EMPTY_USAGE }
}

function parseRecentTemplates(value: unknown): readonly QuickAddTemplate[] {
  if (!Array.isArray(value)) return []
  const templates: QuickAddTemplate[] = []
  for (const item of value) {
    if (!isPlainObject(item)) continue
    const { kind, amountJpy, categoryId, payingAccountId, note } = item
    if ((kind !== 'EXPENSE' && kind !== 'INCOME') || typeof amountJpy !== 'number' || !Number.isSafeInteger(amountJpy) || amountJpy <= 0) continue
    if (typeof categoryId !== 'string' || typeof payingAccountId !== 'string' || typeof note !== 'string') continue
    templates.push({ kind, amountJpy, categoryId, payingAccountId, note })
    if (templates.length === MAX_RECENT_TEMPLATES) break
  }
  return templates
}

const sameTemplate = (a: QuickAddTemplate, b: QuickAddTemplate) =>
  a.kind === b.kind && a.amountJpy === b.amountJpy && a.categoryId === b.categoryId && a.payingAccountId === b.payingAccountId && a.note === b.note

export function recordQuickAddUse(householdId: string, categoryId: string, payingAccountId: string, template?: QuickAddTemplate): void {
  try {
    const usage = readQuickAddUsage(householdId)
    const previous = Object.hasOwn(usage.categoryCounts, categoryId) ? usage.categoryCounts[categoryId] : 0
    const categoryCounts = Object.fromEntries([
      ...Object.entries(usage.categoryCounts).filter(([id]) => id !== categoryId),
      [categoryId, previous + 1],
    ])
    globalThis.localStorage?.setItem(
      `${USAGE_STORAGE_KEY_PREFIX}${householdId}`,
      JSON.stringify({
        categoryCounts,
        lastPayingAccountId: payingAccountId,
        recent: template ? [template, ...(usage.recent ?? []).filter((item) => !sameTemplate(item, template))].slice(0, MAX_RECENT_TEMPLATES) : usage.recent ?? [],
      }),
    )
  } catch { /* storage unavailable: usage is not remembered */ }
}
