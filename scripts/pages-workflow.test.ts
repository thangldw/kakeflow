import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/pages.yml'), 'utf8')

describe('GitHub Pages retirement contract', () => {
  it('publishes only the retired-site placeholder, never the PWA build or docs', () => {
    expect(workflow).toContain('retired')
    expect(workflow).toContain('path: pages-site')
    expect(workflow).not.toContain('npm run build:pwa')
    expect(workflow).not.toContain('cp -R dist/. pages-site/app/')
  })

  it('deploys only from main with the Pages OIDC boundary', () => {
    expect(workflow).toContain('branches: [main]')
    expect(workflow).toContain('pages: write')
    expect(workflow).toContain('id-token: write')
    expect(workflow).toContain('environment:')
    expect(workflow).toContain('name: github-pages')
  })
})
