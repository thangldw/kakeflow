import { localize, useI18n } from '../i18n'

export function PageHeader({ eyebrow, title, description, headingId, children }: { eyebrow: string; title: string; description: string; headingId?: string; children?: React.ReactNode }) {
  const { text } = useI18n()
  const resolvedHeadingId = headingId ?? (title === localize("インポート Inbox") ? 'connector-import-inbox' : undefined)
  return (
    <div className="page-header">
      <div><p>{text(eyebrow)}</p><h1 id={resolvedHeadingId} tabIndex={resolvedHeadingId ? -1 : undefined}>{text(title)}</h1><span>{text(description)}</span></div>
      <div className="page-actions">{children}</div>
    </div>
  )
}
