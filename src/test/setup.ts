import '@testing-library/jest-dom/vitest'
import { webcrypto } from 'node:crypto'
import { beforeEach } from 'vitest'
import { setDefaultUiModeForTests } from '../features/simple/uiMode'

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto })

// Most screen tests were written for the Full shell, which is what a household opened in before Simple
// became the default home. They keep Full as the default; tests of the default itself opt back in.
beforeEach(() => { setDefaultUiModeForTests('full') })

// jsdom evaluates min-width media queries against a 1024px window, which would put every test in the desktop top
// bar. Screen tests were written for the vertical sidebar, so that stays the default; the top bar is tested by
// stubbing window.matchMedia (see App.test.tsx).
const jsdomMatchMedia = globalThis.window?.matchMedia
if (typeof jsdomMatchMedia === 'function') {
  window.matchMedia = ((query: string) => {
    const list = jsdomMatchMedia.call(window, query)
    return query.includes('min-width: 981px') ? { ...list, matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false } : list
  }) as typeof window.matchMedia
}
