import { useEffect, useState } from 'react'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import { Bell, Clock3, Repeat2, WalletCards } from 'lucide-react'
import { deleteRecurringSeriesPreference, listRecurringSeriesPreferences, queryFinancialIntelligence, upsertRecurringSeriesPreference } from '../features/financial-intelligence/platform'
import type { FinancialIntelligenceDto, RecurringDecision, RecurringSeriesPreferenceDto } from '../features/financial-intelligence/platform'
import { queryFixedCostReview } from '../features/fixed-costs/platform'
import type { FixedCostReviewDto } from '../features/fixed-costs/platform'
import { FixedCostReviewView } from '../features/fixed-costs/FixedCostReviewView'
import { platformClient } from '../platform'
import type { AttributionScopeDto } from '../platform'
import { localize } from '../i18n'
import { periodFromMonth } from './period'
import { yen } from './yen'
import { PageHeader } from './PageHeader'

export function FinancialIntelligencePanel({ householdId, accountGroupId, attributionScope, month, revision, preferenceRevision, openTransactions, onDecisionChanged }: { householdId: string | null; accountGroupId: string | null; attributionScope: AttributionScopeDto; month: string; revision: number; preferenceRevision: number; openTransactions: () => void; onDecisionChanged: () => void }) {
  const [intelligence, setIntelligence] = useState<FinancialIntelligenceDto | null>(null)
  const [preferences, setPreferences] = useState<readonly RecurringSeriesPreferenceDto[] | null>(null)
  const [notice, setNotice] = useState('')
  const [decisionNotice, setDecisionNotice] = useState('')
  const [busyPayee, setBusyPayee] = useState<string | null>(null)
  useEffect(() => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    let active = true
    const asOf = periodFromMonth(month).toDate
    setIntelligence(null)
    setPreferences(null)
    setNotice('')
    void Promise.allSettled([
      queryFinancialIntelligence(tauriInvoke, { householdId, accountGroupId, attributionScope, asOf }),
      listRecurringSeriesPreferences(tauriInvoke, householdId),
    ]).then(([intelligenceResult, preferenceResult]) => {
      if (!active) return
      if (intelligenceResult.status === 'fulfilled') setIntelligence(intelligenceResult.value)
      if (preferenceResult.status === 'fulfilled') setPreferences(preferenceResult.value)
      const messages: string[] = []
      if (intelligenceResult.status === 'rejected') messages.push(localize("定期支出と異常支出を分析できませんでした。"))
      if (preferenceResult.status === 'rejected') messages.push(localize("確認状態を読み込めないため、変更操作は一時停止しています。"))
      setNotice(messages.join(' '))
    })
    return () => { active = false }
  }, [accountGroupId, attributionScope, householdId, month, preferenceRevision, revision])
  const changeDecision = async (normalizedPayee: string, decision: RecurringDecision | 'RESTORE') => {
    if (!householdId || preferences === null) return
    const preference = preferences.find((item) => item.normalizedPayee === normalizedPayee)
    if (decision === 'RESTORE' && !preference) return
    setBusyPayee(normalizedPayee); setDecisionNotice('')
    try {
      if (decision === 'RESTORE') await deleteRecurringSeriesPreference(tauriInvoke, { householdId, normalizedPayee, expectedVersion: preference!.version })
      else await upsertRecurringSeriesPreference(tauriInvoke, { householdId, normalizedPayee, decision, expectedVersion: preference?.version ?? null })
      setDecisionNotice(decision === 'CONFIRMED' ? localize("定期支出として確認しました。関連する分析を更新しています。") : decision === 'IGNORED' ? localize("対象外にしました。関連する分析を更新しています。") : localize("自動検出へ戻しました。関連する分析を更新しています。"))
      onDecisionChanged()
    } catch {
      setDecisionNotice(localize("確認状態を更新できませんでした。表示中の状態は変更していません。再読み込み後にもう一度お試しください。"))
    } finally { setBusyPayee(null) }
  }
  if (notice && !intelligence) return <section className="panel"><p className="empty-state">{notice}</p></section>
  if (!intelligence) return <section className="panel"><p className="empty-state">{localize("家計履歴を分析しています…")}</p></section>
  const cadenceLabel = { WEEKLY: localize("毎週"), BIWEEKLY: localize("隔週"), MONTHLY: localize("毎月"), QUARTERLY: localize("四半期"), ANNUAL: localize("毎年") } as const
  const allRecurringItems = [...intelligence.recurringItems, ...intelligence.ignoredRecurringItems]
  const statusLabel = { AUTO_DETECTED: localize("自動検出"), CONFIRMED: localize("確認済み"), IGNORED: localize("対象外") } as const
  return <><section className="intelligence-grid"><article className="panel recurring-panel"><div className="panel-head"><div><h2>{localize("定期支出・サブスクリプション")}</h2><p>{intelligence.historyFrom} {localize("以降の計算対象の確定取引から推定（集計対象外を除く）")}</p></div><Repeat2 size={19} /></div>{notice && <p className="recurring-decision-notice" role="status">{notice}</p>}{decisionNotice && <p className="recurring-decision-notice" role="status">{decisionNotice}</p>}{allRecurringItems.length === 0 ? <p className="empty-state">{localize("十分な反復履歴はまだありません。")}</p> : allRecurringItems.map((item) => { const preference = preferences?.find((candidate) => candidate.normalizedPayee === item.normalizedPayee); const requiresPreference = item.decisionStatus !== 'AUTO_DETECTED'; const disabled = busyPayee !== null || preferences === null || (requiresPreference && !preference); return <div className={`recurring-row recurring-${item.decisionStatus.toLowerCase()}`} key={item.normalizedPayee}><div><span className={`recurring-status recurring-status-${item.decisionStatus.toLowerCase()}`}>{statusLabel[item.decisionStatus]}</span><strong>{item.displayPayee}</strong><span>{cadenceLabel[item.cadence]} ・ {item.occurrenceCount}{localize("回 ・ 信頼度")} {Math.round(item.confidenceBps / 100)}%</span></div><div><small>{localize("次回見込み")}</small><strong>{item.nextExpectedOn}</strong></div><div><small>{localize("標準金額")}</small><strong>{yen(item.typicalAmountJpy)}</strong>{item.priceChangeBps != null && item.priceChangeBps !== 0 && <em>{item.priceChangeBps > 0 ? '+' : ''}{(item.priceChangeBps / 100).toFixed(1)}%</em>}</div><div className="recurring-decision-actions">{item.decisionStatus === 'AUTO_DETECTED' && <button className="mini-btn" disabled={disabled} onClick={() => void changeDecision(item.normalizedPayee, 'CONFIRMED')}>{localize("定期支出として確認")}</button>}{item.decisionStatus !== 'IGNORED' && <button className="text-btn" disabled={disabled} onClick={() => void changeDecision(item.normalizedPayee, 'IGNORED')}>{localize("対象外にする")}</button>}{item.decisionStatus === 'IGNORED' && <button className="secondary-btn" disabled={disabled} onClick={() => void changeDecision(item.normalizedPayee, 'RESTORE')}>{localize("自動検出へ戻す")}</button>}{busyPayee === item.normalizedPayee && <small>{localize("更新中…")}</small>}</div></div> })}</article><article className="panel anomaly-panel"><div className="panel-head"><div><h2>{localize("異常支出")}</h2><p>{localize("同じ支払先の計算対象の過去実績と比較")}</p></div><Bell size={19} /></div>{intelligence.anomalies.length === 0 ? <p className="empty-state">{localize("確認が必要な異常支出はありません。")}</p> : intelligence.anomalies.map((item) => <button key={item.transactionId} onClick={openTransactions}><span><strong>{item.displayPayee}</strong><small>{item.occurredOn} {localize("・ 基準")} {yen(item.baselineAmountJpy)} ({item.baselineSampleCount}{localize("件)")}</small></span><strong>{yen(item.amountJpy)}</strong><em>{localize("スコア")} {Math.round(item.scoreBps / 100)}</em></button>)}</article></section></>
}

export function FixedCostReviewPanel({ householdId, accountGroupId, attributionScope, month, revision, preferenceRevision, openTransactions }: { householdId: string | null; accountGroupId: string | null; attributionScope: AttributionScopeDto; month: string; revision: number; preferenceRevision: number; openTransactions: () => void }) {
  const [review, setReview] = useState<FixedCostReviewDto | null>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    let active = true
    setReview(null); setNotice('')
    void queryFixedCostReview(tauriInvoke, { householdId, accountGroupId, attributionScope, asOf: periodFromMonth(month).toDate })
      .then((result) => { if (active) setReview(result) })
      .catch(() => { if (active) setNotice(localize("固定費レビューを読み込めませんでした。6か月分の確定取引を確認してください。")) })
    return () => { active = false }
  }, [accountGroupId, attributionScope, householdId, month, preferenceRevision, revision])
  if (notice) return <section className="panel"><p className="empty-state">{notice}</p></section>
  if (!review) return <section className="panel report-loading"><Repeat2 size={28} /><p>{localize("完了済み6か月の固定費を比較しています…")}</p></section>
  return <FixedCostReviewView data={review} onOpenTransactions={openTransactions} />
}

export function RecurringPage({ householdId, accountGroupId, attributionScope, month, revision, openTransactions }: { householdId: string | null; accountGroupId: string | null; attributionScope: AttributionScopeDto; month: string; revision: number; openTransactions: () => void }) {
  const [preferenceRevision, setPreferenceRevision] = useState(0)
  if (platformClient.runtime === 'web') {
    const previewItems = [
      { payee: 'Netflix', cadence: localize('毎月'), amount: 1_490, next: '2026-08-12', status: localize('確認済み') },
      { payee: 'Amazon Prime', cadence: localize('毎年'), amount: 5_900, next: '2026-09-03', status: localize('自動検出') },
      { payee: '東京電力', cadence: localize('毎月'), amount: 12_840, next: '2026-08-18', status: localize('確認済み') },
    ]
    return <><PageHeader eyebrow={localize('Planning & Intelligence')} title={localize('定期取引・固定費')} description={localize('サブスクリプション、固定費、価格変化、異常支出をまとめて確認します。')}><button className="secondary-btn" onClick={openTransactions}><WalletCards size={16} /> {localize('関連取引を開く')}</button></PageHeader><section className="intelligence-grid"><article className="panel recurring-panel"><div className="panel-head"><div><h2>{localize('定期支出・サブスクリプション')}</h2><p>{localize('確定取引の反復履歴から検出')}</p></div><Repeat2 size={19} /></div>{previewItems.map((item) => <div className="recurring-row" key={item.payee}><div><span className="recurring-status recurring-status-confirmed">{item.status}</span><strong>{item.payee}</strong><span>{item.cadence} · {localize('信頼度')} 94%</span></div><div><small>{localize('次回見込み')}</small><strong>{item.next}</strong></div><div><small>{localize('標準金額')}</small><strong>{yen(item.amount)}</strong></div></div>)}</article><article className="panel anomaly-panel"><div className="panel-head"><div><h2>{localize('固定費サマリー')}</h2><p>{localize('直近3か月平均')}</p></div><Clock3 size={19} /></div><div className="gemini-result"><strong>{yen(68_430)} / {localize('月')}</strong><span>{localize('前3か月比')} +2.1% · 8{localize('件')}</span></div></article></section></>
  }
  return <>
    <PageHeader eyebrow={localize('Planning & Intelligence')} title={localize('定期取引・固定費')} description={localize('サブスクリプション、固定費、価格変化、異常支出をまとめて確認します。')}><button className="secondary-btn" onClick={openTransactions}><WalletCards size={16} /> {localize('関連取引を開く')}</button></PageHeader>
    <FinancialIntelligencePanel householdId={householdId} accountGroupId={accountGroupId} attributionScope={attributionScope} month={month} revision={revision} preferenceRevision={preferenceRevision} openTransactions={openTransactions} onDecisionChanged={() => setPreferenceRevision((value) => value + 1)} />
    <FixedCostReviewPanel householdId={householdId} accountGroupId={accountGroupId} attributionScope={attributionScope} month={month} revision={revision} preferenceRevision={preferenceRevision} openTransactions={openTransactions} />
  </>
}
