import { localize } from '../../i18n'

/** The ledger creates every household with one member called "Primary member"; until renamed, that is the person here. */
export function memberName(displayName: string): string {
  return displayName === 'Primary member' ? localize("わたし") : displayName
}
