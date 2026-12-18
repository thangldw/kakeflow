import '@testing-library/jest-dom/vitest'
import { webcrypto } from 'node:crypto'
import { beforeEach } from 'vitest'
import { setDefaultUiModeForTests } from '../features/simple/uiMode'

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto })

// Most screen tests were written for the Full shell, which is what a household opened in before Simple
// became the default home. They keep Full as the default; tests of the default itself opt back in.
beforeEach(() => { setDefaultUiModeForTests('full') })
