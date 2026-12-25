import { useState } from 'react'
import { X } from 'lucide-react'
import { platformClient } from '../platform'
import type { HouseholdDto } from '../platform'
import { Logo } from '../Logo'
import { localize } from '../i18n'

export function Onboarding({ onCreated, onCancel }: { onCreated: (household: HouseholdDto) => void; onCancel?: () => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError(localize("世帯名を入力してください。"))
      return
    }
    setBusy(true)
    setError('')
    try {
      const id = globalThis.crypto.randomUUID()
      onCreated(platformClient.runtime === 'web' ? { id, name: trimmed, baseCurrency: 'JPY', createdAt: new Date().toISOString() } : await platformClient.createHousehold({ id, name: trimmed }))
    } catch {
      setError(localize("世帯を作成できませんでした。もう一度お試しください。"))
    } finally {
      setBusy(false)
    }
  }

  return <div className="onboarding-backdrop"><section className="onboarding-card" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">{onCancel && <button className="icon-btn onboarding-close" aria-label={localize("閉じる")} onClick={onCancel}><X size={18} /></button>}<div className="brand-mark"><Logo /></div><p>{localize("KakeFlowへようこそ")}</p><h1 id="onboarding-title">{localize("家計簿をはじめましょう")}</h1><span>{localize("データはこの端末で暗号化して保存されます。")}</span><form onSubmit={(event) => void submit(event)}><label htmlFor="household-name">{localize("世帯名")}</label><input id="household-name" autoFocus maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder={localize("例：田中家")} />{error && <small role="alert">{error}</small>}<button className="primary-btn" disabled={busy}>{busy ? localize("作成中…") : localize("安全な家計簿を作成")}</button></form></section></div>
}
