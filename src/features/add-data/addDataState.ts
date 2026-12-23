import type { ImportPreview } from '../import/importService'
import type { FileOutcome, UnsureShop } from './addData'

export type FileRow = {
  readonly id: string
  readonly householdId: string
  readonly source: ImportPreview
  readonly state: 'WAITING' | 'WORKING' | 'UNDOING' | 'UNDONE' | FileOutcome
}

/** Lives above the page, so leaving it while files are being read loses nothing. */
export interface AddDataState {
  readonly rows: readonly FileRow[]
  /** Shops already answered or skipped since the last batch. */
  readonly settled: readonly string[]
}

export const EMPTY_ADD_DATA: AddDataState = { rows: [], settled: [] }
/** The app asks this often per batch and settles for its guess beyond that. */
export const MAX_QUESTIONS = 3

export function outcomeOf(row: FileRow): FileOutcome | null {
  return typeof row.state === 'string' ? null : row.state
}

/** What is still worth asking: the dearest shops first, never more than the limit in total. */
export function openQuestions(shops: readonly UnsureShop[], settled: readonly string[]): readonly UnsureShop[] {
  const done = new Set(settled)
  return shops.filter((shop) => !done.has(shop.key)).slice(0, Math.max(0, MAX_QUESTIONS - done.size))
}
