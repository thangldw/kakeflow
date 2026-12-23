# KakeFlow design

## App palette (blue)

The desktop app and the PWA share the blue palette of the portfolio (thangldw.github.io `DESIGN.md`, "Portfolio palette (blue)"): a blue `#3f57d1` brand on a cool blue-white canvas, white cards with large radii (`--r-card` 24px, controls 14px), thin cool borders, very light shadows, a blue hero banner on Simple Home with translucent figure tiles, and a pill-shaped top navigation whose active page sits on white. Pastel green, amber and red stay reserved as signal colors (income/ready, caution, expense/risk), so the brand blue never reads as a status; the four KPI cards use mint, rose, mustard and sky.

Tokens live in `src/theme.css` (desktop, light and `html[data-theme='dark']`), `src/refresh.css` (hero, radii, shadows, pastel KPI cards, top navigation) and `src/pwa/simple-tokens.css` plus `src/pwa/pwa.css` (PWA). Change them there; feature stylesheets consume `var(--*)`.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas / card / subtle surface | `#f2f5fb` / `#ffffff` / `#e9eef7` | `#12141c` / `#1a1d28` / `#212536` |
| Text / secondary text | `#1d2233` / `#4b5162` | `#e6e8f0` / `#b3b8c8` |
| Hairline / divider | `#d5ddeb` / `#b5c0d5` | `#2c3142` / `#3b4157` |
| Brand, primary (text on it) | `#3f57d1` (white, 6.0:1) | `#9aa8f2` (`#10153a`, 7.8:1) |
| Primary hover, nav selection, active top-nav tab | `#3246b2`, `#e3e9fd`, `#ffffff` | `#b6c0f6`, `#232a4a`, `#2d3247` |
| Hero banner gradient (both themes, white text) | `#3448b8` → `#3f57d1` → `#5367da` | same |
| Over-budget hero | `#b04a4a` → `#943b3b` | `#7d3535` → `#652a2a` |
| Income/ok (on its tint) | `#2e7d46` on `#f0faf3` | `#8fdca1` on `#16271b` |
| Expense/liability | `#b5452f` | `#e8876e` |
| Error (on its tint) | `#b04a4a` on `#fcf2f2` | `#f0a8a8` on `#2a1d1d` |
| Warning/review (on its tint) | `#8f6512` on `#fefaea` | `#ecc970` on `#29240f` |
| Info (on its tint) | `#2f6aa3` on `#f4f9ff` | `#9cc7f0` on `#172331` |

Every text/background pair above meets WCAG AA (4.5:1). In the dark theme the primary is light, so controls filled with it use `--primary-fg`; `src/refresh.css` switches the older white-text rules over. The Kake-chan mascot, the KakeFlow mark and the app name are unchanged apart from the brand color.
