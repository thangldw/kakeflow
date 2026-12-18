import { afterEach, describe, expect, it } from 'vitest'
import { navigation, navigationSections, readFoldedSections, writeFoldedSections } from './navigation'

describe('sidebar groups', () => {
  afterEach(() => globalThis.localStorage?.clear())

  it('lists every page exactly once, in sidebar order', () => {
    const grouped = navigationSections.flatMap((section) => section.pages)
    expect(grouped).toEqual(navigation.map((item) => item.id))
    expect(new Set(grouped).size).toBe(grouped.length)
  })

  it('keeps Home outside the foldable groups and at most four groups', () => {
    expect(navigationSections[0]).toEqual({ label: null, pages: ['overview'] })
    expect(navigationSections.filter((section) => section.label !== null)).toHaveLength(4)
  })

  it('remembers folded groups and ignores unknown or malformed values', () => {
    expect(readFoldedSections()).toEqual([])
    writeFoldedSections(['計画'])
    expect(readFoldedSections()).toEqual(['計画'])
    globalThis.localStorage.setItem('kakeflow.navFolded', JSON.stringify(['計画', 'unknown', 3]))
    expect(readFoldedSections()).toEqual(['計画'])
    globalThis.localStorage.setItem('kakeflow.navFolded', '{')
    expect(readFoldedSections()).toEqual([])
    writeFoldedSections([])
    expect(globalThis.localStorage.getItem('kakeflow.navFolded')).toBeNull()
  })
})
