import { describe, expect, it } from 'vitest'
import { translateText } from './i18n'

describe('Vietnamese text built from Japanese pieces', () => {
  it.each([
    ['2026年12月', 'tháng 12/2026'], ['2026年12月19日', '19/12/2026'], ['12月19日', '19/12'],
  ])('writes the date %s the Vietnamese way', (source, expected) => expect(translateText('vi', source)).toBe(expected))

  it('keeps words and numbers apart', () => {
    expect(translateText('vi', '44件中 25件')).toBe('44 giao dịch, đang hiện 25 mục')
    expect(translateText('vi', '0カテゴリー')).toBe('0 Danh mục')
  })

  it('starts a label with a capital and names the days of the week', () => {
    expect(translateText('vi', 'カテゴリー')).toBe('Danh mục')
    expect(['日曜', '月曜', '土曜'].map((day) => translateText('vi', day))).toEqual(['CN', 'T2', 'T7'])
  })
})
