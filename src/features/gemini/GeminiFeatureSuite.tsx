import { YenInput } from '../../ui/YenInput'
import { useEffect, useMemo, useState } from 'react'
import {
  Calculator,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Globe2,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import type { ImportRunCountsDto } from '../../platform'
import { localize, useI18n } from '../../i18n'

const yen = (value: number) => `${value < 0 ? '−' : ''}¥${Math.abs(Math.round(value)).toLocaleString('ja-JP')}`

export function GlobalLedgerSearch({ onSearch }: { onSearch: (query: string) => void }) {
  const { text } = useI18n()
  const [query, setQuery] = useState('')
  return <form className="global-search" role="search" onSubmit={(event) => { event.preventDefault(); if (query.trim()) onSearch(query.trim()) }}>
    <Search size={14} aria-hidden="true" />
    <input className="global-search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text('自然言語で台帳を検索…')} aria-label={text('台帳を検索')} />
    <button className="icon-btn" type="submit" aria-label={text('検索を実行')} disabled={!query.trim()}><Sparkles size={13} /></button>
  </form>
}

export function PlanningTools() {
  const [debt, setDebt] = useState(1_200_000)
  const [rate, setRate] = useState(14.5)
  const [payment, setPayment] = useState(60_000)
  const [monthlySpend, setMonthlySpend] = useState(620_000)
  const [change, setChange] = useState(-10)
  const monthlyRate = rate / 1200
  const payoffMonths = payment <= debt * monthlyRate
    ? null
    : Math.ceil(-Math.log(1 - debt * monthlyRate / payment) / Math.log(1 + monthlyRate))
  const payoffInterest = payoffMonths === null ? null : Math.max(0, payoffMonths * payment - debt)
  const projectedSpend = monthlySpend * (1 + change / 100)

  return <section className="gemini-tools-grid" aria-label={localize('家計シミュレーション')}>
    <article className="panel gemini-tool">
      <header><span><Calculator size={18} /></span><div><h2>{localize('負債返済シミュレーター')}</h2><p>{localize('残高、金利、毎月返済額から完済時期を試算します。')}</p></div></header>
      <div className="gemini-form-grid">
        <label>{localize('現在の残高')}<YenInput value={debt} onChange={setDebt} /></label>
        <label>{localize('年利（%）')}<input type="number" min="0" step="0.1" value={rate} onChange={(event) => setRate(Number(event.target.value))} /></label>
        <label>{localize('毎月返済額')}<YenInput value={payment} onChange={setPayment} /></label>
      </div>
      <div className="gemini-result">{payoffMonths === null ? <><strong>{localize('返済額を増やしてください')}</strong><span>{localize('毎月の利息を上回る返済額が必要です。')}</span></> : <><strong>{payoffMonths}{localize('か月で完済')}</strong><span>{localize('推定利息')} {yen(payoffInterest ?? 0)} · {localize('総返済額')} {yen(debt + (payoffInterest ?? 0))}</span></>}</div>
    </article>
    <article className="panel gemini-tool">
      <header><span><TrendingUp size={18} /></span><div><h2>{localize('将来支出シミュレーター')}</h2><p>{localize('現在の支出ペースを増減させ、年間インパクトを確認します。')}</p></div></header>
      <div className="gemini-form-grid">
        <label>{localize('現在の月間支出')}<YenInput value={monthlySpend} onChange={setMonthlySpend} /></label>
        <label>{localize('支出変化（%）')}<input type="number" min="-100" max="300" value={change} onChange={(event) => setChange(Number(event.target.value))} /></label>
      </div>
      <div className="gemini-result"><strong>{yen(projectedSpend)} / {localize('月')}</strong><span>{localize('年間')} {yen(projectedSpend * 12)} · {localize('現在比')} {change >= 0 ? '+' : ''}{change}%</span></div>
    </article>
  </section>
}

const currencyRates: Readonly<Record<string, { symbol: string; jpy: number }>> = {
  USD: { symbol: '$', jpy: 158.0 }, EUR: { symbol: '€', jpy: 171.5 }, GBP: { symbol: '£', jpy: 201.2 }, AUD: { symbol: 'A$', jpy: 103.4 },
}

const rateKey = (code: string) => `kakeflow.fx-reference.${code}`
function readRate(code: string): number | null {
  try { const value = Number(globalThis.localStorage?.getItem(rateKey(code))); return Number.isFinite(value) && value > 0 ? value : null } catch { return null }
}

/** Bundled rates are fixed reference values, not live market data; the user can override one per device, and the note says which is in use. */
export function SecondaryCurrencySummary({ netWorth, income, expense }: { netWorth: number; income: number; expense: number }) {
  const [currency, setCurrency] = useState('USD')
  const [custom, setCustom] = useState<number | null>(() => readRate('USD'))
  const [draft, setDraft] = useState('')
  useEffect(() => { setCustom(readRate(currency)); setDraft('') }, [currency])
  const selected = currencyRates[currency]
  const jpy = custom ?? selected.jpy
  const format = (value: number) => `${selected.symbol}${(value / jpy).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const draftRate = Number(draft)
  const draftValid = draft.trim() !== '' && Number.isFinite(draftRate) && draftRate > 0 && draftRate < 100_000
  const saveRate = () => {
    if (!draftValid) return
    try { globalThis.localStorage?.setItem(rateKey(currency), String(draftRate)) } catch { /* storage unavailable: keep it for this session */ }
    setCustom(draftRate); setDraft('')
  }
  const resetRate = () => { try { globalThis.localStorage?.removeItem(rateKey(currency)) } catch { /* ignore */ } setCustom(null); setDraft('') }
  return <section className="panel currency-strip" aria-label={localize('サブ通貨換算')}>
    <label><span><Globe2 size={14} /> {localize('サブ通貨')}</span><select value={currency} onChange={(event) => setCurrency(event.target.value)}>{Object.keys(currencyRates).map((code) => <option key={code}>{code}</option>)}</select></label>
    <div className="currency-value"><span>{localize('換算純資産')}</span><strong>{format(netWorth)}</strong></div>
    <div className="currency-value"><span>{localize('今月収入')}</span><strong>{format(income)}</strong></div>
    <div className="currency-value"><span>{localize('今月支出')}</span><strong>{format(expense)}</strong></div>
    <p className="currency-note">{custom === null ? localize('参考レート（固定値・実勢とは異なります）') : localize('参考レート（この端末で設定）')}: 1 {currency} = ¥{jpy.toFixed(custom === null ? 1 : 2)}</p>
    <form className="currency-rate-form" onSubmit={(event) => { event.preventDefault(); saveRate() }}>
      <label><span>{localize('レートを設定')} (1 {currency} = ¥)</span><input type="number" inputMode="decimal" min="0.01" step="0.01" value={draft} placeholder={jpy.toFixed(2)} onChange={(event) => setDraft(event.target.value)} /></label>
      <button type="submit" className="secondary-btn" disabled={!draftValid}>{localize('保存')}</button>
      {custom !== null && <button type="button" className="secondary-btn" onClick={resetRate}>{localize('固定値に戻す')}</button>}
    </form>
  </section>
}

export function MonthlyContextNotes({ householdId, month }: { householdId: string | null; month: string }) {
  const key = `kakeflow.monthly-context.${householdId ?? 'preview'}.${month}`
  const [note, setNote] = useState(() => globalThis.localStorage?.getItem(key) ?? '')
  const [saved, setSaved] = useState(false)
  useEffect(() => { setNote(globalThis.localStorage?.getItem(key) ?? ''); setSaved(false) }, [key])
  const save = () => { globalThis.localStorage?.setItem(key, note.trim()); setSaved(true) }
  return <section className="panel context-note">
    <div className="panel-head"><div><h2>{localize('月次コンテキストメモ')}</h2><p>{localize('突発支出や臨時収入の背景を月単位で記録します。')}</p></div><CalendarClock size={19} /></div>
    <textarea value={note} onChange={(event) => { setNote(event.target.value); setSaved(false) }} placeholder={localize('例：今月はエアコンの買い替えで一時的な支出が増加。翌月以降は通常ペースへ戻る見込み。')} />
    <footer><small>{saved ? localize('この端末に保存しました。') : localize('監査や月次レビューで参照できます。')}</small><button className="primary-btn" onClick={save}><CheckCircle2 size={15} /> {localize('メモを保存')}</button></footer>
  </section>
}

export function AuditReadinessPage({ counts, onOpenImport, onOpenTransactions }: { counts: ImportRunCountsDto | null; onOpenImport: () => void; onOpenTransactions: () => void }) {
  const preview = counts ?? { sourceDocuments: 15, sourceRecords: 1_286, pendingCandidates: 4, readyCandidates: 2, posted: 12, failed: 0 }
  const stats = useMemo(() => [
    { label: localize('原本ドキュメント'), value: preview.sourceDocuments },
    { label: localize('原本レコード'), value: preview.sourceRecords },
    { label: localize('確認待ち'), value: preview.pendingCandidates + preview.readyCandidates },
    { label: localize('転記済み'), value: preview.posted },
  ], [preview.pendingCandidates, preview.posted, preview.readyCandidates, preview.sourceDocuments, preview.sourceRecords])
  const ready = preview.failed === 0 && preview.pendingCandidates === 0
  return <>
    <div className="page-header"><div><p>{localize('Source Evidence')}</p><h1>{localize('監査・証跡')}</h1><span>{localize('原本、レビュー状態、確定台帳への来歴を一か所で確認します。')}</span></div><div className="page-actions"><button className="secondary-btn" onClick={onOpenTransactions}><FileCheck2 size={16} /> {localize('証跡付き取引')}</button><button className="primary-btn" onClick={onOpenImport}>{localize('Inboxを確認')}</button></div></div>
    <section className="audit-grid">{stats.map((stat) => <article className="audit-stat" key={stat.label}><span>{stat.label}</span><strong>{stat.value.toLocaleString('ja-JP')}</strong></article>)}</section>
    <section className="panel gemini-tool" style={{ marginTop: 16 }}><header><span>{ready ? <ShieldCheck size={18} /> : <Search size={18} />}</span><div><h2 className={ready ? 'audit-ready' : ''}>{ready ? localize('監査準備は良好です') : localize('レビューが必要です')}</h2><p>{ready ? localize('失敗した取込や未確認候補はありません。取引から原本行まで追跡できます。') : localize('未確認候補または失敗した取込を解消すると、監査可能な状態になります。')}</p></div></header></section>
  </>
}
