(async () => {
  if (window.localStorage.getItem('kakeflow.locale') !== 'ja') {
    window.localStorage.setItem('kakeflow.locale', 'ja')
    window.location.reload()
    return
  }
  const invoke = window.__TAURI_INTERNALS__.invoke
  const waitFor = (read, description, timeoutMs = 8000) => new Promise((resolve, reject) => {
    const initial = read()
    if (initial) { resolve(initial); return }
    let observer
    const timer = setTimeout(() => {
      observer?.disconnect()
      const headings = Array.from(document.querySelectorAll('.topbar-context strong')).map((heading) => heading.textContent?.trim() ?? '')
      const notices = Array.from(document.querySelectorAll('.import-notice, .import-row')).map((notice) => notice.textContent?.trim() ?? '')
      reject(new Error(`Timed out waiting for ${description}; workspace headings=${JSON.stringify(headings)}; document language=${document.documentElement.lang}; notices=${JSON.stringify(notices)}`))
    }, timeoutMs)
    const check = () => {
      const value = read()
      if (!value) return
      clearTimeout(timer)
      observer.disconnect()
      resolve(value)
    }
    observer = new MutationObserver(check)
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true })
    check()
  })
  const visible = (element) => {
    const rect = element.getBoundingClientRect()
    const style = window.getComputedStyle(element)
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
  }
  let interactionCount = 0
  const workspaceHeading = () => document.querySelector('.topbar-context strong')
  const bootstrap = await invoke('app_bootstrap')
  await invoke('packaged_smoke_progress', { stage: 'bootstrap' })

  const onboarding = await waitFor(
    () => document.querySelector('[role="dialog"][aria-labelledby="onboarding-title"]'),
    'onboarding dialog',
  )
  const onboardingTitle = onboarding.querySelector('h1')?.textContent?.trim() ?? ''
  await invoke('packaged_smoke_progress', { stage: 'onboarding-visible' })
  const householdInput = onboarding.querySelector('#household-name')
  const householdForm = onboarding.querySelector('form')
  if (!(householdInput instanceof HTMLInputElement) || !(householdForm instanceof HTMLFormElement)) {
    throw new Error('Onboarding controls are unavailable')
  }
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  valueSetter?.call(householdInput, 'Packaged Smoke Household')
  householdInput.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 0))
  householdForm.requestSubmit()
  interactionCount += 1
  await invoke('packaged_smoke_progress', { stage: 'onboarding-submitted' })

  await waitFor(() => !document.querySelector('#onboarding-title'), 'onboarding completion')
  await invoke('packaged_smoke_progress', { stage: 'onboarding-complete' })
  const sidebar = await waitFor(
    () => document.querySelector('aside[aria-label="メインナビゲーション"]'),
    'main navigation',
  )
  await invoke('packaged_smoke_progress', { stage: 'navigation-visible' })
  await waitFor(
    () => Array.from(sidebar.querySelectorAll('select[aria-label="世帯を切り替える"] option')).some((option) => option.textContent?.trim() === 'Packaged Smoke Household'),
    'created household selection',
  )
  await invoke('packaged_smoke_progress', { stage: 'household-selected' })
  // Households created through onboarding start in Simple mode; this smoke walks the full navigation, so switch to the detailed view first.
  const navButtons = () => Array.from(sidebar.querySelectorAll('button.nav-item'))
  const navLabel = (button) => button.querySelector('span')?.textContent?.trim() ?? ''
  const moreButton = navButtons().find((button) => navLabel(button) === 'そのほか')
  if (moreButton instanceof HTMLButtonElement) {
    moreButton.click()
    const fullModeButton = await waitFor(
      () => Array.from(document.querySelectorAll('.simple-mode-switch-options button')).find((button) => button.textContent?.trim() === '詳細') ?? null,
      'detailed display mode switch',
    )
    fullModeButton.click()
    await waitFor(() => navButtons().some((button) => navLabel(button) === 'インポート'), 'detailed navigation')
    await invoke('packaged_smoke_progress', { stage: 'full-mode-selected' })
  }
  const navigationButtons = navButtons()
  const navigationLabels = navigationButtons.map((button) => button.querySelector('span')?.textContent?.trim() ?? '')
  const main = document.querySelector('main')
  const expectedPages = navigationLabels.map((navigationLabel) => [navigationLabel, navigationLabel])
  if (!(main instanceof HTMLElement) || !visible(main)) {
    throw new Error('Home page is not visibly rendered after onboarding')
  }
  const visitedPages = []
  for (const [navigationLabel, pageTitle] of expectedPages) {
    const button = navigationButtons.find((candidate) => candidate.querySelector('span')?.textContent?.trim() === navigationLabel)
    if (!(button instanceof HTMLButtonElement)) throw new Error(`Navigation is unavailable: ${navigationLabel}`)
    button.click()
    interactionCount += 1
    const heading = await waitFor(() => {
      const candidate = workspaceHeading()
      return candidate?.textContent?.trim() === pageTitle && visible(candidate) ? candidate : null
    }, `${navigationLabel} page`)
    const rect = main.getBoundingClientRect()
    visitedPages.push({ navigationLabel, pageTitle: heading.textContent?.trim() ?? '', activeNavigation: button.classList.contains('active'), headingVisible: visible(heading), mainWidth: Math.round(rect.width), mainHeight: Math.round(rect.height), interactiveElementCount: main.querySelectorAll('button, input, select, textarea, a[href]').length, renderedTextLength: main.innerText.trim().length })
    window.__KAKEFLOW_PACKAGED_SMOKE_EVIDENCE__ = { onboardingTitle, householdName: 'Packaged Smoke Household', navigationLabels, visitedPages: [...visitedPages], interactionCount, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight, devicePixelRatio: window.devicePixelRatio }
    await invoke('packaged_smoke_progress', { stage: `page-${visitedPages.length}-verified` })
  }

  // The detailed import page, used the way a person would: every step is a click or a chosen file, and the ledger is read back afterwards.
  const setValue = (element, value) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set?.call(element, value)
    element.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const enabledButton = (rootElement, label) => Array.from(rootElement.querySelectorAll('button')).find((button) => button.textContent?.trim() === label && !button.disabled) ?? null
  const press = async (read, description, timeoutMs) => {
    const button = await waitFor(read, description, timeoutMs)
    button.click()
    interactionCount += 1
  }
  const openPage = async (label) => {
    navButtons().find((button) => navLabel(button) === label)?.click()
    interactionCount += 1
    await waitFor(() => workspaceHeading()?.textContent?.trim() === label, `${label} page`)
  }
  const openDetailedImport = async () => {
    await openPage('インポート')
    await press(() => enabledButton(main, '一件ずつ確認して取り込む'), 'detailed import button')
    await waitFor(() => main.querySelector('.import-classic input[type="file"]'), 'detailed import page')
  }
  const addFile = (file) => {
    const input = main.querySelector('.import-classic input[type="file"]')
    const transfer = new DataTransfer()
    transfer.items.add(file)
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const fileRow = (name) => Array.from(main.querySelectorAll('.import-row')).find((row) => row.textContent?.includes(name)) ?? null
  const review = (name) => Array.from(main.querySelectorAll('.review-panel')).find((panel) => panel.querySelector('h2')?.textContent?.trim() === name) ?? null
  const chooseAccount = async (name, kind) => {
    const select = await waitFor(() => {
      const candidate = main.querySelector(`select[aria-label="${name}の${kind}"]`)
      return candidate && candidate.options.length > 1 ? candidate : null
    }, `${kind} choice for ${name}`)
    setValue(select, select.options[1].value)
  }
  const stage = async (name) => {
    await chooseAccount(name, '取込先カード口座')
    await press(() => { const row = fileRow(name); return row && enabledButton(row, '取込開始') }, `start button for ${name}`)
    await waitFor(() => review(name), `review of ${name}`, 20000)
  }
  const approveAndPost = async (name, count) => {
    const all = await waitFor(() => { const box = review(name)?.querySelector('.candidate-approval-toolbar input'); return box && !box.disabled ? box : null }, `approval of ${name}`)
    all.click()
    interactionCount += 1
    await press(() => { const panel = review(name); return panel && enabledButton(panel, '承認済みを台帳へ反映') }, `post button for ${name}`)
    await waitFor(() => !review(name) && main.textContent?.includes(`${count}件の取引を台帳へ反映しました。`), `posting of ${name}`, 20000)
  }
  const householdId = (await invoke('households_list'))[0].id
  const expectLedger = async (count, where) => {
    const page = await invoke('transactions_query', { request: { householdId, attributionScope: { kind: 'ALL' }, accountingBasis: 'ACCRUAL', calculationTargetFilter: 'ALL', page: 1, pageSize: 50 } })
    if (page.totalItems !== count) throw new Error(`${where}: expected ${count} transactions, found ${page.totalItems}`)
    return page.items
  }
  const cardStatement = (rows, total) => ['架空 太郎 様,4980-****-****-1234,三井住友カード(NL)', ...rows, `お支払い合計,,,,,${total},,,,,`, ''].join('\n')

  await openDetailedImport()
  await expectLedger(0, 'before importing')
  addFile(new File([cardStatement(['2026/06/03,架空ストア,2400,一括,,2400,,,,,日用品', '2026/06/08,架空クラウド,3150,1回払い,1,3150,,,,,'], 5550)], 'smoke-card-1.csv', { type: 'text/csv' }))
  await stage('smoke-card-1.csv')
  await approveAndPost('smoke-card-1.csv', 2)
  await expectLedger(2, 'after a card statement')
  await invoke('packaged_smoke_progress', { stage: 'import-statement-posted' })

  // An unfinished review must come back after leaving the page, and taking it back must not touch the ledger.
  addFile(new File([cardStatement(['2026/06/21,架空書店,1980,一括,,1980,,,,,書籍'], 1980)], 'smoke-card-2.csv', { type: 'text/csv' }))
  await stage('smoke-card-2.csv')
  await openPage('取引')
  await openDetailedImport()
  await waitFor(() => review('smoke-card-2.csv')?.textContent?.includes('復元済み'), 'recovered review', 20000)
  await press(() => { const panel = review('smoke-card-2.csv'); return panel && enabledButton(panel, '取り消す') }, 'take-back button')
  await waitFor(() => !review('smoke-card-2.csv') && main.textContent?.includes('未確定のインポートを取り消しました。'), 'taken-back import', 20000)
  await expectLedger(2, 'after taking an import back')
  await invoke('packaged_smoke_progress', { stage: 'import-review-recovered' })

  const receipt = document.createElement('canvas')
  receipt.width = 720
  receipt.height = 900
  const pen = receipt.getContext('2d')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, receipt.width, receipt.height)
  pen.fillStyle = '#111'
  pen.font = '40px "Hiragino Sans", "Yu Gothic", sans-serif'
  const print = (left, right, y) => {
    pen.textAlign = 'left'
    pen.fillText(left, 60, y)
    pen.textAlign = 'right'
    pen.fillText(right, 660, y)
  }
  print('架空マート', '', 100)
  print('2026年06月24日', '12:34', 190)
  print('りんご', '¥300', 320)
  print('パン', '¥450', 400)
  print('合計', '¥750', 530)
  print('現金', '¥750', 620)
  const receiptImage = await new Promise((resolve) => receipt.toBlob(resolve, 'image/png'))
  addFile(new File([receiptImage], 'smoke-receipt.png', { type: 'image/png' }))
  await press(() => { const row = fileRow('smoke-receipt.png'); return row && enabledButton(row, '画像OCR') }, 'receipt OCR button')
  await waitFor(() => review('smoke-receipt.png'), 'receipt review', 60000)
  await approveAndPost('smoke-receipt.png', 1)
  const booked = await expectLedger(3, 'after a receipt')
  if (!booked.some((row) => row.amountJpy === 750 && row.occurredOn === '2026-06-24')) throw new Error('The receipt was booked with another date or total')
  await invoke('packaged_smoke_progress', { stage: 'import-receipt-posted' })

  // A new household has no securities account, and the page reads the accounts when it opens.
  await invoke('account_create', { input: { id: crypto.randomUUID(), householdId, name: 'Smoke Securities', accountKind: 'ASSET', accountSubtype: 'SECURITIES', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' } })
  await openPage('取引')
  await openDetailedImport()
  addFile(new File(['約定日,銘柄,取引,預り,約定数量,約定単価,受渡日,受渡金額／決済損益\n2026/07/01,7203 トヨタ自動車 東証,株式現物買,特定,100,2500,2026/07/03,250000\n'], 'smoke-trades.csv', { type: 'text/csv' }))
  await chooseAccount('smoke-trades.csv', '取込先証券口座')
  await press(() => { const row = fileRow('smoke-trades.csv'); return row && enabledButton(row, '証券取引に保存') }, 'trade import button')
  await waitFor(() => main.textContent?.includes('1件の証券取引を保存しました。'), 'saved trades', 20000)
  await expectLedger(3, 'after securities trades')
  await invoke('packaged_smoke_progress', { stage: 'import-trades-saved' })

  const visualEvidence = {
    onboardingTitle,
    householdName: 'Packaged Smoke Household',
    navigationLabels,
    visitedPages,
    interactionCount,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
  }
  window.__KAKEFLOW_PACKAGED_SMOKE_EVIDENCE__ = visualEvidence
  await invoke('packaged_smoke_complete', {
    bootstrap: {
      ...bootstrap,
      visualEvidence,
    },
  })
})().catch(async (error) => {
  const evidence = window.__KAKEFLOW_PACKAGED_SMOKE_EVIDENCE__
  const detail = evidence ? `; evidence=${JSON.stringify(evidence)}` : ''
  const message = `${error instanceof Error ? error.message : String(error)}${detail}`
  console.error('packaged smoke failed', error)
  try {
    await window.__TAURI_INTERNALS__.invoke('packaged_smoke_progress', { stage: 'failed' })
    await window.__TAURI_INTERNALS__.invoke('packaged_smoke_failure', { message })
  } catch (reportError) {
    console.error('packaged smoke failure could not be reported', reportError)
  }
})
