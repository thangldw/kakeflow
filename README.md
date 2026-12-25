# KakeFlow

Local-first household finance for Japan: review-first imports into an encrypted double-entry ledger, with
budgets, reports and investments. Desktop app built with Tauri 2 (Rust) and React; UI in Japanese,
English and Vietnamese.

Version 1.4.0 is the current stable desktop milestone.

<a href="https://github.com/thangldw/kakeflow/releases/tag/v1.4.0">v1.4.0 release notes</a> · <a href="https://github.com/thangldw/kakeflow/releases/download/v1.4.0/KakeFlow_1.4.0_aarch64.dmg">Download for macOS (Apple Silicon)</a> · [Documentation](docs/README.md) · [Changelog](CHANGELOG.md)

> **Upgrading from any earlier version, including v1.3.0:** install v1.4.0 manually once, because it is
> signed with a new updater key. Later updates arrive through the in-app updater. See the
> [upgrade steps and data precautions](docs/releases/v1.4.0.md#install).

```mermaid
flowchart LR
    I["Files, receipts, connectors"] --> P["Local parsing & OCR"] --> E["Encrypted evidence"] --> V["Human review"] --> L["SQLCipher double-entry ledger"] --> R["Budgets, reports, investments"]
```

## Features

- **Review-first imports:** bank, card, wallet, brokerage, spreadsheet, PDF, email and receipt data.
  Nothing is posted to the ledger until you approve it, and every row keeps its source evidence and
  lineage.
- **On-device receipt OCR** with bundled PP-OCRv5 models. A missing date is never invented; incomplete
  results wait for review.
- **Planning:** monthly category budgets with envelope carry-over, covering overspending from the
  unassigned pool or another category, card-payment envelopes, a spend-until-month-end figure, a
  month-end checklist, reminders and what-if look-backs.
- **Simple mode home:** Kake-chan the cat (tap her for a money-habit tip), what is left to
  spend this month, a within-budget streak, and savings goals with milestones.
- **Read-only checks:** ledger integrity, duplicate charges, balance reconciliation and backup
  verification.
- **Japan-specific estimates:** furusato nozei limit, 高額療養費 (high-cost medical expenses) and
  確定申告 (tax return) candidates, all labelled as estimates.
- **Sub-currency strip:** net worth, income and spending at a fixed reference rate or a rate you set on
  the device.
- Light and dark themes and a Cmd/Ctrl+K command palette.

## Install

The macOS Apple Silicon build is ad-hoc signed and not notarized; SHA-256 sums are attached to the
release. If macOS blocks the first launch, open it from **System Settings → Privacy & Security → Open
Anyway**. Do not disable Gatekeeper.

The hosted web version has been retired. The account-free PWA (an encrypted browser vault) can still be
built and run locally with `npm run build:pwa`.

## Privacy

No account, telemetry or cloud sync. The app never initiates payments, and ambiguous data stays blocked
until you review it.

## Build from source

Requires Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` (`.nvmrc`: 22), Rust 1.100.1 (`rust-toolchain.toml`)
and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. On Debian/Ubuntu
the Rust checks need `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`.

`npm run dev`, `npm run build` and `npm run build:pwa` first download the PP-OCRv5 models into
`public/ocr/paddleocr/` (git-ignored) and verify their SHA-256, so the first build needs access to
`paddle-model-ecology.bj.bcebos.com`. `npm test` includes a PWA contract test that runs `build:pwa`.

```bash
npm ci
npm run lint
npm test
npm run build            # desktop web bundle
npm run build:pwa        # local PWA
npm run test:pwa:e2e     # builds and serves the PWA itself; see below for the browser
npm run desktop:dev      # run the Tauri app in development
cargo test -p kakeflow-core   # shared core crate, from the repository root
cd src-tauri && cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test
```

`test:pwa:e2e` uses an installed Google Chrome locally (`npx playwright install chrome`); with `CI=1` it
uses Playwright's Chromium (`npx playwright install chromium`). `npm run pwa:core:build` regenerates
the committed WASM core in `src/platform/pwa/core-wasm/` and needs the `wasm32-unknown-unknown` target
and `wasm-pack`.

## Repository layout

```
src/              React + TypeScript UI
src-tauri/        Tauri desktop shell (Rust)
crates/           kakeflow-core (Rust)
e2e/              Playwright tests
relay-service/    local relay for encrypted family artifacts and mobile receipt capture
packaging/  scripts/  vendor/  public/
docs/             architecture, operations, design, release notes
```

Release and updater procedures: [docs/OPERATIONS.md](docs/OPERATIONS.md). Architecture:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report
vulnerabilities privately through
[GitHub Security Advisories](https://github.com/thangldw/kakeflow/security/advisories/new).

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE).
