# KakeFlow

Household finance for Japan that stays on your Mac. Drop in the files your bank, card, wallet or broker
gives you, or a photo of a receipt, and KakeFlow turns them into one encrypted double-entry ledger with
budgets, savings goals, loans, investments and reports.

Version 1.5.0 is the current stable desktop milestone.

<a href="https://github.com/thangldw/kakeflow/releases/tag/v1.5.0">v1.5.0 release notes</a> · <a href="https://github.com/thangldw/kakeflow/releases/download/v1.5.0/KakeFlow_1.5.0_aarch64.dmg">Download for macOS (Apple Silicon)</a> · [Documentation](docs/README.md) · [Changelog](CHANGELOG.md)

![The transactions page with invented demo data: category drawings, search and exports](docs/assets/transactions-en.jpg)

- **Local:** no account, no telemetry, no cloud copy. The database and the original files are encrypted on your device.
- **Traceable:** an imported entry keeps a link to the file and row it came from.
- **Three languages:** Japanese, English and Vietnamese, in light and dark themes.

## Contents

[Install](#install) · [First steps](#first-steps) · [What it reads](#what-it-reads) ·
[Features](#features) · [Privacy and safety](#privacy-and-safety) · [Limits](#limits) ·
[Build from source](#build-from-source) · [Repository layout](#repository-layout)

## Install

You need a Mac with Apple Silicon and macOS 12 or later.

1. Download the DMG above and check it against `SHA256SUMS.txt` on the release page.
2. Drag `KakeFlow.app` to Applications.
3. The app is ad-hoc signed and not notarized by Apple. If macOS blocks the first launch, open
   **System Settings → Privacy & Security → Open Anyway**. Do not disable Gatekeeper.

> **Upgrading from v1.3.0 or earlier:** install the current version manually once, because v1.4.0 and later
> are signed with a new updater key. Export a backup first and replace only the app, not its data. Later
> updates arrive inside the app. See the [upgrade steps](docs/releases/v1.4.0.md#install).

## First steps

1. **Create a household.** It opens in Simple mode, with five entries: Today, History, Budget, Savings and More.
2. **Add data.** Drop one or more files. KakeFlow recognises the format, finds duplicates and books the
   payments. It asks when it cannot tell, for example whether a transfer went to another account of yours.
3. **Check the result.** Undo a whole file with one click if something looks wrong, or change a category
   once and let later payments follow it.
4. **Set a monthly limit** and, if you like, a savings goal.
5. **Make a backup** in Settings and keep its passphrase somewhere safe. Nobody can recover it for you.

Full mode, chosen in More or Settings, adds the one-page overview and the detailed pages.

## What it reads

| Source | Files |
| --- | --- |
| Banks | MUFG (including BizSTATION), SMBC, Mizuho (business web), Resona, Japan Post Bank (ゆうちょ), Rakuten Bank, PayPay Bank, and other banks whose files use the same columns |
| Cards | Rakuten Card, Amazon Mastercard, SMBC Vpass, JCB (MyJCB), AEON Card, PayPay Card |
| Wallet | PayPay history |
| Securities | Rakuten Securities, SBI Securities, Monex (US stocks), holdings snapshots |
| Loans | Rakuten Bank loan history (取引履歴照会) saved as a PDF |
| Other apps | Money Forward ME (household ledger and asset trend), OFX/QFX and QIF bank files |
| Receipts | Photos and scans, read on the device with bundled PP-OCRv5 models |
| Anything else | A delimited file, after you match its columns once |

Files can also arrive from a watched folder, Gmail or Google Drive if you connect them. Banks change their
formats; a file that is not recognised can be reviewed row by row instead.

```mermaid
flowchart LR
    I["Files, receipts, connectors"] --> P["Local parsing & OCR"] --> E["Encrypted originals"] --> V["Checks: duplicates, own transfers, questions"] --> L["SQLCipher double-entry ledger"] --> R["Budgets, reports, investments"]
```

## Features

**Every day**
- What is left to spend this month, with Kake-chan the cat reacting to how it is going.
- Quick manual entry, and one search field that understands "food last month" or "over 5000".
- An overview of how much was spent against your usual month, on what, and what looks odd.

**Money that is not spending**
- Top-ups, transfers between your accounts and card bills are recognised as your own money moving.
- Loans are a debt in net assets; only the interest counts as spending.
- Refunds you are waiting for are matched when they arrive and flagged after 30 days.

**Planning**
- Category budgets with carry-over, suggested limits, and cover for an overspent category.
- Whether investing with borrowed money pays off, after loan interest.
- Savings goals with milestones, fixed costs and payment reminders.

**Assets**
- Holdings, realised gains, dividends, fees and currency conversion.
- Net assets using the value in your latest holdings file.

**Checks**
- Ledger integrity, possible duplicate charges, comparison with your real balance, and backup verification.

**Japanese paperwork**
- Estimates for the furusato nozei limit and 高額療養費 (high-cost medical care), and candidates for the
  確定申告 tax return. They are starting points to confirm, not tax advice.

**Export**
- CSV, Excel and PDF, plus an evidence file for a single transaction and a printable emergency sheet.

## Privacy and safety

- The ledger is a SQLCipher database whose key is kept in the macOS Keychain. Original files are stored encrypted.
- Receipts are read on the device and are not sent to an online service.
- The app cannot move money. It never logs in to your bank and never starts a payment.
- Network access is for update checks and for the connections you turn on yourself.
- Backups are encrypted with your passphrase, and "Verify a backup" tests one without touching live data.

Report a vulnerability privately through
[GitHub Security Advisories](https://github.com/thangldw/kakeflow/security/advisories/new). Details are in
[docs/SECURITY.md](docs/SECURITY.md).

## Limits

- Published builds are for Apple Silicon Macs only. There is no Windows, Linux or Intel download.
- There is no direct bank connection; you download the statements yourself.
- The hosted web version is retired. The PWA, an encrypted vault in the browser, can still be built and run locally,
  and its archives are not interchangeable with desktop backups.

## Build from source

Requires Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` (`.nvmrc`: 22), Rust 1.100.1 (`rust-toolchain.toml`)
and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm ci
npm run desktop:dev      # run the desktop app in development
npm run dev              # interface only, in a browser, with invented data
```

The first build downloads the PP-OCRv5 models into `public/ocr/paddleocr/` and verifies their SHA-256, so
it needs access to `paddle-model-ecology.bj.bcebos.com`.

Checks before a pull request:

```bash
npm run lint
npm test                 # includes a PWA build
npm run build
npm run test:pwa:e2e     # needs Google Chrome, or CI=1 with Playwright's Chromium
cargo test -p kakeflow-core
cd src-tauri && cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test
```

On Debian/Ubuntu the Rust checks also need `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`.
`npm run pwa:core:build` regenerates the committed WASM core and needs the `wasm32-unknown-unknown` target
and `wasm-pack`. Packaging and releases are described in [docs/OPERATIONS.md](docs/OPERATIONS.md).

## Repository layout

```
src/              React + TypeScript interface; src/ingestion holds the file readers
src-tauri/        Tauri desktop shell, database, reports and connectors (Rust)
crates/           kakeflow-core, the posting rules shared with the PWA
e2e/              Playwright tests for the PWA
relay-service/    optional local relay for family sharing and phone receipts
packaging/        OCR build recipe and update channel
scripts/          build, release and check scripts
docs/             architecture, operations, security, design and release notes
```

How the parts fit together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Contributing and license

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Use invented data in
issues and tests, never real statements. Licensed under the [Apache License 2.0](LICENSE); see [NOTICE](NOTICE).
