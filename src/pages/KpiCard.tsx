import { TrendingUp } from 'lucide-react'
import { useI18n } from '../i18n'

/** `fill` (0–1) draws a thin share-of-income bar from real figures; omit it to draw none. */
export function KpiCard({ label, value, meta, icon: Icon, accent, fill }: { label: string; value: string; meta: string; icon: typeof TrendingUp; accent: string; fill?: number }) {
  const { text } = useI18n()
  return (
    <article className="kpi-card">
      <div className="kpi-head"><div className="kpi-icon" style={{ background: accent }}><Icon size={18} /></div><span>{text(label)}</span></div>
      <strong>{value}</strong>
      {fill !== undefined && <div className="kpi-bar" aria-hidden="true"><i style={{ width: `${Math.round(Math.min(1, Math.max(0, fill)) * 100)}%` }} /></div>}
      <div className="kpi-meta"><span>{text(meta)}</span></div>
    </article>
  )
}
