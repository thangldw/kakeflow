import { useEffect, useState } from 'react'
import { platformClient } from '../../platform'
import type { WatchedFolderDto } from '../../platform'
import { localize } from '../../i18n'
import type { DurableFolderInboxView } from './importTypes'

export type WatchedFolders = ReturnType<typeof useWatchedFolders>

/** Folders on this computer, iCloud Drive included, that are checked for new files. */
export function useWatchedFolders({ householdId, folderInbox, setNotice }: { readonly householdId: string | null; readonly folderInbox: DurableFolderInboxView; readonly setNotice: (notice: string) => void }) {
  const [watchedFolders, setWatchedFolders] = useState<readonly WatchedFolderDto[]>([])
  const [folderBusy, setFolderBusy] = useState<string | null>(null)

  useEffect(() => {
    if (platformClient.runtime !== 'tauri' || !householdId) { setWatchedFolders([]); return }
    void platformClient.listWatchedFolders(householdId).then(setWatchedFolders).catch(() => setNotice(localize("監視フォルダーを読み込めませんでした。")))
  }, [householdId, setNotice])

  const scanForNewFiles = async (folders: readonly WatchedFolderDto[]) => {
    if (!householdId || folders.length === 0) return 0
    for (const folder of folders) {
      await platformClient.scanWatchedFolder(householdId, folder.id)
    }
    await folderInbox.refresh(true)
    return folderInbox.items.length
  }

  const addWatchedFolder = async () => {
    if (!householdId) return
    setFolderBusy('select'); setNotice('')
    try {
      const selected = await platformClient.selectWatchedFolder(householdId, localize("家計簿 Inbox"))
      if (selected) { setWatchedFolders((current) => [...current.filter((folder) => folder.id !== selected.id), selected]); await platformClient.scanWatchedFolder(householdId, selected.id); await folderInbox.refresh(true) }
    } catch { setNotice(localize("フォルダーを登録できませんでした。シンボリックリンクではないローカルフォルダーを選択してください。")) }
    finally { setFolderBusy(null) }
  }
  const connectIcloudFolder = async () => {
    if (!householdId) return
    setFolderBusy('icloud'); setNotice('')
    try {
      const selected = await platformClient.selectIcloudFolder(householdId, 'iCloud Drive Inbox')
      if (!selected) { setNotice(localize("iCloud Drive フォルダーの接続をキャンセルしました。")); return }
      setWatchedFolders((current) => [...current.filter((folder) => folder.id !== selected.id), selected])
      await platformClient.scanWatchedFolder(householdId, selected.id)
      await folderInbox.refresh(true)
      setNotice(localize("iCloud Drive の同期済みローカルフォルダーを永続 Inbox に接続しました。台帳へは自動反映しません。"))
    } catch {
      setNotice(localize("iCloud Drive フォルダーを接続できませんでした。macOS または Windows の iCloud Drive がローカルに同期済みか確認してください。"))
    } finally { setFolderBusy(null) }
  }
  const scanWatchedFolder = async (folder: WatchedFolderDto) => {
    if (!householdId) return
    setFolderBusy(folder.id); setNotice('')
    try { await scanForNewFiles([folder]); setNotice(localize("同期フォルダーを確認し、永続 Inbox を更新しました。")) }
    catch { setNotice(localize("フォルダーを安全にスキャンできませんでした。同期状態とアクセス権を確認してください。")) }
    finally { setFolderBusy(null) }
  }
  const removeWatchedFolder = async (folder: WatchedFolderDto) => {
    if (!householdId) return
    setFolderBusy(folder.id)
    try { await platformClient.removeWatchedFolder(householdId, folder.id); setWatchedFolders((current) => current.filter((item) => item.id !== folder.id)); await folderInbox.refresh() }
    catch { setNotice(localize("監視フォルダーを解除できませんでした。")) }
    finally { setFolderBusy(null) }
  }

  return { watchedFolders, folderBusy, addWatchedFolder, connectIcloudFolder, scanWatchedFolder, removeWatchedFolder }
}
