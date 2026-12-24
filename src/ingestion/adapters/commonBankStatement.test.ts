import { describe, expect, it } from 'vitest'
import { detectImportAdapter } from '../index'
import { commonBankStatementAdapter as bank } from './commonBankStatement'

const rakuten = '取引日,入出金(円),取引後残高(円),入出金先内容\n20260701,250000,300000,給与　テスト（カ\n20260702,-50000,250000,ﾗｸﾃﾝｶｰﾄﾞｻｰﾋﾞｽ\n20260703,-1000,249000,PayPay'
const smbc = '年月日,お引出し,お預入れ,お取り扱い内容,残高,メモ,ラベル\n2026/7/3,"1,000",,PAYPAY,"249,000",,\n2026/7/2,"50,000",,ﾐﾂｲｽﾐﾄﾓｶ-ﾄﾞ,"250,000",,\n2026/7/1,,"250,000",給料振込,"300,000",,'

describe('common personal bank statement', () => {
  it('reads one signed column, oldest first', () => {
    expect(detectImportAdapter({ text: rakuten })?.adapter.id).toBe('common-bank-statement-v1')
    const parsed = bank.parse({ text: rakuten })
    expect(parsed.issues).toEqual([])
    expect(parsed.metadata.institution).toBe('RAKUTEN_BANK')
    expect(parsed.records.map((row) => [row.transactionDate, row.incomingAmount, row.outgoingAmount, row.balance])).toEqual([['2026-07-01', 250000, null, 300000], ['2026-07-02', null, 50000, 250000], ['2026-07-03', null, 1000, 249000]])
    expect(parsed.records[1].description).toBe('ラクテンカードサービス')
  })
  it('reads two columns, newest first', () => {
    expect(detectImportAdapter({ text: smbc })?.adapter.id).toBe('common-bank-statement-v1')
    const parsed = bank.parse({ text: smbc })
    expect(parsed.issues).toEqual([])
    expect(parsed.metadata.institution).toBe('SMBC_BANK')
    expect(parsed.records.map((row) => [row.transactionDate, row.incomingAmount, row.outgoingAmount])).toEqual([['2026-07-03', null, 1000], ['2026-07-02', null, 50000], ['2026-07-01', 250000, null]])
  })
  it('refuses a file whose balances contradict the amounts, and ignores the closing notes', () => {
    expect(bank.parse({ text: rakuten.replaceAll('-', '') }).issues.map((issue) => issue.code)).toContain('COMMON_BANK_BALANCE_MISMATCH')
    expect(bank.parse({ text: `${rakuten}\n合計,,,` }).issues).toEqual([])
  })
  it('leaves a card statement alone', () => {
    expect(bank.detect({ text: '利用日,利用店名・商品名,利用金額\n2026/07/01,店,100' }).score).toBe(0)
  })
})
