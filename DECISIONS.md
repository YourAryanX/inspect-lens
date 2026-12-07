# InspectLens Architecture & Engineering Decisions

## 1. Environment & Verification Scope (Verified at Project Start)

- **OS**: Windows (PowerShell 5.1)
- **Node / npm**: Node `v24.12.0`, npm `11.18.0` (`pnpm` and `git` not installed)
- **Browsers Installed**: Google Chrome, Microsoft Edge, Brave. Mozilla Firefox and macOS Safari are not installed on this machine.
- **Verification Strategy**:
  - **Unit tests (Vitest + jsdom)**: Pure TypeScript core engine (`src/core/*`) and state machine.
  - **E2E & Performance tests (Playwright + Chromium persistent context)**: Loads the built MV3 Chromium extension from `dist/chrome-mv3` against local HTTP fixture servers (including two ports for cross-origin iframe testing).
  - **Firefox / Safari**: Firefox build (`dist/firefox-mv3`) is produced and verified at the bundle/manifest level; runtime execution in Firefox and Safari is marked **UNVERIFIED** with manual checklists provided.

## 2. One-Page Architecture Plan

InspectLens is split into three strict layers:

1. **Pure Core Engine (`src/core/`)** — Zero browser extension API imports (`chrome.*` / `browser.*`). All DOM logic accepts `Document` / `Element` / `Window` interfaces or pure data so it is 100% unit-testable in Vitest/jsdom:
   - `types.ts`: Shared types for settings, inspection results, formats, history, multi-select items, and messages.
   - `state-machine.ts`: Pure activation state machine (`IDLE -> ARMED -> ACTIVE`) with chord cancellation (`Ctrl+C`, etc.), gesture ID suppression window (~500 ms), and forced cleanup triggers.
   - `redaction.ts`: Secret-key URL query parameter stripping, `data-*` secret masking, input value exclusion, `data:` URI collapsing, and single-line prompt-injection-safe quoting/truncation.
   - `accessible-name.ts`: Simplified accname algorithm (`aria-labelledby`, `aria-label`, native `<label>`, `alt`, `title`, `placeholder`/`value`, visible text content) + implicit ARIA role table.
   - `selector-engine.ts`: Priority-ordered CSS selector generator (test attributes, `aria-label`, `role`+name, stable `id`, `name`, semantic attrs, stable classes, structural path) with generated-class/ID heuristics, `CSS.escape`, mandatory `querySelectorAll` uniqueness validation in the target root, Shadow DOM host-chain reporting, XPath generator, and Playwright locator generator.
   - `element-detector.ts`: `elementFromPoint` traversal into open shadow roots, same-origin `iframe` `contentDocument`, closed shadow root detection/flagging, SVG internal promotion to nearest `<svg>` or interactive ancestor, and `pointer-events: none` / disabled element support.
   - `element-analyzer.ts`: Combines detector, accessible-name, selector-engine, redaction, hierarchy path, and parent context into a deterministic `ElementSnapshot`.
   - `formatters.ts`: Deterministic formatters for `Compact`, `CSS`, `XPath`, `Playwright`, `Detailed`, and `JSON` (versioned schema), plus batch formatting for multi-select.
   - `token-estimator.ts`: `Math.ceil(chars / 4)` estimator and percentage saved vs Detailed.

2. **Thin Browser Layer (`src/browser/`)**:
   - `storage.ts`: `browser.storage.local` wrapper for settings, per-site disable list, recent history (capped at 20), and first-run flag, with live `onChanged` subscription.
   - `clipboard.ts`: 4-step clipboard ladder:
     1. `navigator.clipboard.writeText` inside user gesture.
     2. `execCommand('copy')` via temporary textarea inside the closed shadow root.
     3. Background / Chromium offscreen-document clipboard write.
     4. Manual-copy panel fallback with preselected textarea.

3. **Extension Entrypoints (`entrypoints/`)**:
   - `content.ts`: Zero runtime deps, vanilla DOM. Idle state attaches only passive `keydown`, `keyup`, `blur`, `visibilitychange`, and message listeners (for cross-frame coordination & settings updates). On `ACTIVE`, attaches capture-phase pointer/mouse/click/contextmenu/dragstart listeners, `mousemove` (coalesced via `requestAnimationFrame`), `scroll`/`resize` (rect-only recompute), and mounts a single fixed overlay host (`pointer-events: none`, max z-index, `contain: strict`, closed shadow root).
   - `background.ts`: Lifecycle, default settings initialization, first-run onboarding tab on install, cross-frame activation/cursor coordination, and Chromium offscreen-document clipboard fallback.
   - `offscreen/` (`index.html` + `main.ts`): Minimal Chromium offscreen document for clipboard fallback when page/iframe contexts deny clipboard access.
   - `popup/` (`index.html`, `main.ts`, `style.css`): Toolbar popup with status for current site, activation key, format switcher, recent copies (click to re-copy), settings link, and 3-line guide.
   - `options/` (`index.html`, `main.ts`, `style.css`): Full settings page + First-Run onboarding view (`?onboarding=1`), covering General, Inspection, Clipboard, and Privacy controls, plus export/import and per-site disable list.

## 3. Risk List & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Ctrl+Click / Right-Click still triggers site navigation, form submit, or context menu** | High | Register window-level capture-phase listeners for `pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`, `auxclick`, `dblclick`, `contextmenu`, `dragstart` while `ACTIVE`; copy on `pointerdown`/`mousedown` and assign a `gestureId` (500 ms TTL) so trailing `mouseup`/`click`/`contextmenu` are suppressed even if the key is released mid-click. |
| **Normal shortcuts (Ctrl+C, Ctrl+F, Ctrl+T) accidentally activate inspection** | High | State machine starts in `ARMED` on lone modifier `keydown`. Any non-modifier keydown immediately transitions `ARMED -> IDLE`. Pointer event `ctrlKey`/`metaKey` acts as source of truth. |
| **Page CSS leaks into overlay or overlay shifts page layout** | Medium | Single fixed host with `all: initial`, `pointer-events: none`, `z-index: 2147483647`, `contain: strict`, and a **closed** Shadow DOM. Highlight positioned via `transform: translate3d(...)` and explicit `width`/`height`. |
| **Clipboard API fails in HTTP pages, iframes, or after focus loss** | Medium | 4-tier clipboard ladder: `navigator.clipboard` -> shadow-root `execCommand('copy')` -> Chromium offscreen document / Firefox background -> manual-copy panel with preselected textarea. |
| **Performance degradation on 10,000+ node pages** | Medium | Coalesce `mousemove` with `requestAnimationFrame`, skip re-analysis when `target` node has not changed, cache selector results per target, recompute only `getBoundingClientRect()` on scroll/resize, and avoid `MutationObserver` or timers while idle. |
| **Generated/utility classes produce brittle selectors** | Medium | Strict stability filter rejecting CSS-in-JS (`css-*`, `sc-*`, `jsx-*`), CSS modules, UUIDs, `:r1:`, `radix-*`, state classes, and limiting atomic utility classes; mandatory `querySelectorAll` uniqueness check in the target root. |

## 4. Key Engineering Decisions

- **D1 — WXT with `outDir` mapped to `dist/`**: Configure `wxt.config.ts` so `build:chrome` outputs to `dist/chrome-mv3` and `build:firefox` outputs to `dist/firefox-mv3`, keeping deliverables in `dist/` as requested.
- **D2 — Zero-dependency vanilla DOM in content script**: No React/Vue/Svelte in `content.ts` or `popup`/`options`; clean TypeScript + CSS variables keeps the content script well under the 60 KB gzipped budget.
- **D3 — Pure Node PNG icon generator**: Since external image tools are not assumed, `scripts/generate-icons.mjs` generates crisp anti-aliased RGBA PNG icons (16, 32, 48, 128) using Node's built-in `zlib`.
- **D4 — Default activation key**: `Ctrl` on Windows/Linux and `Cmd` (`Meta`) on macOS (detected via `navigator.platform` / `userAgentData`), configurable in settings, plus a configurable secondary toggle shortcut (default `Alt+Shift+H`).
- **D5 — Cross-origin iframe coordination**: `all_frames: true` injects the content script into all frames. When the top frame or any frame sees `ARMED`/`ACTIVE`, pointer events inside an iframe naturally carry `event.ctrlKey` / `event.metaKey`, and the frame can activate immediately on pointer move while reporting state/copy to the background for unified history.
