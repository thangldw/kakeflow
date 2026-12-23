import { normalizeHeader, rowObject, tokenizeCsv, type CsvRow } from '../csv'
import { normalizeJapaneseText, parseJapaneseAmount, parseJapaneseDate } from '../normalize'
import type { BrokerageEventCandidate, BrokerageEventLegCandidate, ImportAdapter, ParseIssue } from '../types'

/**
 * The three trade histories Rakuten Securities saves as CSV: Japanese shares, US shares and funds.
 * Only cash purchases and sales become events; margin trades and transfers of shares are left out and counted.
 */
type Market = 'JP' | 'US' | 'FUND'
const REQUIRED: Readonly<Record<Market, readonly string[]>> = {
  JP: ['約定日', '受渡日', '銘柄コード', '銘柄名', '口座区分', '取引区分', '売買区分', '数量[株]', '単価[円]', '受渡金額[円]'],
  US: ['約定日', '受渡日', 'ティッカー', '銘柄名', '口座', '取引区分', '決済通貨', '数量[株]', '単価[USドル]', '受渡金額[USドル]'],
  FUND: ['約定日', '受渡日', 'ファンド名', '口座', '取引', '数量[口]', '単価'],
}
/** The heading of the paid amount has changed with the point programme, its beginning has not. */
const FUND_SETTLEMENT = /^受渡金額/

interface Layout { readonly market: Market; readonly index: number; readonly headers: readonly string[] }

function findLayout(rows: readonly CsvRow[]): Layout | null {
  for (let index = 0; index < Math.min(rows.length, 20); index += 1) {
    const headers = rows[index].fields.map(normalizeHeader)
    const market = (Object.keys(REQUIRED) as Market[]).find((key) => REQUIRED[key].every((header) => headers.includes(header)) && (key !== 'FUND' || headers.some((header) => FUND_SETTLEMENT.test(header))))
    if (market) return { market, index, headers }
  }
  return null
}

/** Amounts may carry the points used behind them: "33,333(500)". */
const amount = (raw: string | undefined) => { const value = parseJapaneseAmount((raw ?? '').normalize('NFKC').replace(/(?<=\d)\s*[(/].*$/s, '')); return value === null ? null : Math.abs(value) }
const cents = (value: number) => Math.round(value * 100) / 100

function sideOf(market: Market, values: Readonly<Record<string, string>>): 'BUY' | 'SELL' | null {
  const words = normalizeJapaneseText([values['売買区分'], values['取引区分'], values['取引']].filter(Boolean).join(' '))
  const credit = normalizeJapaneseText(values['信用区分'] ?? '')
  if (/信用|現引|現渡|入庫|出庫/.test(words) || (credit !== '' && credit !== '-')) return null
  if (/買付|再投資|積立/.test(words)) return 'BUY'
  if (/売付|売却/.test(words) || (market === 'FUND' && /解約|買取/.test(words))) return 'SELL'
  return null
}

function legsOf(side: 'BUY' | 'SELL', currency: string, name: { instrumentCode: string; instrumentName: string }, quantity: number, gross: number, fee: number, tax: number, settlement: number): { legs: BrokerageEventLegCandidate[]; difference: number } {
  const sign = side === 'BUY' ? 1 : -1
  const legs: BrokerageEventLegCandidate[] = [
    { kind: 'SECURITY', signedAmount: sign * gross, currency, ...name, signedQuantity: sign * quantity, description: side === 'BUY' ? 'Security acquired' : 'Security disposed' },
    { kind: 'CASH', signedAmount: -sign * settlement, currency, description: 'Trade cash settlement' },
  ]
  if (fee > 0) legs.push({ kind: 'INVESTMENT_EXPENSE', signedAmount: fee, currency, description: 'Trade fees' })
  if (tax > 0) legs.push({ kind: 'INVESTMENT_TAX', signedAmount: tax, currency, description: 'Trade tax' })
  const difference = cents(legs.reduce((sum, leg) => sum + leg.signedAmount, 0))
  if (difference !== 0) legs.push({ kind: 'ADJUSTMENT', signedAmount: -difference, currency, description: 'Settlement difference' })
  return { legs, difference }
}

export const rakutenSecuritiesTradeHistoryAdapter: ImportAdapter<BrokerageEventCandidate> = {
  id: 'rakuten-securities-trade-history-v2',
  detect(input) {
    const layout = findLayout(tokenizeCsv(input.text).rows)
    return { adapterId: this.id, score: layout ? 1 : 0, reasons: [layout ? `Rakuten Securities ${layout.market} trade history` : 'Rakuten Securities trade history columns not found'] }
  },
  parse(input) {
    const csv = tokenizeCsv(input.text)
    const issues: ParseIssue[] = [...csv.issues]
    const layout = findLayout(csv.rows)
    if (!layout) return { adapterId: this.id, records: [], issues: [...issues, { code: 'RAKUTEN_TRADES_HEADER_MISSING', message: 'Rakuten Securities trade history columns were not found.', severity: 'error' }], metadata: {} }
    const { market, headers } = layout
    const records: BrokerageEventCandidate[] = []
    let skipped = 0
    for (const row of csv.rows.slice(layout.index + 1)) {
      const values = rowObject(headers, row)
      const skip = (code: string, message: string) => { skipped += 1; issues.push({ code, message, severity: 'warning', row: row.sourceRow }) }
      const side = sideOf(market, values)
      if (!side) { skip('RAKUTEN_TRADES_KIND_UNSUPPORTED', 'Only cash purchases and sales are read.'); continue }
      const currency = market === 'US' ? 'USD' : 'JPY'
      const money = (header: string) => amount(values[`${header}[${market === 'US' ? 'USドル' : '円'}]`])
      const tradeDate = parseJapaneseDate(values['約定日'])
      const quantity = amount(values[market === 'FUND' ? '数量[口]' : '数量[株]'])
      const price = amount(values['単価']) ?? money('単価')
      const instrumentName = normalizeJapaneseText(values[market === 'FUND' ? 'ファンド名' : '銘柄名'] ?? '')
      const instrumentCode = normalizeJapaneseText(values['銘柄コード'] ?? values['ティッカー'] ?? '').toUpperCase()
      if (!tradeDate || !quantity || !price || !(instrumentName || instrumentCode)) { skip('RAKUTEN_TRADES_VALUE_INVALID', 'A trade needs a date, a security, a quantity and a price.'); continue }
      // Fund prices are quoted per 10,000 units, so what was paid is the only exact amount.
      const paid = market === 'FUND' ? amount(values[headers.find((header) => FUND_SETTLEMENT.test(header))!]) : money('受渡金額')
      const fee = market === 'FUND' ? 0 : (money('手数料') ?? 0) + (money('諸費用') ?? 0)
      const tax = market === 'FUND' ? 0 : money('税金等') ?? money('税金') ?? 0
      const gross = market === 'FUND' ? paid : money('約定代金') ?? cents(quantity * price)
      const settlement = paid || (gross === null ? null : cents(side === 'BUY' ? gross + fee + tax : gross - fee - tax))
      if (!gross || !settlement || settlement < 0) { skip('RAKUTEN_TRADES_VALUE_INVALID', 'A trade needs the amount that was paid or received.'); continue }
      const built = legsOf(side, currency, { instrumentCode, instrumentName }, quantity, gross, fee, tax, settlement)
      records.push({
        kind: 'brokerage-event', lineage: row, accountHint: input.accountHint, eventType: side,
        tradeDate, settlementDate: parseJapaneseDate(values['受渡日']), instrumentCode, instrumentName,
        ...(values['市場名称'] ? { market: normalizeJapaneseText(values['市場名称']) } : {}),
        accountType: normalizeJapaneseText(values['口座区分'] ?? values['口座'] ?? ''), currency, quantity,
        unitPrice: market === 'FUND' ? price / 10_000 : price, grossAmount: gross, feeAmount: fee, taxAmount: tax, settlementAmount: settlement,
        legs: built.legs, reconciliationStatus: built.difference === 0 ? 'BALANCED' : 'ADJUSTED', reconciliationDifference: built.difference,
        affectsHouseholdExpense: false, rawTransactionType: normalizeJapaneseText([values['取引区分'], values['売買区分'], values['取引']].filter(Boolean).join(' ')),
      })
    }
    return { adapterId: this.id, records, issues, metadata: { ledgerKind: 'INVESTMENT', provider: 'RAKUTEN_SECURITIES', market, skipped, headerRow: csv.rows[layout.index].sourceRow, delimiter: csv.delimiter } }
  },
}
