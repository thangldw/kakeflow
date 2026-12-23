import { describe, expect, it } from 'vitest'
import { parseLedgerSearch, storedSearchText } from './ledgerSearch'

const parse = (raw: string) => parseLedgerSearch(raw, '2026-12')
const plain = { month: null, min: null, max: null }

describe('parseLedgerSearch', () => {
  it('leaves an ordinary search alone', () => {
    for (const raw of ['セブン-イレブン', '109シネマズ', '月島 もんじゃ', 'từ điển', 'MaxValu 24']) expect(parse(raw)).toEqual({ text: raw, ...plain })
  })

  it('reads months in the three languages', () => {
    for (const raw of ['ăn uống tháng trước', 'last month ăn uống', '先月の ăn uống']) expect(parse(raw)).toMatchObject({ text: 'ăn uống', month: '2026-11' })
    expect(parse('先月の食費')).toMatchObject({ text: '食費', month: '2026-11' })
    expect(parse('食費 2025年3月')).toMatchObject({ text: '食費', month: '2025-03' })
    expect(parse('tháng 10')).toMatchObject({ text: '', month: '2026-10' })
    expect(parse('tháng 12/2025 taxi')).toMatchObject({ text: 'taxi', month: '2025-12' })
    expect(parseLedgerSearch('tháng trước', '2026-01').month).toBe('2025-12')
    expect(parseLedgerSearch('10月', '2026-03').month).toBe('2025-10')
  })

  it('does not open a future month', () => {
    expect(parse('2027年3月')).toEqual({ text: '2027年3月', ...plain })
  })

  it('reads amounts, on either side of the word', () => {
    expect(parse('スーパー 5,000円以上')).toMatchObject({ text: 'スーパー', min: 5000, max: null })
    expect(parse('1000円未満')).toMatchObject({ text: '', max: 999 })
    expect(parse('ăn uống trên 5.000 tháng này')).toMatchObject({ text: 'ăn uống', min: 5001, month: '2026-12' })
    expect(parse('under 800 yen coffee')).toMatchObject({ text: 'coffee', max: 799 })
  })
})

describe('storedSearchText', () => {
  it('turns a category name as shown into the stored one', () => {
    const shown = (name: string) => name === '食費' ? 'Ăn uống' : name
    expect(storedSearchText('ăn uống', [{ name: '食費' }], shown)).toBe('食費')
    expect(storedSearchText('マルエツ', [{ name: '食費' }], shown)).toBe('マルエツ')
    expect(storedSearchText('', [{ name: '食費' }], shown)).toBe('')
  })
})
