import { describe, expect, it } from 'vitest'
import { detectImportAdapter } from '../index'
import { rakutenSecuritiesTradeHistoryAdapter as trades } from './rakutenSecuritiesTradeHistory'

const JP = '"約定日","受渡日","銘柄コード","銘柄名","市場名称","口座区分","取引区分","売買区分","信用区分","弁済期限","数量［株］","単価［円］","手数料［円］","税金等［円］","諸費用［円］","税区分","受渡金額［円］"'
const US = '"約定日","受渡日","ティッカー","銘柄名","口座","取引区分","売買区分","決済通貨","数量［株］","単価［USドル］","約定代金［USドル］","為替レート","手数料［USドル］","税金［USドル］","受渡金額［USドル］","受渡金額［円］"'
const FUND = '"約定日","受渡日","ファンド名","分配金","口座","取引","買付方法","数量［口］","単価","経費","為替レート","受付金額[現地通貨]","受渡金額/(ポイント利用)[円]","決済通貨"'
const balanced = (legs: readonly { signedAmount: number }[]) => Math.abs(legs.reduce((sum, leg) => sum + leg.signedAmount, 0)) < 1e-6

describe('Rakuten Securities trade history', () => {
  it('reads Japanese shares and leaves margin trades and transfers out', () => {
    const text = [JP, '"2026/7/1","2026/7/3","1234","テスト工業","東証","特定","現物","買付","-","-","100","1,500.0","55","5","0","源徴あり","150,060"',
      '"2026/7/8","2026/7/10","1234","テスト工業","東証","特定","現物","売付","-","-","50","1,600.0","0","0","0","源徴あり","80,000"',
      '"2026/7/9","2026/7/11","1234","テスト工業","東証","特定","信用新規","買建","制度","6ヶ月","100","1,500.0","0","0","0","-","0"',
      '"2026/7/9","2026/7/11","1234","テスト工業","-","特定","入庫","入庫","-","-","10","0","0","0","0","-","0"'].join('\n')
    expect(detectImportAdapter({ text })?.adapter.id).toBe('rakuten-securities-trade-history-v2')
    const parsed = trades.parse({ text })
    expect(parsed.records.map((row) => [row.eventType, row.instrumentCode, row.quantity, row.settlementAmount, row.reconciliationStatus])).toEqual([['BUY', '1234', 100, 150060, 'BALANCED'], ['SELL', '1234', 50, 80000, 'BALANCED']])
    expect(parsed.metadata.skipped).toBe(2)
    expect(parsed.issues.every((issue) => issue.severity === 'warning')).toBe(true)
  })
  it('keeps US shares in dollars, also when they were paid in yen', () => {
    const parsed = trades.parse({ text: [US, '"2026/7/1","2026/7/3","TEST","TEST CORP","NISA成長投資枠","現物","買付","円","3","10.10","30.30","150.00","0.15","0.01","-","4,569"'].join('\n') })
    expect(parsed.records[0]).toMatchObject({ currency: 'USD', grossAmount: 30.3, settlementAmount: 30.46 })
    expect(balanced(parsed.records[0].legs)).toBe(true)
  })
  it('takes what was paid for a fund, points included in the cell', () => {
    const parsed = trades.parse({ text: [FUND, '"2026/7/1","2026/7/4","テスト全世界株式","再投資型","NISA","買付","積立","12,000","25,000","0","-","-","30,000(500)","円"', '"2026/8/1","2026/8/4","テスト全世界株式","再投資型","NISA","解約","-","6,000","26,000","0","-","-","15,600","円"'].join('\n') })
    expect(parsed.records.map((row) => [row.eventType, row.quantity, row.unitPrice, row.settlementAmount])).toEqual([['BUY', 12000, 2.5, 30000], ['SELL', 6000, 2.6, 15600]])
  })
})
