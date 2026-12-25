import { useCallback, useEffect, useRef, useState } from 'react'
import { previewImportFiles } from '../../features/import/importService'
import type { ImportPreview } from '../../features/import/importService'
import { attachGmailInboxIdentity, gmailInboxFileIsImmutable, isGmailInboxPreviewable, retainActiveGmailPreviews } from '../../features/import/gmailInbox'
import { gmailSyncEventPlatform } from '../../features/import/gmailSyncEventPlatform'
import { platformClient } from '../../platform'
import type { GmailInboxItemDto } from '../../platform'
import { localize } from '../../i18n'
import type { SetState } from './importTypes'

export type GmailInbox = ReturnType<typeof useGmailInbox>

/** Mail synced from Gmail, previewed once per message. */
export function useGmailInbox({ householdId, setPreviews, setNotice }: { readonly householdId: string | null; readonly setPreviews: SetState<ImportPreview[]>; readonly setNotice: (notice: string) => void }) {
  const [gmailInboxItems, setGmailInboxItems] = useState<readonly GmailInboxItemDto[]>([])
  const [gmailInboxBusy, setGmailInboxBusy] = useState(false)
  const hydratedGmailItemsRef = useRef(new Set<string>())

  useEffect(() => {
    setGmailInboxItems([])
    hydratedGmailItemsRef.current.clear()
  }, [householdId])

  const refreshGmailInbox = useCallback(async (hydrate = true) => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setGmailInboxItems([]); return }
    setGmailInboxBusy(true)
    try {
      const items = await platformClient.listGmailInbox(householdId, undefined, undefined, 200)
      setGmailInboxItems(items); setPreviews((current) => retainActiveGmailPreviews(current, items))
      if (!hydrate) return
      for (const expected of items.filter((item) => isGmailInboxPreviewable(item) && !hydratedGmailItemsRef.current.has(item.id)).slice(0, 20)) {
        hydratedGmailItemsRef.current.add(expected.id)
        try {
          const loaded = await platformClient.readGmailInboxFile(householdId, expected.id)
          if (!gmailInboxFileIsImmutable(expected, loaded.item)) throw new Error('Gmail evidence changed during preview')
          const file = new File([new Uint8Array(loaded.fileBytes)], loaded.item.fileName, { type: loaded.item.mediaType, lastModified: loaded.item.internalDateMs })
          const parsed = (await previewImportFiles([file]))[0]; if (!parsed) throw new Error('Gmail preview missing')
          const preview = attachGmailInboxIdentity(parsed, loaded.item)
          setPreviews((current) => [...current.filter((candidate) => candidate.gmailInboxItemId !== expected.id), preview])
        } catch {
          hydratedGmailItemsRef.current.delete(expected.id)
          setNotice(localize(`Gmail の「${expected.fileName}」をプレビューできませんでした。同期後に再試行してください。`))
        }
      }
    } catch { setNotice(localize("Gmail Inbox を読み込めませんでした。接続状態を確認してください。")) }
    finally { setGmailInboxBusy(false) }
  }, [householdId, setPreviews, setNotice])

  const retryGmailInboxItem = async (itemId: string) => { if (!householdId) return; setGmailInboxBusy(true); try { await platformClient.retryGmailInboxItem(householdId, itemId); hydratedGmailItemsRef.current.delete(itemId); await refreshGmailInbox(true) } catch { setNotice(localize("Gmail のメールを再試行できませんでした。")) } finally { setGmailInboxBusy(false) } }
  const ignoreGmailInboxItem = async (itemId: string) => { if (!householdId) return; setGmailInboxBusy(true); try { await platformClient.ignoreGmailInboxItem(householdId, itemId); hydratedGmailItemsRef.current.add(itemId); setPreviews((current) => current.filter((preview) => preview.gmailInboxItemId !== itemId)); await refreshGmailInbox(false) } catch { setNotice(localize("Gmail のメールを無視できませんでした。")) } finally { setGmailInboxBusy(false) } }
  const repreviewGmailInboxItem = async (itemId: string) => { hydratedGmailItemsRef.current.delete(itemId); await refreshGmailInbox(true) }

  useEffect(() => { if (platformClient.runtime === 'tauri' && householdId) void refreshGmailInbox(true) }, [householdId, refreshGmailInbox])
  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) return
    let disposed = false; let unlisten: (() => void) | undefined
    void gmailSyncEventPlatform.subscribe((event) => { if (!disposed && event.householdId === householdId) void refreshGmailInbox(true) }).then((stop) => { if (disposed) stop(); else unlisten = stop }).catch(() => undefined)
    return () => { disposed = true; unlisten?.() }
  }, [householdId, refreshGmailInbox])

  return { gmailInboxItems, gmailInboxBusy, refreshGmailInbox, retryGmailInboxItem, ignoreGmailInboxItem, repreviewGmailInboxItem }
}
