import { OCR_REGRESSION_CASES, type OcrRegressionExpectation } from './features/import/ocrRegressionCases'
import { paddleOcrDocument, paddleOcrRenderedPdfPages } from './features/import/paddleOcr'
import { parseReceiptText } from './features/import/receiptText'
import { createProtectedPdfPlatform } from './features/source-viewer/protectedPdfPlatform'

const output = document.querySelector<HTMLElement>('#results')!
const summary = document.querySelector<HTMLElement>('#summary')!
/** Pages the desktop app rendered from a scanned PDF; `npm run test:ocr` makes them. */
const scannedPages = new URLSearchParams(globalThis.location.search).get('scannedPages')

let passed = 0
let total = 0

async function check(id: string, imageUrl: string, expected: OcrRegressionExpectation, read: () => Promise<{ readonly text: string; readonly confidenceBps: number }>): Promise<void> {
  total += 1
  const card = document.createElement('article')
  card.innerHTML = `<img alt="" src="${imageUrl}"><div><h2>${id}</h2><p>Running PP-OCRv5…</p><pre></pre></div>`
  output.append(card)
  const status = card.querySelector('p')!
  const details = card.querySelector('pre')!
  try {
    const result = await read()
    const parsed = parseReceiptText(result.text)
    const items = parsed.items.map((item) => item.amountJpy)
    const checks = {
      date: parsed.occurredOn === expected.occurredOn,
      total: parsed.amountJpy === expected.amountJpy,
      items: items.join() === expected.itemAmountsJpy.join(),
      tax: parsed.taxes.some((tax) => tax.taxAmountJpy === expected.taxAmountJpy),
      confidence: result.confidenceBps >= expected.minimumConfidenceBps,
    }
    const ok = Object.values(checks).every(Boolean)
    if (ok) passed += 1
    card.dataset.result = ok ? 'passed' : 'failed'
    status.textContent = ok ? `Passed · ${result.confidenceBps} bps` : 'Failed'
    details.textContent = JSON.stringify({ checks, parsed: { occurredOn: parsed.occurredOn, amountJpy: parsed.amountJpy, items, taxes: parsed.taxes }, text: result.text }, null, 2)
  } catch (error) {
    card.dataset.result = 'failed'
    status.textContent = 'Failed'
    details.textContent = error instanceof Error ? error.message : String(error)
  }
}

for (const testCase of OCR_REGRESSION_CASES) {
  await check(testCase.id, testCase.imageUrl, testCase.expected, async () => {
    const response = await fetch(testCase.imageUrl)
    return paddleOcrDocument(new Uint8Array(await response.arrayBuffer()), response.headers.get('content-type') ?? 'image/png')
  })
}

if (scannedPages) {
  // The same steps as a dropped scan: the app's own validation of the rendered pages, then one reading per page.
  const reading = createProtectedPdfPlatform(async () => (await fetch(scannedPages)).json()).renderForOcr(new Uint8Array()).then(async (attempt) => {
    if (attempt.status !== 'SUCCESS' || attempt.pages.length !== OCR_REGRESSION_CASES.length) throw new Error('The scanned PDF was not rendered page by page.')
    const document = await paddleOcrRenderedPdfPages(attempt.pages)
    return attempt.pages.map((page, index) => ({ page, text: document.text.split('\n\f\n')[index], confidenceBps: document.pages![index].confidenceBps }))
  })
  reading.catch(() => undefined)
  for (const [index, testCase] of OCR_REGRESSION_CASES.entries()) {
    await check(`scanned-pdf/${testCase.id}`, testCase.imageUrl, testCase.expected, async () => (await reading)[index])
  }
}

document.body.dataset.result = passed === total ? 'passed' : 'failed'
summary.textContent = `${passed}/${total} PP-OCRv5 regression cases passed${scannedPages ? '' : ' · scanned PDF not checked, run npm run test:ocr'}`
