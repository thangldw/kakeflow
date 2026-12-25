import type { ConfigurationDestinationDto } from '../platform/types'

const CONNECTOR_DESTINATION_ID: Readonly<Record<ConfigurationDestinationDto, string>> = {
  GOOGLE_DRIVE_SETTINGS: 'connector-settings-google-drive',
  GMAIL_SETTINGS: 'connector-settings-gmail',
  WATCHED_FOLDER_SETTINGS: 'connector-settings-watched-folder',
  IMPORT_INBOX: 'connector-import-inbox',
}

export function revealConnectorDestination(destination: ConfigurationDestinationDto): void {
  const target = document.getElementById(CONNECTOR_DESTINATION_ID[destination])
  if (!target) return
  for (let node = target.parentElement; node; node = node.parentElement) if (node instanceof HTMLDetailsElement) node.open = true
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const heading = target.matches('h1, h2, h3') ? target : target.querySelector<HTMLElement>('h1, h2, h3')
  heading?.focus({ preventScroll: true })
}
