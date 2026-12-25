import { useCallback, useEffect, useRef, useState } from 'react'
import { previewImportFiles } from '../../features/import/importService'
import type { ImportPreview } from '../../features/import/importService'
import { attachGoogleDriveInboxIdentity, googleDriveInboxFileIsImmutable, isGoogleDriveInboxPreviewable, retainActiveGoogleDrivePreviews } from '../../features/import/googleDriveInbox'
import { googleDriveSyncEventPlatform } from '../../features/import/googleDriveSyncEventPlatform'
import { platformClient } from '../../platform'
import type { GoogleDriveInboxItemDto } from '../../platform'
import { localize } from '../../i18n'
import type { SetState } from './importTypes'

export type GoogleDriveInbox = ReturnType<typeof useGoogleDriveInbox>

/** Files synced from Google Drive: previews each stored generation once, and only if it is still the one that was listed. */
export function useGoogleDriveInbox({ householdId, setPreviews, setNotice }: { readonly householdId: string | null; readonly setPreviews: SetState<ImportPreview[]>; readonly setNotice: (notice: string) => void }) {
  const [driveInboxItems, setDriveInboxItems] = useState<readonly GoogleDriveInboxItemDto[]>([])
  const [driveInboxBusy, setDriveInboxBusy] = useState(false)
  const hydratedDriveItemsRef = useRef(new Set<string>())

  useEffect(() => {
    setDriveInboxItems([])
    hydratedDriveItemsRef.current.clear()
  }, [householdId])

  const refreshGoogleDriveInbox = useCallback(async (hydrate = true) => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setDriveInboxItems([]); return }
    setDriveInboxBusy(true)
    try {
      const items = await platformClient.listGoogleDriveInbox(householdId, undefined, undefined, 200)
      setDriveInboxItems(items)
      setPreviews((current) => retainActiveGoogleDrivePreviews(current, items))
      if (!hydrate) return
      const previewable = items.filter((item) => isGoogleDriveInboxPreviewable(item) && !hydratedDriveItemsRef.current.has(item.id)).slice(0, 20)
      for (const expected of previewable) {
        hydratedDriveItemsRef.current.add(expected.id)
        try {
          const loaded = await platformClient.readGoogleDriveInboxFile(householdId, expected.id)
          if (!googleDriveInboxFileIsImmutable(expected, loaded.item, loaded.fileBytes.length)) throw new Error('Google Drive generation changed during preview')
          const bytes = new Uint8Array(loaded.fileBytes)
          const lastModified = loaded.item.remoteModifiedAt ? Date.parse(loaded.item.remoteModifiedAt) : Date.now()
          const file = new File([bytes], loaded.item.fileName, { type: loaded.item.mediaType, lastModified })
          const parsed = (await previewImportFiles([file]))[0]
          if (!parsed || parsed.id !== loaded.item.contentSha256) throw new Error('Google Drive content hash mismatch')
          const preview = attachGoogleDriveInboxIdentity(parsed, loaded.item)
          setPreviews((current) => [...current.filter((candidate) => candidate.driveInboxItemId !== expected.id), preview])
        } catch {
          hydratedDriveItemsRef.current.delete(expected.id)
          setNotice(localize(`Google Drive の「${expected.fileName}」を安全にプレビューできませんでした。同期後に再試行してください。`))
        }
      }
    } catch {
      setNotice(localize("Google Drive Inbox を読み込めませんでした。接続状態を確認してください。"))
    } finally {
      setDriveInboxBusy(false)
    }
  }, [householdId, setPreviews, setNotice])

  const retryGoogleDriveInboxItem = async (itemId: string) => {
    if (!householdId) return
    setDriveInboxBusy(true)
    try {
      await platformClient.retryGoogleDriveInboxItem(householdId, itemId)
      hydratedDriveItemsRef.current.delete(itemId)
      await refreshGoogleDriveInbox(true)
    } catch { setNotice(localize("Google Drive のファイルを再試行できませんでした。")) }
    finally { setDriveInboxBusy(false) }
  }

  const ignoreGoogleDriveInboxItem = async (itemId: string) => {
    if (!householdId) return
    setDriveInboxBusy(true)
    try {
      await platformClient.ignoreGoogleDriveInboxItem(householdId, itemId)
      hydratedDriveItemsRef.current.add(itemId)
      setPreviews((current) => current.filter((preview) => preview.driveInboxItemId !== itemId))
      await refreshGoogleDriveInbox(false)
    } catch { setNotice(localize("Google Drive のファイルを無視できませんでした。")) }
    finally { setDriveInboxBusy(false) }
  }

  const repreviewGoogleDriveInboxItem = async (itemId: string) => {
    hydratedDriveItemsRef.current.delete(itemId)
    await refreshGoogleDriveInbox(true)
  }

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) return
    void refreshGoogleDriveInbox(true)
  }, [householdId, refreshGoogleDriveInbox])

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) return
    let disposed = false
    let unlisten: (() => void) | undefined
    void googleDriveSyncEventPlatform.subscribe((event) => {
      if (!disposed && event.householdId === householdId) void refreshGoogleDriveInbox(true)
    }).then((stop) => { if (disposed) stop(); else unlisten = stop }).catch(() => undefined)
    return () => { disposed = true; unlisten?.() }
  }, [householdId, refreshGoogleDriveInbox])

  return { driveInboxItems, driveInboxBusy, refreshGoogleDriveInbox, retryGoogleDriveInboxItem, ignoreGoogleDriveInboxItem, repreviewGoogleDriveInboxItem }
}
