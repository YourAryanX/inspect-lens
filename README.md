# InspectLens

**The universal, privacy-first, AI-ready web element inspector.**

Hold **`Ctrl`** (or **`Cmd`** on macOS), hover over any element on a webpage, and click to copy a compact, AI-ready description to your clipboard. **No screenshots. No DevTools.**

Designed for developers using **Claude, ChatGPT, Cursor, Copilot, Antigravity, or Windsurf** so you can point an AI coding agent at any exact button, input, or component in just a few tokens.

---

## Download Extension Pack

Ready-to-install extension packs are included directly in this repository:

- **Chrome / Edge / Brave / Opera:** [Download `inspectlens-1.0.0-chrome.zip`](./releases/inspectlens-1.0.0-chrome.zip)
- **Firefox:** [Download `inspectlens-1.0.0-firefox.zip`](./releases/inspectlens-1.0.0-firefox.zip)

---

## How to Install (Simple Step-by-Step Guide)

### Google Chrome (also works on Edge, Brave, and Opera)

1. **Download** [`inspectlens-1.0.0-chrome.zip`](./releases/inspectlens-1.0.0-chrome.zip) (click the link above, then click **Download raw file**).
2. **Unzip** the downloaded `.zip` file into a folder on your computer (for example, `inspectlens-chrome`).
   - *Keep this folder on your computer—do not delete it after installing.*
3. Open your browser's Extensions page:
   - **Chrome:** type `chrome://extensions` in the address bar and press Enter
   - **Edge:** type `edge://extensions`
   - **Brave:** type `brave://extensions`
   - **Opera:** type `opera://extensions`
4. Turn ON **Developer mode** (the toggle switch in the top-right corner).
5. Click **Load unpacked** (top-left) and select the **unzipped folder** from Step 2 (the folder that contains `manifest.json`).
6. **Pin InspectLens** from the puzzle-piece Extensions menu in your toolbar so you can easily switch formats or pause it on any site.

> **Optional for local HTML files (`file://`):** On `chrome://extensions`, click **Details** on InspectLens and turn ON **Allow access to file URLs**.

### Mozilla Firefox

1. **Download** [`inspectlens-1.0.0-firefox.zip`](./releases/inspectlens-1.0.0-firefox.zip).
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on…** and select the downloaded `.zip` file (or the `manifest.json` inside it after unzipping).
   - *Note: Temporary add-ons stay loaded until Firefox closes; permanent installation requires signing via Mozilla AMO.*

### Safari (macOS Only — UNVERIFIED)

Safari requires macOS, Xcode, and an Apple Developer account:
```bash
npm install
npm run build:chrome
npm run build:safari-prep
```
On macOS, `scripts/safari-prep.mjs` runs `xcrun safari-web-extension-converter` on `dist/chrome-mv3`.

---

## How to Use InspectLens

1. **Open any normal website** (for example `https://example.com` — browser-internal pages like `chrome://` cannot be inspected by any extension).
2. **Hold `Ctrl`** (or **`Cmd`** on macOS) and move your mouse over any element on the page.
   - A clean highlight box and a compact floating card appear beside your cursor.
3. **Left-click or Right-click** while holding `Ctrl`:
   - InspectLens copies the description to your clipboard and shows **`Copied to clipboard ✓`**.
   - Links won't open, forms won't submit, and right-click menus won't pop up while copying.
4. **Release `Ctrl`** and paste (`Ctrl+V`) into your AI coding agent. The website immediately works normally again.

### Key Features

- **3-Tier Token Optimization** (switch in the Popup or Settings):
  - **High (Minimal):** Copies only the essentials (`Element`, short `Name`, validated `CSS` selector) for maximum token savings.
  - **Medium (Default):** Balanced AI-ready output (`Element`, `Name`, `Role`, `ID`, stable `Class`, `Text`, sanitized `Href`, `CSS`).
  - **Low (Rich Detail):** Adds `Playwright` locator, DOM `Hierarchy`, nearest 2 `Parents`, rendered `Box` (`W×H`), and safe redacted attributes.
- **6 Output Formats:** `Compact`, `CSS`, `XPath`, `Playwright`, `Detailed`, and `JSON (v1.0)`.
- **Smart, Validated Selectors:** Prioritizes `data-testid` / `data-test` / `data-cy`, `aria-label`, and stable IDs, filters out generated CSS-in-JS/Tailwind noise, and verifies uniqueness with `querySelectorAll`.
- **Keyboard Controls:**
  - `ArrowUp` / `ArrowDown` while inspecting: walk to parent or child element.
  - `Alt+Shift+H` (configurable): lock inspection ON hands-free without holding `Ctrl`.
  - `Esc`: exit inspection immediately.
- **Multi-Select Tray:** Hold `Ctrl + Shift` and click multiple elements, then click **Copy All**.
- **Light & Dark Themes:** Automatically follows your system theme or lets you pick Dark or Light mode in Settings, with interactive tooltips on every option.

---

## Project Structure

```text
├── entrypoints/
│   ├── background.ts        # Service worker / event page, onboarding, offscreen clipboard
│   ├── content.ts           # Zero-dependency content script (all_frames)
│   ├── offscreen/           # Chromium offscreen clipboard fallback
│   ├── options/             # Settings page, Live Preview, Shortcut Recorder, Onboarding
│   └── popup/               # Toolbar popup (site toggle, format pills, token opt, history)
├── src/
│   ├── core/                # Pure TypeScript engine (no browser APIs, 100% unit-testable)
│   │   ├── accessible-name.ts
│   │   ├── css-escape.ts
│   │   ├── element-analyzer.ts
│   │   ├── element-detector.ts
│   │   ├── formatters.ts
│   │   ├── redaction.ts
│   │   ├── selector-engine.ts
│   │   ├── state-machine.ts
│   │   ├── token-estimator.ts
│   │   └── types.ts
│   ├── browser/             # Thin browser integration (storage, clipboard ladder, overlay)
│   └── ui/                  # Shared theme tokens & accessible tooltip system
├── public/icon/             # Monochrome lens icons (16, 32, 48, 128)
├── releases/                # Ready-to-download Chrome & Firefox extension .zip packs
├── scripts/                 # Icon generator, zip packager, Safari prep script
├── tests/
│   ├── unit/                # Vitest unit tests
│   └── e2e/                 # Playwright E2E + 10k-node performance tests
├── DECISIONS.md             # Architecture plan, risks, and engineering decisions
├── PRIVACY.md               # Detailed privacy & permission explanations
├── STORE_LISTING.md         # Store listing copy & reviewer permission justifications
└── TESTING.md               # Test matrix & manual Firefox/Safari checklists
```

---

## Data-Flow Architecture

```mermaid
flowchart LR
  U["User holds Ctrl/Cmd"] --> SM["State Machine: IDLE -> ARMED -> ACTIVE"]
  SM -->|"Pointer move (rAF coalesced)"| DET["Element Detector (elementFromPoint, Shadow DOM, SVG, Iframes)"]
  DET -->|"Target node changed"| ANA["Element Analyzer (AccName, Role, Redaction, Selector Engine)"]
  ANA -->|"querySelectorAll uniqueness check"| OVL["Closed Shadow-Root Overlay (Highlight + <=280px Card)"]
  U -->|"Left/Right click (capture-phase suppression)"| SEL["Formatter (Compact / CSS / XPath / Playwright / Detailed / JSON)"]
  SEL --> CLIP["4-Tier Clipboard Ladder (navigator -> execCommand -> Offscreen/BG -> Manual Panel)"]
  CLIP --> TOAST["Toast: Copied to clipboard ✓ + Local History (<=20)"]
```

---

## Build & Test From Source

```bash
npm install
npm run typecheck      # Strict TypeScript check
npm test               # Vitest unit tests (19 tests)
npm run build:chrome   # Production Chromium MV3 build -> dist/chrome-mv3
npm run build:firefox  # Production Firefox MV3 build -> dist/firefox-mv3
npm run zip            # Build & package Chrome + Firefox zips -> dist/
npm run test:e2e       # Playwright E2E suite against dist/chrome-mv3
```

---

## Privacy & Security

- **100% Local:** InspectLens makes zero network requests, collects zero analytics, and takes zero screenshots. See [PRIVACY.md](./PRIVACY.md) for full permission details.
- **No Sensitive Inputs:** Never reads `password` values, form input values, cookies, or `localStorage`/`sessionStorage`. Automatically redacts secret query parameters (`token`, `auth`, `sig`, `key`, `password`, etc.) and secret `data-*` attributes.
- **Untrusted Page Text Warning:** Webpages can contain hidden or adversarial text aimed at AI agents (prompt injection). InspectLens collapses whitespace, strips control characters, escapes quotes, and truncates strings—**always treat copied page text as untrusted data when pasting into an AI agent.**

## Known Limitations

- **Restricted Browser Pages:** `chrome://`, `edge://`, `about:`, extension web stores, built-in PDF viewers, and other extensions' pages cannot be inspected.
- **Closed Shadow DOM:** Content scripts cannot inspect inside closed shadow roots; InspectLens selects the host and flags `inside closed shadow root`.
- **XPath in Shadow DOM:** XPath cannot cross shadow boundaries; InspectLens emits a shadow-relative CSS selector and notes this limitation.
- **Cross-Origin Iframes:** Require `all_frames` + host permission; frames blocked by strict CSP/sandbox without `allow-scripts` cannot be inspected.
