# InspectLens Testing & Verification Matrix

## Automated Test Suites

- **Unit Tests (Vitest + jsdom)**: `npm test`
  - `tests/unit/state-machine.test.ts` — `IDLE -> ARMED -> ACTIVE`, chord cancellation (`Ctrl+C`/`F`/`T`/`V`), ESC reset, 500ms gesture suppression window.
  - `tests/unit/redaction.test.ts` — URL path extraction, secret query parameter redaction, `data:` URI collapsing, `data-*` secret/JWT masking, inline text sanitization.
  - `tests/unit/accessible-name.test.ts` — `aria-labelledby`, `aria-label`, `<label for>`, `alt`, `placeholder`, password value exclusion, hidden node exclusion, implicit vs explicit roles.
  - `tests/unit/selector-engine.test.ts` — Generated token rejection, `data-testid` priority, `CSS.escape` on special-character IDs, fragile duplicate siblings, Shadow DOM host chains, Playwright locators.
  - `tests/unit/formatters.test.ts` — Deterministic Compact, CSS, XPath, Playwright, Detailed, JSON (v1.0), batch formatting, and token estimator.

- **E2E & Performance Tests (Playwright + Chromium Persistent Context)**: `npm run test:e2e`
  - Loads `dist/chrome-mv3` against local two-port HTTP fixture servers (`tests/e2e/fixtures.ts`).
  - Covers: core loop, left/right click suppression, link navigation prevention, form submit & destructive button suppression, `Ctrl+C` non-activation, instant release cleanup, password redaction, SVG promotion, open & closed Shadow DOM, same-origin & cross-origin iframes, overlapping `pointer-events: none` glass, settings persistence across browser relaunch, and 10,000-node performance (zero CLS, 100 activate/deactivate cycles).

## Manual Checklists (Firefox & Safari)

Because Firefox and macOS Safari are not installed in this Windows test environment, their runtime behavior is marked **UNVERIFIED**.

### Firefox MV3 (`dist/firefox-mv3`)
1. Load `dist/firefox-mv3/manifest.json` in `about:debugging#/runtime/this-firefox`.
2. Verify hold `Ctrl` + hover highlights elements and left/right click copies without triggering links/context menus.
3. Verify background clipboard fallback on an HTTP page with clipboard restrictions.
4. Verify popup & options pages persist settings across restart.

### Safari (macOS)
1. Run `npm run build:chrome` and `npm run build:safari-prep` on macOS with Xcode installed.
2. Build & enable the extension in Safari → Settings → Extensions.
3. Verify hold `Cmd` (`metaKey`) + hover + click copies without triggering macOS `Ctrl+click` context menu.
