// Reads the synthetic receipts the way the app does: as photos, and as a scanned PDF that the desktop code renders first.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pages = path.join(root, 'node_modules', '.cache', 'kakeflow', 'scanned-pdf-pages.json')
mkdirSync(path.dirname(pages), { recursive: true })
// Pages of an earlier run must never pass for this one.
rmSync(pages, { force: true })

const rendered = spawnSync('cargo', ['test', '--lib', 'scanned_pdf_release_check', '--', '--ignored'], {
  cwd: path.join(root, 'src-tauri'), stdio: 'inherit', env: { ...process.env, KAKEFLOW_SCANNED_PDF_PAGES: pages },
})
if (rendered.status !== 0) throw new Error('The scanned PDF could not be rendered or read by the bundled fallback engine.')

// The desktop app's own policy: OCR that only works without it does not work in the app.
const { csp } = JSON.parse(readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8')).app.security
const server = await createServer({ root, server: { host: '127.0.0.1', port: 0, hmr: false, headers: { 'Content-Security-Policy': csp } }, logLevel: 'silent' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' })
  const page = await browser.newPage()
  const { port } = server.httpServer.address()
  await page.goto(`http://127.0.0.1:${port}/ocr-regression.html?scannedPages=/${path.relative(root, pages).split(path.sep).join('/')}`)
  await page.waitForFunction(() => document.body.dataset.result, null, { timeout: 120_000 })
  for (const card of await page.$$('article')) {
    const ok = await card.getAttribute('data-result') === 'passed'
    console.log(`${ok ? 'PASS' : 'FAIL'} ${await card.$eval('h2', (node) => node.textContent)} (${await card.$eval('p', (node) => node.textContent)})`)
    if (!ok) console.log(await card.$eval('pre', (node) => node.textContent))
  }
  console.log(await page.innerText('#summary'))
  if (await page.evaluate(() => document.body.dataset.result) !== 'passed') process.exitCode = 1
} finally {
  await browser?.close()
  await server.close()
}
