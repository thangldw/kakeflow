import type { ImportPreview } from '../../features/import/importService'
import { platformClient } from '../../platform'
import type { DurableFolderInboxView } from './importTypes'
import type { GoogleDriveInbox } from './useGoogleDriveInbox'
import type { GmailInbox } from './useGmailInbox'

export type StartTrackedImport = (item: ImportPreview, request: Parameters<typeof platformClient.startImport>[0], bytes: Uint8Array) => ReturnType<typeof platformClient.startImport>

/** Starts an import and records the outcome in the inbox the file came from, so the inbox and the ledger never disagree. */
export async function startTrackedImport({ householdId, folderInbox, refreshGoogleDriveInbox, refreshGmailInbox }: {
  readonly householdId: string | null
  readonly folderInbox: DurableFolderInboxView
  readonly refreshGoogleDriveInbox: GoogleDriveInbox['refreshGoogleDriveInbox']
  readonly refreshGmailInbox: GmailInbox['refreshGmailInbox']
}, ...[item, request, bytes]: Parameters<StartTrackedImport>): ReturnType<StartTrackedImport> {
  if (!householdId) return platformClient.startImport(request, bytes)
  if (item.gmailInboxItemId) {
    const claim = await platformClient.claimGmailInboxItems(householdId, [item.gmailInboxItemId])
    if (claim.items.length !== 1 || claim.items[0].id !== item.gmailInboxItemId) throw new Error('Gmail Inbox item was not claimed')
    let started: Awaited<ReturnType<typeof platformClient.startImport>>
    try { started = await platformClient.startImport(request, bytes) }
    catch (error) { try { await platformClient.markGmailInboxFailed(householdId, item.gmailInboxItemId, claim.leaseToken, 'IMPORT_START_FAILED'); await refreshGmailInbox(false) } catch { /* native lease recovery keeps the evidence durable */ } throw error }
    await platformClient.markGmailInboxStaged(householdId, item.gmailInboxItemId, claim.leaseToken, started.runId)
    await refreshGmailInbox(false)
    return started
  }
  if (item.driveInboxItemId) {
    const claim = await platformClient.claimGoogleDriveInboxItems(householdId, [item.driveInboxItemId])
    if (claim.items.length !== 1 || claim.items[0].id !== item.driveInboxItemId) throw new Error('Google Drive Inbox item was not claimed')
    let started: Awaited<ReturnType<typeof platformClient.startImport>>
    try {
      started = await platformClient.startImport(request, bytes)
    } catch (error) {
      try { await platformClient.markGoogleDriveInboxFailed(householdId, item.driveInboxItemId, claim.leaseToken, 'IMPORT_START_FAILED'); await refreshGoogleDriveInbox(false) } catch { /* native lease recovery keeps the generation durable */ }
      throw error
    }
    await platformClient.markGoogleDriveInboxStaged(householdId, item.driveInboxItemId, claim.leaseToken, started.runId)
    await refreshGoogleDriveInbox(false)
    return started
  }
  if (!item.folderInboxItemId) return platformClient.startImport(request, bytes)
  const claim = await platformClient.claimWatchedFileInboxItems(householdId, [item.folderInboxItemId])
  if (claim.items.length !== 1 || claim.items[0].id !== item.folderInboxItemId) throw new Error('Folder Inbox item was not claimed')
  let started: Awaited<ReturnType<typeof platformClient.startImport>>
  try {
    started = await platformClient.startImport(request, bytes)
  } catch (error) {
    try { await platformClient.markWatchedFileInboxFailed(householdId, item.folderInboxItemId, claim.leaseToken, 'IMPORT_START_FAILED'); await folderInbox.refresh() } catch { /* native lease recovery keeps the item durable */ }
    throw error
  }
  // Once the source import exists it is canonical. If this acknowledgement
  // fails, leave PROCESSING for lease recovery; never relabel the real run as
  // a failed parse. Retrying import_start is SHA-idempotent.
  await platformClient.markWatchedFileInboxStaged(householdId, item.folderInboxItemId, claim.leaseToken, started.runId)
  await folderInbox.refresh()
  return started
}
