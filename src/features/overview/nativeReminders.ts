import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { openUrl } from '@tauri-apps/plugin-opener'

/** Shows a notification of the system. Silent when the person said no. */
export async function notify(title: string, body: string): Promise<void> {
  if (await isPermissionGranted() || await requestPermission() === 'granted') sendNotification({ title, body })
}

export const openSite = (url: string) => openUrl(url)
