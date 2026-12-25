import { useCallback, useEffect, useState } from 'react'
import { CreditCard } from 'lucide-react'
import { cardSettlements } from '../data'
import { platformClient } from '../platform'
import type { AccountDto, CardSettlementBalanceCoverageDto, CardSettlementBankMappingDto, CardSettlementDto } from '../platform'
import { PaidBillsOffer } from '../features/card-bills/PaidBillsOffer'
import { localize } from '../i18n'
import { currentTokyoDate } from './period'
import { PageHeader } from './PageHeader'
import { yen } from './yen'

export function CardsPage({ cards, householdId, accounts, revision, onChanged, month }: { cards: readonly CardSettlementDto[]; householdId: string | null; accounts: readonly AccountDto[]; revision: number; onChanged: () => void; month: string }) {
  const desktop = platformClient.runtime === 'tauri'
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [mappings, setMappings] = useState<readonly CardSettlementBankMappingDto[]>([])
  const [coverage, setCoverage] = useState<CardSettlementBalanceCoverageDto | null>(null)
  const [mappingDrafts, setMappingDrafts] = useState<Record<string, string>>({})
  const [dueDateDrafts, setDueDateDrafts] = useState<Record<string, string>>({})
  const [unlinkConfirmId, setUnlinkConfirmId] = useState<string | null>(null)
  const cardAccounts = accounts.filter((account) => account.accountKind === 'LIABILITY' && account.accountSubtype === 'CREDIT_CARD')
  const bankAccounts = accounts.filter((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'BANK')
  useEffect(() => { setDueDateDrafts(Object.fromEntries(cards.map((card) => [card.id, card.paymentDueOn ?? '']))) }, [cards])
  const reloadSettlementPlan = useCallback(async () => {
    if (!householdId || !desktop) return
    const [nextMappings, nextCoverage] = await Promise.all([
      platformClient.listCardSettlementBankMappings(householdId),
      platformClient.queryCardSettlementBalanceCoverage({ householdId, asOf: currentTokyoDate(), horizonDays: 45 }),
    ])
    setMappings(nextMappings)
    setCoverage(nextCoverage)
    setMappingDrafts(Object.fromEntries(nextMappings.map((mapping) => [mapping.cardAccountId, mapping.bankAccountId])))
  }, [desktop, householdId])
  useEffect(() => {
    let active = true
    if (!householdId || !desktop) { setMappings([]); setCoverage(null); return }
    void Promise.all([
      platformClient.listCardSettlementBankMappings(householdId),
      platformClient.queryCardSettlementBalanceCoverage({ householdId, asOf: currentTokyoDate(), horizonDays: 45 }),
    ]).then(([nextMappings, nextCoverage]) => {
      if (!active) return
      setMappings(nextMappings); setCoverage(nextCoverage)
      setMappingDrafts(Object.fromEntries(nextMappings.map((mapping) => [mapping.cardAccountId, mapping.bankAccountId])))
    }).catch(() => { if (active) setNotice(localize("引落口座と支払余力を読み込めませんでした。")) })
    return () => { active = false }
  }, [desktop, householdId, revision])
  const displayCards = desktop ? cards.filter((card) => (card.periodStart.slice(0, 7) <= month && card.periodEnd.slice(0, 7) >= month) || card.paymentDueOn?.slice(0, 7) === month || card.payments.some((payment) => payment.paymentOn.slice(0, 7) === month) || card.eligiblePayments.some((payment) => payment.paymentOn.slice(0, 7) === month)) : cardSettlements.map((card, index) => ({
    id: `demo-${index}`, cardAccountId: `demo-${index}`, cardName: card.name, maskedIdentifier: card.mask,
    periodStart: '2026-07-01', periodEnd: '2026-07-31', paymentDueOn: card.dueDate,
    statementAmountJpy: card.statement, detailAmountJpy: card.statement, lineCount: card.name.includes('Rakuten') ? 15 : 14,
    paymentId: card.bankDebit ? `demo-payment-${index}` : null, bankTransactionId: null,
    paymentAmountJpy: card.bankDebit ?? null, paymentOn: null, matchScoreBps: card.bankDebit ? 10000 : null,
    reconciliationStatus: card.status === 'reconciled' ? 'FULLY_RECONCILED' as const : 'UNMATCHED' as const,
    paidAmountJpy: card.bankDebit ?? 0, outstandingAmountJpy: Math.max(card.statement - (card.bankDebit ?? 0), 0), overpaidAmountJpy: Math.max((card.bankDebit ?? 0) - card.statement, 0),
    payments: card.bankDebit ? [{ paymentId: `demo-payment-${index}`, bankTransactionId: `demo-bank-${index}`, paymentAmountJpy: card.bankDebit, paymentOn: card.dueDate, matchScoreBps: 10000 }] : [], eligiblePayments: [],
  }))
  const confirm = async (card: CardSettlementDto, paymentId: string) => {
    if (!householdId) return
    setBusyId(paymentId); setNotice('')
    try { await platformClient.confirmCardPaymentLink(householdId, card.id, paymentId); await reloadSettlementPlan(); onChanged(); setNotice(localize("選択した口座引落を請求に紐付けました。仕訳や支払いは変更していません。")) }
    catch { setNotice(localize("照合を確定できませんでした。金額とカード口座を確認してください。")) }
    finally { setBusyId(null) }
  }
  const unlink = async (card: CardSettlementDto, paymentId: string) => {
    if (!householdId) return
    if (unlinkConfirmId !== paymentId) { setUnlinkConfirmId(paymentId); setNotice(localize("解除すると請求の照合合計を再計算します。もう一度押して確定してください。")); return }
    setBusyId(paymentId); setNotice('')
    try {
      await platformClient.unlinkCardPaymentLink(householdId, card.id, paymentId)
      setUnlinkConfirmId(null); await reloadSettlementPlan(); onChanged()
      setNotice(localize("誤って紐付けた口座引落を解除しました。銀行取引と仕訳は変更していません。"))
    } catch { setNotice(localize("紐付けを解除できませんでした。最新の照合状態を確認してください。")) }
    finally { setBusyId(null) }
  }
  const saveMapping = async (cardAccountId: string) => {
    if (!householdId || !mappingDrafts[cardAccountId]) return
    setBusyId(cardAccountId); setNotice('')
    try {
      await platformClient.upsertCardSettlementBankMapping({ householdId, cardAccountId, bankAccountId: mappingDrafts[cardAccountId] })
      await reloadSettlementPlan(); onChanged(); setNotice(localize("明示したカード引落口座を保存しました。"))
    } catch { setNotice(localize("カード引落口座を保存できませんでした。")) }
    finally { setBusyId(null) }
  }
  const removeMapping = async (cardAccountId: string) => {
    if (!householdId) return
    setBusyId(cardAccountId); setNotice('')
    try {
      await platformClient.deleteCardSettlementBankMapping({ householdId, cardAccountId })
      await reloadSettlementPlan(); onChanged(); setNotice(localize("カード引落口座の設定を解除しました。"))
    } catch { setNotice(localize("カード引落口座の設定を解除できませんでした。")) }
    finally { setBusyId(null) }
  }
  const saveDueDate = async (statementId: string, paymentDueOn: string | null) => {
    if (!householdId) return
    setBusyId(`due:${statementId}`); setNotice('')
    try {
      const updated = await platformClient.updateCardStatementDueDate({ householdId, statementId, paymentDueOn })
      setDueDateDrafts((current) => ({ ...current, [statementId]: updated.paymentDueOn ?? '' }))
      await reloadSettlementPlan(); onChanged()
      setNotice(paymentDueOn == null ? localize("ユーザー登録の支払期日を解除しました。予測から除外されます。") : localize("ユーザー確認済みの支払期日を保存し、支払余力と予測を更新しました。"))
    } catch { setNotice(localize("支払期日を保存できませんでした。明細期間以降の正しい日付を入力してください。")) }
    finally { setBusyId(null) }
  }
  const coverageLabel = (status: 'COVERED' | 'SHORTFALL' | 'OVERDUE') => status === 'COVERED' ? localize("支払可能") : status === 'SHORTFALL' ? localize("残高不足") : localize("期限超過")
  type CardPresentationStatus = CardSettlementDto['reconciliationStatus'] | 'PAYMENT_PENDING'
  const reconciliationPresentation: Record<CardPresentationStatus, { readonly label: string; readonly tone: string }> = {
    UNMATCHED: { label: localize("⚠ 未照合"), tone: 'pending' }, PAYMENT_PENDING: { label: localize("◐ 支払待ち"), tone: 'possible' }, POSSIBLE_MATCH: { label: localize("◐ 照合候補あり"), tone: 'candidate' },
    FULLY_RECONCILED: { label: localize("✓ 全額照合"), tone: 'reconciled' }, PARTIALLY_RECONCILED: { label: localize("◐ 一部支払済み"), tone: 'possible' },
    OVERPAID: { label: localize("⚠ 過払い"), tone: 'overpaid' }, UNDERPAID: { label: localize("⚠ 支払不足"), tone: 'underpaid' },
    MANUAL_OVERRIDE: { label: localize("✓ 手動確認済み"), tone: 'manual' },
  }
  const presentationStatus = (card: CardSettlementDto): CardPresentationStatus => card.reconciliationStatus === 'UNMATCHED' && card.paymentDueOn != null && card.paymentDueOn >= currentTokyoDate() ? 'PAYMENT_PENDING' : card.reconciliationStatus
  return <>
    <PageHeader eyebrow={localize("カード管理")} title={localize("カード引落・支払余力")} description={localize("請求照合に加え、明示した銀行口座で今後のカード引落を支払えるか確認します。")}>
    </PageHeader>
    {desktop && <aside className="card-coverage-disclosure"><strong>{localize("引落口座はユーザーが明示した設定だけを使用し、取引名から推測しません。")}</strong><span>{localize("残高と予測は「集計対象外」を含むすべての確定済み仕訳を反映します。この画面は確認専用で、振込・カード支払いは実行しません。")}</span></aside>}
    {notice && <div className="import-notice" role="status">{notice}</div>}
    {desktop && <section className="panel card-bank-mappings" aria-label={localize("カード引落口座設定")}><div className="panel-head"><div><h2>{localize("カードごとの引落銀行口座")}</h2><p>{mappings.length}/{cardAccounts.length}{localize("枚を明示設定済み")}</p></div><CreditCard size={19} /></div><div className="card-mapping-list">{cardAccounts.map((card) => { const mapped = mappings.some((mapping) => mapping.cardAccountId === card.id); return <div key={card.id}><span><strong>{card.name}</strong><small>{mapped ? localize("明示設定済み") : localize("未設定・銀行口座を推測しません")}</small></span><select id={`card-bank-${card.id}`} aria-label={localize(`${card.name}の引落銀行口座`)} value={mappingDrafts[card.id] ?? ''} onChange={(event) => setMappingDrafts((current) => ({ ...current, [card.id]: event.target.value }))}><option value="">{localize("銀行口座を選択")}</option>{bankAccounts.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}</select><button className="secondary-btn" disabled={busyId === card.id || !mappingDrafts[card.id]} onClick={() => void saveMapping(card.id)}>{busyId === card.id ? localize("保存中…") : localize("保存")}</button>{mapped && <button className="text-btn" disabled={busyId === card.id} onClick={() => void removeMapping(card.id)}>{localize("解除")}</button>}</div> })}{cardAccounts.length === 0 && <p className="empty-state">{localize("クレジットカード口座を登録すると引落銀行口座を設定できます。")}</p>}</div></section>}
    {desktop && coverage && <section className="card-coverage-section" aria-label={localize("カード支払余力")}><div className="card-coverage-heading"><div><h2>{localize("支払余力")}</h2><p>{coverage.asOf} {localize("現在 →")} {coverage.horizonThrough}（{coverage.horizonDays}{localize("日）")}</p></div><small>{localize("残高基準: 全確定仕訳")}</small></div>{coverage.banks.map((bank) => <article className={`panel bank-coverage-card${bank.maxShortfallJpy > 0 ? ' has-shortfall' : ''}`} key={bank.bankAccountId}><header><div><strong>{bank.bankAccountName}</strong><span>{localize("現在残高")} {yen(bank.balanceAsOfJpy)}</span></div><div><small>{localize("引落後の見込み")}</small><b>{yen(bank.projectedEndingBalanceJpy)}</b></div></header><div className="coverage-statement-list">{bank.statements.map((statement) => <div key={statement.statementId}><span><strong>{statement.cardAccountName}</strong><small>{localize("支払期日")} {statement.paymentDueOn} {localize("・ 未払")} {yen(statement.outstandingAmountJpy)}</small></span><span><small>{localize("累積見込残高")}</small><b>{yen(statement.projectedBankBalanceJpy)}</b></span><em className={`coverage-status ${statement.status.toLowerCase()}`}>{coverageLabel(statement.status)}</em></div>)}{bank.statements.length === 0 && <p className="empty-state">{localize("期間内の未払請求はありません。")}</p>}</div>{bank.maxShortfallJpy > 0 && <footer>{localize("最大不足額")} <strong>{yen(bank.maxShortfallJpy)}</strong></footer>}</article>)}{coverage.banks.length === 0 && <p className="empty-state">{localize("明示された引落口座に、期日付きの未払請求はありません。")}</p>}{coverage.unmappedStatements.length > 0 && <aside className="unmapped-statements" role="status"><div><strong>{localize("引落口座が未設定の請求")}</strong><span>{localize("銀行口座は推測せず、支払余力の計算にも含めません。")}</span></div>{coverage.unmappedStatements.map((statement) => <div key={statement.statementId}><span><strong>{statement.cardAccountName}</strong><small>{localize("支払期日")} {statement.paymentDueOn}</small></span><b>{yen(statement.outstandingAmountJpy)}</b><em className={statement.status === 'OVERDUE' ? 'overdue' : ''}>{statement.status === 'OVERDUE' ? localize("期限超過") : localize("未設定")}</em></div>)}</aside>}{coverage.missingDueStatements.length > 0 && <aside className="unmapped-statements missing-due-statements" role="status"><div><strong>{localize("支払期日が未登録の請求")}</strong><span>{localize("支払期日がないため予測から除外しています。明細で確認した日付だけを登録してください。")}</span></div>{coverage.missingDueStatements.map((statement) => <div key={statement.statementId}><span><strong>{statement.cardAccountName}</strong><small>{statement.mappingConfigured ? localize("引落口座は設定済み") : localize("引落口座も未設定")}</small></span><b>{yen(statement.outstandingAmountJpy)}</b><label className="due-date-editor compact"><span>{localize("ユーザー確認日")}</span><input aria-label={localize(`${statement.cardAccountName}の未登録支払期日`)} type="date" value={dueDateDrafts[statement.statementId] ?? ''} onChange={(event) => setDueDateDrafts((current) => ({ ...current, [statement.statementId]: event.target.value }))} /><button className="secondary-btn" disabled={!dueDateDrafts[statement.statementId] || busyId === `due:${statement.statementId}`} onClick={() => void saveDueDate(statement.statementId, dueDateDrafts[statement.statementId])}>{busyId === `due:${statement.statementId}` ? localize("保存中…") : localize("保存")}</button></label></div>)}</aside>}</section>}
    <div className="section-divider"><span>{localize("請求・口座引落の照合")}</span></div>
    {desktop && householdId && <PaidBillsOffer key={householdId} householdId={householdId} client={platformClient} settlements={cards} onChanged={() => { void reloadSettlementPlan(); onChanged() }} />}
    <section className="cards-page-grid">{displayCards.map((card) => <article className="panel card-detail" aria-labelledby={`card-statement-${card.id}`} key={card.id}>
      <header className="card-statement-identity"><div><h2 id={`card-statement-${card.id}`}>{card.cardName}</h2><code>{card.maskedIdentifier ?? localize("番号未設定")}</code></div><p>{card.periodStart} – {card.periodEnd} ・ {card.lineCount}{localize("件")}{card.paymentDueOn ? localize(` ・ 支払期日 ${card.paymentDueOn}`) : ''}</p></header>
      <div className="card-detail-head"><div><span>{localize("請求額")}</span><strong>{yen(card.statementAmountJpy)}</strong></div><b className={reconciliationPresentation[presentationStatus(card)].tone}>{reconciliationPresentation[presentationStatus(card)].label}</b></div>
      <dl className="card-settlement-totals"><div><dt>{localize("支払済み")}</dt><dd>{yen(card.paidAmountJpy)}</dd></div><div><dt>{localize("未払い")}</dt><dd>{yen(card.outstandingAmountJpy)}</dd></div><div><dt>{localize("過払い")}</dt><dd>{yen(card.overpaidAmountJpy)}</dd></div></dl>
      <div className="card-payment-history"><h3>{localize("紐付け済みの口座引落")}</h3>{card.payments.map((payment) => <div className="card-payment-row confirmed" key={payment.paymentId}><span><strong>{payment.paymentOn}</strong><small>{localize("銀行取引")} {payment.bankTransactionId}</small></span><b>{yen(payment.paymentAmountJpy)}</b><em>{localize("確認済み")}</em><button className={unlinkConfirmId === payment.paymentId ? 'secondary-btn card-unlink-confirm' : 'text-btn'} disabled={busyId === payment.paymentId} onClick={() => void unlink(card, payment.paymentId)}>{busyId === payment.paymentId ? localize("解除中…") : unlinkConfirmId === payment.paymentId ? localize("解除を確定") : localize("紐付けを解除")}</button></div>)}{card.payments.length === 0 && <p className="empty-state">{localize("紐付け済みの口座引落はありません。")}</p>}</div>
      {card.eligiblePayments.length > 0 && <div className="card-payment-candidates"><h3>{localize("照合候補")}</h3><p>{localize("候補ごとに金額と日付を確認してください。自動確定や支払い処理は行いません。")}</p>{card.eligiblePayments.map((payment) => <div className="card-payment-row" key={payment.paymentId}><span><strong>{payment.paymentOn}</strong><small>{payment.matchScoreBps == null ? localize("一致度未算出") : localize(`一致度 ${Math.round(payment.matchScoreBps / 100)}%`)} {localize("・ 銀行取引")} {payment.bankTransactionId}</small></span><b>{yen(payment.paymentAmountJpy)}</b><button className="secondary-btn" disabled={busyId === payment.paymentId} onClick={() => void confirm(card, payment.paymentId)}>{busyId === payment.paymentId ? localize("確定中…") : localize("この引落を確認して紐付け")}</button></div>)}</div>}
      <dl className="card-statement-meta"><div><dt>{localize("期間")}</dt><dd>{card.periodStart} – {card.periodEnd}</dd></div><div><dt>{localize("利用明細")}</dt><dd>{card.lineCount}{localize("件")}</dd></div><div><dt>{localize("支払期日")}</dt><dd>{card.paymentDueOn ?? localize("未登録")} <small>{localize("ユーザー確認値")}</small></dd></div></dl>
      {desktop && <><div className="due-date-editor"><label><span>{localize("支払期日を登録・訂正")}</span><input id={`card-due-${card.id}`} aria-label={localize(`${card.cardName}の支払期日`)} type="date" min={card.periodEnd} value={dueDateDrafts[card.id] ?? ''} onChange={(event) => setDueDateDrafts((current) => ({ ...current, [card.id]: event.target.value }))} /></label><button className="secondary-btn" disabled={!dueDateDrafts[card.id] || busyId === `due:${card.id}`} onClick={() => void saveDueDate(card.id, dueDateDrafts[card.id])}>{busyId === `due:${card.id}` ? localize("保存中…") : localize("保存")}</button>{card.paymentDueOn && <button className="text-btn" disabled={busyId === `due:${card.id}`} onClick={() => void saveDueDate(card.id, null)}>{localize("解除")}</button>}<small>{localize("発行会社から自動推測せず、確認した日付だけを使用します。")}</small></div><footer className="card-detail-actions" aria-label={localize(`${card.cardName}のカード操作`)}><button type="button" onClick={() => document.getElementById(`card-bank-${card.cardAccountId}`)?.focus()}>{localize("引落口座を変更…")}</button><button type="button" onClick={() => document.getElementById(`card-due-${card.id}`)?.focus()}>{localize("支払日を上書き…")}</button><button type="button" disabled={card.payments.length === 0 || busyId === card.payments[0]?.paymentId} onClick={() => { const payment = card.payments[0]; if (payment) void unlink(card, payment.paymentId) }}>{unlinkConfirmId === card.payments[0]?.paymentId ? localize("照合解除を確定") : localize("照合を解除…")}</button></footer></>}
    </article>)}{desktop && displayCards.length === 0 && <p className="empty-state">{localize("カードCSVを取り込むと、ここに請求と照合状況が表示されます。")}</p>}</section>
  </>
}
