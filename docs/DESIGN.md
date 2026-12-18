# KakeFlow design

## App palette (blue)

The desktop app and the PWA share the blue palette of the portfolio (thangldw.github.io `DESIGN.md`, "Portfolio palette (blue)"): a blue `#3f57d1` brand on a warm cream canvas, white cards with large radii (`--r-card` 24px, controls 14px), thin warm borders, very light shadows, a blue hero banner on Simple Home with translucent figure tiles, and a pill-shaped top navigation whose active page sits on white. Pastel green, amber and red stay reserved as signal colors (income/ready, caution, expense/risk), so the brand blue never reads as a status; the four KPI cards use mint, rose, mustard and sky.

Tokens live in `src/theme.css` (desktop, light and `html[data-theme='dark']`), `src/refresh.css` (hero, radii, shadows, pastel KPI cards, top navigation) and `src/pwa/simple-tokens.css` plus `src/pwa/pwa.css` (PWA). Change them there; feature stylesheets consume `var(--*)`.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas / card / subtle surface | `#faf8f5` / `#ffffff` / `#f4f2ee` | `#12141c` / `#1a1d28` / `#212536` |
| Text / secondary text | `#1d2233` / `#4b5162` | `#e6e8f0` / `#b3b8c8` |
| Hairline / divider | `#e4e0d8` / `#cfcac0` | `#2c3142` / `#3b4157` |
| Brand, primary (text on it) | `#3f57d1` (white, 6.0:1) | `#9aa8f2` (`#10153a`, 7.8:1) |
| Primary hover, nav selection, active top-nav tab | `#3246b2`, `#eef0fc`, `#ffffff` | `#b6c0f6`, `#232a4a`, `#2d3247` |
| Hero banner gradient (both themes, white text) | `#3448b8` → `#3f57d1` → `#5367da` | same |
| Over-budget hero | `#b04a4a` → `#943b3b` | `#7d3535` → `#652a2a` |
| Income/ok (on its tint) | `#2e7d46` on `#f0faf3` | `#8fdca1` on `#16271b` |
| Expense/liability | `#b5452f` | `#e8876e` |
| Error (on its tint) | `#b04a4a` on `#fcf2f2` | `#f0a8a8` on `#2a1d1d` |
| Warning/review (on its tint) | `#8f6512` on `#fefaea` | `#ecc970` on `#29240f` |
| Info (on its tint) | `#2f6aa3` on `#f4f9ff` | `#9cc7f0` on `#172331` |

Every text/background pair above meets WCAG AA (4.5:1). In the dark theme the primary is light, so controls filled with it use `--primary-fg`; `src/refresh.css` switches the older white-text rules over. The Kake-chan mascot, the KakeFlow mark and the app name are unchanged apart from the brand color.

## Landing (retired)


User selected the third displayed traceable-finance mockup on 2026-10-12 and authorized production release.

The portfolio owns the design system: https://thangldw.github.io/css/site-shell.css is the official entry and imports canonical tokens.css. Route CSS owns composition only. Default English and light; EN/VN/JP/CN controls translate website copy. The native app has Japanese, English and Vietnamese UI only.

Use source evidence -> explicitly reviewed double-entry ledger -> spending, budgets and investments. Synthetic graph examples must be labeled. The use-case screenshots are actual product captures using synthetic Tanaka data. Keep desktop/browser capabilities distinct; retain v1.2.1 ARM64 ad-hoc signing/notarization disclosure. Do not change the application or its /app/ route for a landing redesign.

Verification: node --check docs/kakeflow-page.js; npm run build:pwa; desktop/mobile browser review including locale, environment and theme controls. GitHub Pages workflow assembles docs plus PWA dist into one artifact.

Shared script ownership remains in the portfolio. product-shell.js and product-support.js are reviewed deployment mirrors, not independent implementations. shared-assets.json records canonical source URLs, the source commit and SHA-256 hashes; refresh these mirrors from the canonical owner when shared behavior changes. Runtime execution no longer trusts mutable scripts outside this Pages artifact. CSS still inherits the official live stylesheet. Route layout selectors are scoped under .site-page so composition survives the final canonical style layer without overriding shared button/logo recipes.

Explicit language choices persist in kakeflow.site.locale; fresh/unknown preferences default to English. Route copy, document title/metadata, alt text and accessibility labels are localized. The footer contains only the product name, current year, author and English motto. The shared support button floats outside the footer, matching Japan PR Guide. The PWA evidence video belongs only to the browser environment panel.

The canonical theme owner now uses light as the unsaved fallback and restores explicit saved choices. This route leaves the initial theme to that owner, loading it before first paint. The current landing uses static desktop screenshots; landing:demo is a backward-compatible standalone story export, documented in DEMO_USE_CASE.md.
