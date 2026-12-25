import { useEffect, useState } from 'react'
import { ArrowUpRight, CircleDollarSign, Import, TrendingUp, WalletCards } from 'lucide-react'
import { previewPortfolioSnapshot } from '../data'
import type { PortfolioSnapshotDetailDto, PortfolioSnapshotSummaryDto } from '../features/investments/portfolioPlatform'
import type { BrokerageHistoryDto } from '../features/investments/brokeragePlatform'
import type { InvestmentHoldingsDto, InvestmentPerformanceDto } from '../features/investments/investmentPerformancePlatform'
import { InvestmentFxSummary } from '../features/investments/InvestmentFxSummary'
import { InvestmentPeriodReport } from '../features/investments/InvestmentPeriodReport'
import { InvestmentValuationSummary } from '../features/investments/InvestmentValuationSummary'
import { AggregateAssetHistoryView } from '../features/investments/AggregateAssetHistoryView'
import type { AggregateAssetSnapshotDto } from '../features/investments/aggregateAssetHistoryPlatform'
import type { InvestmentValuationDto } from '../features/investments/investmentMarketPlatform'
import { platformClient } from '../platform'
import { LoanCard } from '../features/loans/LoanCard'
import { PayPayCardOffer } from '../features/paypay/PayPayCardOffer'
import { securitiesPlatform } from '../features/add-data/securities'
import { localize, useI18n } from '../i18n'
import { showToast } from '../toast'
import { brokerageEventTypeLabel } from '../displayLabels'
import { aggregateAssetHistoryPlatform, brokeragePlatform, investmentMarketPlatform, investmentPerformancePlatform, portfolioPlatform } from './platforms'
import { currentTokyoPeriod, periodFromMonth } from './period'
import { PageHeader } from './PageHeader'
import { KpiCard } from './KpiCard'
import { yen } from './yen'

export function InvestmentsPage({ householdId, revision, openImport, onLedgerChanged }: { householdId: string | null; revision: number; openImport: () => void; onLedgerChanged: () => void }) {
  const { text } = useI18n()
  const browserPreview = platformClient.runtime === 'web'
  const [investmentView, setInvestmentView] = useState<'SNAPSHOT' | 'PERFORMANCE' | 'VALUATION'>('SNAPSHOT')
  const [snapshots, setSnapshots] = useState<readonly PortfolioSnapshotSummaryDto[]>(() => browserPreview ? [previewPortfolioSnapshot] : [])
  const [detail, setDetail] = useState<PortfolioSnapshotDetailDto | null>(() => browserPreview ? previewPortfolioSnapshot : null)
  const [notice, setNotice] = useState('')
  const [snapshotExportNotice, setSnapshotExportNotice] = useState('')
  const [savingSnapshotXlsx, setSavingSnapshotXlsx] = useState(false)
  const [savingSnapshotCsv, setSavingSnapshotCsv] = useState(false)
  const [savingSnapshotPdf, setSavingSnapshotPdf] = useState(false)
  const [brokerage, setBrokerage] = useState<BrokerageHistoryDto | null>(null)
  const [holdings, setHoldings] = useState<InvestmentHoldingsDto | null>(null)
  const [performance, setPerformance] = useState<InvestmentPerformanceDto | null>(null)
  const [valuation, setValuation] = useState<InvestmentValuationDto | null>(null)
  const [aggregateAssets, setAggregateAssets] = useState<readonly AggregateAssetSnapshotDto[]>([])
  const [aggregateRange, setAggregateRange] = useState<{ from: string | null; to: string | null }>({ from: null, to: null })
  const [selectedInstrumentCode, setSelectedInstrumentCode] = useState<string | null>(null)
  useEffect(() => {
    if (!householdId || browserPreview) return
    let active = true
    void portfolioPlatform.listSnapshots(householdId).then(async (items) => {
      if (!active) return
      setSnapshots(items)
      // Snapshot selection stays explicit so a newly imported file never
      // silently changes the valuation date the household is reviewing.
      setDetail(null)
    }).catch(() => { if (active) { setSnapshots([]); setDetail(null); setNotice(localize("投資データを読み込めませんでした。")) } })
    void brokeragePlatform.queryHistory({ householdId }).then((history) => { if (active) setBrokerage(history) }).catch(() => { if (active) setBrokerage(null) })
    const asOf = periodFromMonth(currentTokyoPeriod().month).toDate
    void Promise.all([investmentPerformancePlatform.queryHoldings({ householdId, asOf }), investmentPerformancePlatform.queryPerformance({ householdId })]).then(([nextHoldings, nextPerformance]) => { if (active) { setHoldings(nextHoldings); setPerformance(nextPerformance) } }).catch(() => { if (active) { setHoldings(null); setPerformance(null) } })
    void investmentMarketPlatform.queryValuation({ householdId, asOf }).then((nextValuation) => { if (active) setValuation(nextValuation) }).catch(() => { if (active) setValuation(null) })
    void aggregateAssetHistoryPlatform.listHistory({ householdId, limit: 240 }).then((items) => { if (active) setAggregateAssets(items) }).catch(() => { if (active) { setAggregateAssets([]); setNotice(localize("Money Forward総資産履歴を読み込めませんでした。")) } })
    return () => { active = false }
  }, [browserPreview, householdId, revision])
  const selectSnapshot = async (snapshotId: string) => {
    if (!householdId) return
    try { setDetail(await portfolioPlatform.getSnapshot(householdId, snapshotId)); setSnapshotExportNotice('') }
    catch { setNotice(localize("選択した資産スナップショットを読み込めませんでした。")) }
  }
  const saveSelectedSnapshotXlsx = async () => {
    if (!householdId || !detail || savingSnapshotCsv || savingSnapshotXlsx || savingSnapshotPdf) return
    setSavingSnapshotXlsx(true); setSnapshotExportNotice('')
    try {
      const saved = await portfolioPlatform.saveSnapshotXlsx({ householdId, snapshotId: detail.id })
      setSnapshotExportNotice(saved === null ? localize("資産スナップショットExcelエクスポートをキャンセルしました。") : localize(`${saved.fileName}（${saved.rowCount.toLocaleString('ja-JP')}行）を保存しました。`))
      if (saved) showToast(localize("資産スナップショットExcelを保存しました。"))
    } catch { setSnapshotExportNotice(localize("資産スナップショットExcelを書き出せませんでした。選択中のスナップショットを確認してください。")) }
    finally { setSavingSnapshotXlsx(false) }
  }
  const saveSelectedSnapshotCsv = async () => {
    if (!householdId || !detail || savingSnapshotCsv || savingSnapshotXlsx || savingSnapshotPdf) return
    setSavingSnapshotCsv(true); setSnapshotExportNotice('')
    try {
      const saved = await portfolioPlatform.saveSnapshotCsv({ householdId, snapshotId: detail.id })
      setSnapshotExportNotice(saved === null ? localize("資産スナップショットCSVエクスポートをキャンセルしました。") : localize(`${saved.fileName}（${saved.rowCount.toLocaleString('ja-JP')}行）を保存しました。`))
      if (saved) showToast(localize("資産スナップショットCSVを保存しました。"))
    } catch { setSnapshotExportNotice(localize("資産スナップショットCSVを書き出せませんでした。選択中のスナップショットを確認してください。")) }
    finally { setSavingSnapshotCsv(false) }
  }
  const saveSelectedSnapshotPdf = async () => {
    if (!householdId || !detail || savingSnapshotCsv || savingSnapshotXlsx || savingSnapshotPdf) return
    setSavingSnapshotPdf(true); setSnapshotExportNotice('')
    try {
      const saved = await portfolioPlatform.saveSnapshotPdf({ householdId, snapshotId: detail.id })
      setSnapshotExportNotice(saved === null ? localize("資産スナップショットPDFエクスポートをキャンセルしました。") : localize(`${saved.fileName}（${saved.pageCount.toLocaleString('ja-JP')}ページ）を保存しました。`))
      if (saved) showToast(localize("資産スナップショットPDFを保存しました。"))
    } catch { setSnapshotExportNotice(localize("資産スナップショットPDFを書き出せませんでした。選択中のスナップショットを確認してください。")) }
    finally { setSavingSnapshotPdf(false) }
  }
  const maxAssetClass = Math.max(1, ...(detail?.assetClasses.map((item) => item.marketValueJpy) ?? [1]))
  const applyAggregateRange = async (from: string | null, to: string | null) => {
    if (!householdId) return
    try { setAggregateAssets(await aggregateAssetHistoryPlatform.listHistory({ householdId, dateFrom: from, dateTo: to, limit: 240 })); setAggregateRange({ from, to }) }
    catch { setNotice(localize("総資産履歴の期間を読み込めませんでした。開始日と終了日を確認してください。")) }
  }
  return <><PageHeader eyebrow={localize("資産形成")} title={localize("資産・投資")} description={localize("証券会社の資産残高ファイルを、家計取引とは分離した時点スナップショットとして管理します。")}><button className="primary-btn" onClick={openImport}><Import size={17} /> {localize("残高ファイルを取り込む")}</button></PageHeader>
    {!browserPreview && householdId && <PayPayCardOffer key={`paypay-${householdId}`} householdId={householdId} client={platformClient} revision={revision} onChanged={onLedgerChanged} />}
    {!browserPreview && householdId && <LoanCard key={householdId} householdId={householdId} client={platformClient} securities={securitiesPlatform} revision={revision} onChanged={onLedgerChanged} />}
    <div className="workspace-tabs investment-tabs" role="tablist" aria-label={localize("投資表示")}><button role="tab" aria-selected={investmentView === 'SNAPSHOT'} className={investmentView === 'SNAPSHOT' ? 'active' : ''} onClick={() => setInvestmentView('SNAPSHOT')}>{localize("スナップショット")}</button><button role="tab" aria-selected={investmentView === 'PERFORMANCE'} className={investmentView === 'PERFORMANCE' ? 'active' : ''} onClick={() => setInvestmentView('PERFORMANCE')}>{localize("実現損益（FIFO）")}</button><button role="tab" aria-selected={investmentView === 'VALUATION'} className={investmentView === 'VALUATION' ? 'active' : ''} onClick={() => setInvestmentView('VALUATION')}>{localize("推移・評価")}</button><span>{localize("家計の収支とは分離されたワークスペースです")}</span></div>
    {notice && <div className="import-notice" role="status">{notice}</div>}
    {snapshotExportNotice && <div className="import-notice" role="status">{snapshotExportNotice}</div>}
    <div hidden={investmentView !== 'SNAPSHOT'}>
    {snapshots.length > 0 && <section className="panel snapshot-selector"><div><strong>{localize("表示するスナップショット")}</strong><small>{localize("最新への自動切替は行いません。評価日を明示して表示します。")}</small></div><select aria-label={localize("資産スナップショット")} value={detail?.id ?? ''} onChange={(event) => { if (event.target.value) void selectSnapshot(event.target.value) }}><option value="">{localize("スナップショットを選択")}</option>{snapshots.map((snapshot) => <option key={snapshot.id} value={snapshot.id}>{snapshot.asOf.slice(0, 10)} ・ {snapshot.accountName}</option>)}</select></section>}
    {detail ? <><section className="kpi-grid investment-kpis"><KpiCard label={localize("時価総額")} value={yen(detail.marketValueJpy)} meta={localize(`${detail.asOf.slice(0, 10)} 残高`)} icon={TrendingUp} accent="#e4edda" /><KpiCard label={localize("現金")} value={yen(detail.cashValueJpy)} meta={localize(`${detail.accountName}・残高`)} icon={CircleDollarSign} accent="#dce9e6" /><KpiCard label={localize("評価損益")} value={yen(detail.unrealizedPnlJpy ?? 0)} meta={localize("未実現・残高")} icon={ArrowUpRight} accent="#eee5cf" /><KpiCard label={localize("実現損益 2026")} value={yen(performance?.totalsByCurrency.find((total) => total.currency === 'JPY')?.realizedPnl ?? 0)} meta="FIFO・JPY" icon={WalletCards} accent="#f7e3d9" /></section>
      <section className="investment-grid"><article className="panel"><div className="panel-head"><div><h2>{localize("資産配分")}</h2><p>{localize("評価額ベース")}</p></div></div><div className="asset-allocation">{detail.assetClasses.map((item) => <div key={item.id}><span><strong>{item.name}</strong><em>{yen(item.marketValueJpy)}</em></span><div className="progress"><span style={{ width: `${item.marketValueJpy / maxAssetClass * 100}%` }} /></div></div>)}</div></article><article className="panel snapshot-history"><div className="panel-head"><div><h2>{localize("スナップショット履歴")}</h2><p>{snapshots.length}{localize("件")}</p></div></div>{snapshots.map((snapshot) => <button key={snapshot.id} className={snapshot.id === detail.id ? 'active' : ''} onClick={() => void selectSnapshot(snapshot.id)}><span>{snapshot.asOf.slice(0, 10)} ・ {snapshot.accountName}</span><strong>{yen(snapshot.marketValueJpy)}</strong></button>)}</article></section>
      <section className="panel positions-table"><div className="panel-head"><div><h2>{localize("保有商品")}</h2><p>{localize("原本の行番号まで追跡可能・銘柄を選ぶと取引履歴を表示")}</p></div><div className="snapshot-export-actions"><button className="secondary-btn" disabled={savingSnapshotCsv || savingSnapshotXlsx || savingSnapshotPdf} onClick={() => void saveSelectedSnapshotCsv()}>{savingSnapshotCsv ? localize("CSVを作成中…") : localize("選択中の残高CSVを保存")}</button><button className="secondary-btn" disabled={savingSnapshotCsv || savingSnapshotXlsx || savingSnapshotPdf} onClick={() => void saveSelectedSnapshotXlsx()}>{savingSnapshotXlsx ? localize("Excelを作成中…") : localize("選択中の残高Excelを保存")}</button><button className="secondary-btn" disabled={savingSnapshotCsv || savingSnapshotXlsx || savingSnapshotPdf} onClick={() => void saveSelectedSnapshotPdf()}>{savingSnapshotPdf ? localize("PDFを作成中…") : localize("選択中の残高PDFを保存")}</button></div></div><div className="position-row position-head"><span>{localize("銘柄")}</span><span>{localize("口座")}</span><span>{localize("数量")}</span><span>{localize("現在値")}</span><span>{localize("評価額")}</span><span>{localize("評価損益")}</span></div>{detail.positions.map((position) => <button type="button" className={`position-row position-selectable${selectedInstrumentCode === position.instrumentCode ? ' active' : ''}`} key={position.id} onClick={() => setSelectedInstrumentCode(position.instrumentCode || position.instrumentName)}><span><strong>{position.instrumentName}</strong><small>{position.instrumentCode || position.productType} {localize("・ 行")} {position.sourceRow}</small></span><span>{position.accountType}</span><span>{position.quantity?.toLocaleString('ja-JP') ?? '—'}</span><span>{position.marketPrice == null ? '—' : `${position.currency} ${position.marketPrice.toLocaleString('ja-JP')}`}</span><strong>{position.marketValueJpy == null ? '—' : yen(position.marketValueJpy)}</strong><em className={(position.unrealizedPnlJpy ?? 0) >= 0 ? 'amount-positive' : ''}>{position.unrealizedPnlJpy == null ? '—' : yen(position.unrealizedPnlJpy)}</em></button>)}</section>{selectedInstrumentCode && <section className="panel brokerage-instrument-history"><div className="panel-head"><div><h2>{selectedInstrumentCode} {localize("の取引履歴")}</h2><p>{localize("証券会社原本の約定日・受渡日を保持")}</p></div><button className="text-btn" onClick={() => setSelectedInstrumentCode(null)}>{localize("閉じる")}</button></div>{brokerage?.events.filter((event) => event.instrumentCode === selectedInstrumentCode || event.instrumentName === selectedInstrumentCode).slice(0, 20).map((event) => <div key={event.id}><span><strong>{event.rawTransactionType}</strong><small>{localize("約定")} {event.tradeDate ?? '—'} {localize("・ 受渡")} {event.settlementDate ?? '—'} {localize("・ 行")} {event.sourceRow}</small></span><b>{brokerageEventTypeLabel(event.eventType, text)}</b><em>{event.currency} {event.settlementAmount.toLocaleString('ja-JP')}</em></div>)}{!brokerage?.events.some((event) => event.instrumentCode === selectedInstrumentCode || event.instrumentName === selectedInstrumentCode) && <p className="empty-state">{localize("この銘柄に対応する取引履歴はありません。")}</p>}</section>}</> : <section className="panel investment-empty"><TrendingUp size={32} /><h2>{localize("資産スナップショットはまだありません")}</h2><p>{localize("設定で証券口座を追加し、`assetbalance(all)_*.csv` をインポートしてください。")}</p><button className="primary-btn" onClick={openImport}>{localize("インポート Inboxを開く")}</button></section>}
    {holdings && performance && performance.totalsByCurrency.length > 0 && <InvestmentFxSummary householdId={householdId} fxAsOf={holdings.asOf} revision={revision} />}
    </div>
    <div hidden={investmentView !== 'PERFORMANCE'}>
    {brokerage && brokerage.events.length > 0 && <section className="panel brokerage-history"><div className="panel-head"><div><h2>{localize("証券取引履歴")}</h2><p>{localize("売買・配当・手数料・税金・入出金（家計支出には含めません）")}</p></div><strong>{brokerage.events.length}{localize("件")}</strong></div><div className="brokerage-totals">{brokerage.totalsByCurrency.map((total) => <article key={total.currency}><span>{total.currency} {localize("純資金移動")}</span><strong>{total.netCashMovement.toLocaleString('ja-JP')}</strong><small>{localize("配当")} {total.dividendGross.toLocaleString('ja-JP')} {localize("・ 手数料")} {total.fees.toLocaleString('ja-JP')} {localize("・ 税")} {total.taxes.toLocaleString('ja-JP')}</small></article>)}</div><div className="brokerage-event-list">{brokerage.events.slice(0, 20).map((event) => <div key={event.id}><span><strong>{event.instrumentName || event.rawTransactionType}</strong><small>{event.tradeDate ?? event.settlementDate} ・ {event.accountName} {localize("・ 行")} {event.sourceRow}</small></span><b>{brokerageEventTypeLabel(event.eventType, text)}</b><em>{event.currency} {event.settlementAmount.toLocaleString('ja-JP')}</em></div>)}</div></section>}
    {holdings && (holdings.positions.length > 0 || (performance?.totalsByCurrency.length ?? 0) > 0) && <section className="panel investment-performance"><div className="panel-head"><div><h2>{localize("投資パフォーマンス")}</h2><p>{holdings.costBasisMethod} {localize("原価法・通貨ごとに集計（自動換算なし）")}</p></div><span>{holdings.asOf} {localize("現在")}</span></div>{performance && <div className="performance-currency-grid">{performance.totalsByCurrency.map((total) => <article key={total.currency}><span>{total.currency}</span><strong className={total.realizedPnl >= 0 ? 'amount-positive' : ''}>{total.realizedPnl.toLocaleString('ja-JP')} {localize("実現損益")}</strong><small>{localize("配当")} {total.dividendGross.toLocaleString('ja-JP')} {localize("・ 手数料")} {total.fees.toLocaleString('ja-JP')} {localize("・ 税")} {total.taxes.toLocaleString('ja-JP')}</small></article>)}</div>}<div className="performance-position-list">{holdings.positions.map((position) => <div key={`${position.accountId}-${position.instrumentCode}-${position.currency}`}><span><strong>{position.instrumentName}</strong><small>{position.instrumentCode} ・ {position.accountName} ・ {position.openLotCount}{localize("ロット")}</small></span><em>{position.quantity.toLocaleString('ja-JP')} {localize("株")}</em><b>{position.currency} {position.costBasis.toLocaleString('ja-JP')} {localize("原価")}</b></div>)}</div>{(holdings.uncoveredSales.length > 0 || holdings.skippedEventIds.length > 0) && <p className="performance-warning">{localize("原価未確認の売却")} {holdings.uncoveredSales.length}{localize("件・計算対象外")} {holdings.skippedEventIds.length}{localize("件。原本取引を確認してください。")}</p>}</section>}
    {(brokerage?.events.length ?? 0) > 0 && <InvestmentPeriodReport householdId={householdId} revision={revision} />}
    </div>
    <div hidden={investmentView !== 'VALUATION'}>
      <section className="panel investment-history-disclosure"><strong>{localize("スナップショット時点だけを表示")}</strong><span>{localize("点と点の間は補間しません。各値の基準日とソースを分けて確認できます。")}</span></section>
      <InvestmentValuationSummary valuation={valuation} />
      <AggregateAssetHistoryView snapshots={aggregateAssets} initialDateFrom={aggregateRange.from ?? ''} initialDateTo={aggregateRange.to ?? ''} onApplyRange={(from, to) => void applyAggregateRange(from, to)} />
    </div>
  </>
}
