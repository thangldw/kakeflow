import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  aeonCardAdapter, amazonMastercardAdapter, jcbMyJcbAdapter, payPayCardAdapter, rakutenEnaviAdapter, smbcVpassAdapter, yuchoDirectAdapter,
} from '../../ingestion'
import { checkStatementTotals, statementTotalSummary, withStatementTotalIssues } from './statementTotalCheck'

const fixture = (name: string) => readFileSync(`src/ingestion/fixtures/${name}`, 'utf8')
const smbc = fixture('smbc-vpass-statement.synthetic.csv')
const aeon = fixture('aeon-card-statement.screen-derived.synthetic.csv')
const jcb = fixture('jcb-myjcb-statement.synthetic.csv')
const paypay = fixture('paypay-card-statement.community-derived.synthetic.csv')

describe('statement total reconciliation', () => {
  it.each([
    ['SMBC Vpass', () => smbcVpassAdapter.parse({ text: smbc })],
    ['AEON', () => aeonCardAdapter.parse({ text: aeon })],
    ['MyJCB', () => jcbMyJcbAdapter.parse({ text: jcb })],
  ])('matches the printed total of the %s fixture', (_, parse) => {
    const parsed = parse()
    expect(checkStatementTotals(parsed)).toEqual([expect.objectContaining({ status: 'MATCHED', printedTotal: 5050, detailTotal: 5050, detailCount: 3, difference: 0 })])
    expect(withStatementTotalIssues(parsed).some((issue) => issue.code === 'STATEMENT_TOTAL_MISMATCH')).toBe(false)
    expect(statementTotalSummary(checkStatementTotals(parsed)[0])).toBe('請求額 5,050円と明細合計 3件が一致しました。')
  })

  it('blocks a Vpass statement whose printed total disagrees and states every amount once', () => {
    const parsed = smbcVpassAdapter.parse({ text: smbc.replace('お支払い合計,,,,,5050', 'お支払い合計,,,,,5550') })
    expect(checkStatementTotals(parsed)).toEqual([expect.objectContaining({ status: 'MISMATCH', printedTotal: 5550, detailTotal: 5050, difference: 500 })])
    const issues = withStatementTotalIssues(parsed)
    expect(issues[0]).toMatchObject({ code: 'STATEMENT_TOTAL_MISMATCH', severity: 'error' })
    expect(issues[0].message).toContain('請求額 5,550円、明細合計 5,050円・3件、差額 500円')
    expect(issues[0].message).toContain('抜けている行がある可能性')
    expect(issues.map((issue) => issue.code)).not.toContain('VPASS_TOTAL_MISMATCH')
    expect(parsed.issues.map((issue) => issue.code)).toContain('VPASS_TOTAL_MISMATCH')
  })

  it('reports surplus lines when an AEON row is duplicated', () => {
    const duplicated = aeon.replace('2026/06/03,"架空ストア, 東京",2400,1回払い,2400,本人,日用品', '2026/06/03,"架空ストア, 東京",2400,1回払い,2400,本人,日用品\n2026/06/04,架空ストア,300,1回払い,300,本人,日用品')
    const issues = withStatementTotalIssues(aeonCardAdapter.parse({ text: duplicated }))
    expect(issues[0].message).toContain('差額 300円')
    expect(issues[0].message).toContain('余分な行')
    expect(issues.map((issue) => issue.code)).not.toContain('AEON_TOTAL_MISMATCH')
  })

  it('treats a last-row Amazon total as printed even though the adapter only warns', () => {
    const text = '架空 太郎,****1234,Amazon Mastercard\n2026/06/01,STORE,1000,1回払い\n2026/06/02,STORE,500,1回払い\n,,1800'
    const parsed = amazonMastercardAdapter.parse({ text })
    expect(parsed.issues).toContainEqual(expect.objectContaining({ code: 'AMAZON_TOTAL_MISMATCH', severity: 'warning' }))
    expect(withStatementTotalIssues(parsed)[0]).toMatchObject({ code: 'STATEMENT_TOTAL_MISMATCH', severity: 'error' })
  })

  it('says when a format carries no printed total instead of claiming a match', () => {
    const parsed = payPayCardAdapter.parse({ text: paypay })
    const [check] = checkStatementTotals(parsed)
    expect(check).toMatchObject({ status: 'NO_PRINTED_TOTAL', printedTotal: null, detailTotal: 5550, difference: null })
    expect(statementTotalSummary(check)).toContain('この形式には請求額の記載がないため、明細合計 5,550円（3件）を照合できません。')
    const rakuten = rakutenEnaviAdapter.parse({ text: '利用日,利用店名・商品名,利用者,支払方法,利用金額,手数料/利息,支払総額,7月支払金額\n2026/06/01,STORE,本人,1回払い,1200,0,1200,1200' })
    expect(checkStatementTotals(rakuten)).toEqual([expect.objectContaining({ status: 'NO_PRINTED_TOTAL' })])
    const jcbWithoutTotal = jcbMyJcbAdapter.parse({ text: jcb.replace(/\n,お支払い合計[^\n]*/, '') })
    expect(checkStatementTotals(jcbWithoutTotal)).toEqual([expect.objectContaining({ status: 'NO_PRINTED_TOTAL', detailTotal: 5050 })])
  })

  it('leaves non-card imports untouched', () => {
    const parsed = yuchoDirectAdapter.parse({ text: '' })
    expect(checkStatementTotals(parsed)).toEqual([])
    expect(withStatementTotalIssues(parsed)).toEqual(parsed.issues)
  })
})
