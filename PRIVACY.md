# InspectLens Privacy Policy

InspectLens is built **privacy-first**. Everything runs 100% locally in your browser.

## What InspectLens Never Collects or Reads

- **No network requests**: InspectLens has no backend server, no analytics, no telemetry, and no API keys. Zero bytes of page content ever leave your browser.
- **No screenshots**: InspectLens inspects DOM metadata only; it never captures screenshots or pixel data.
- **No sensitive input values**: InspectLens never reads `password` values, text input values, hidden inputs, autofill values, cookies, `localStorage`, or `sessionStorage`.
- **Automatic redaction**:
  - Same-origin links emit the path only.
  - Query parameter values for keys matching `token`, `key`, `auth`, `session`, `sig`, `code`, `password`, `secret`, `jwt`, `bearer`, etc. are replaced with `[REDACTED]`.
  - `data-*` attributes whose name or value looks like a secret or JWT are replaced with `[REDACTED]`.
  - `data:` image URIs are collapsed to `data-uri`.

## Permissions Explained

### 1. "Read and change all your data on all websites" (`<all_urls>` + `all_frames`)
- **Why it is required**: InspectLens must inject a lightweight content script into any webpage (and its iframes) so you can hold `Ctrl`/`Cmd`, hover any element, render the non-intrusive highlight overlay, and suppress accidental clicks while copying.
- **Per-site disable list**: You can pause InspectLens on specific origins (or globally) from the toolbar popup or Settings → Privacy & Sites.

### 2. `storage`
- **Why it is required**: Saves your preferences (activation key, output format, theme, allow/deny attribute lists, disabled origins) and up to 20 recent copies locally via `browser.storage.local`. History can be cleared or disabled at any time.

### 3. `clipboardWrite` & `offscreen` (Chromium)
- **Why it is required**: Ensures copied element descriptions reach your clipboard reliably even on pages or iframes that restrict `navigator.clipboard.writeText`. On Chromium, an offscreen document is used solely as a fallback clipboard writer.
