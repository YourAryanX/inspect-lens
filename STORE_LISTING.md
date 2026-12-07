# InspectLens Store Listing & Permission Justification

## Short Description (132 chars max)
Hold Ctrl/Cmd, hover any element, click to copy a compact AI-ready selector & description. 100% local, zero screenshots.

## Full Description
InspectLens is a fast, privacy-first web element inspector built for developers using AI coding agents (Claude, ChatGPT, Cursor, Copilot, Antigravity, Windsurf).

Stop taking screenshots or digging through DevTools just to point an AI agent at a button, form field, or component:
1. Hold **Ctrl** (or **Cmd** on macOS).
2. Hover any element to see a clean highlight, accessible name, and validated CSS selector.
3. Left- or right-click to copy a compact, token-efficient description directly to your clipboard—without triggering links, form submissions, or context menus.
4. Release the key and keep using the site normally.

### Key Features
- **Compact AI Output**: Emits tag, accessible name, role, stable ID/classes, sanitized href, and validated CSS selector in ~25–40 tokens.
- **Multiple Formats**: Compact, CSS, XPath, Playwright Locator, Detailed Developer, and versioned JSON.
- **Validated Selectors**: Rejects generated CSS-in-JS/Tailwind noise and verifies uniqueness via `querySelectorAll`.
- **Shadow DOM, SVG & Iframes**: Traverses open shadow roots, flags closed shadow roots, promotes SVG icons, and supports same-origin & cross-origin iframes.
- **Privacy by Construction**: Never reads password/input values, cookies, or storage; masks secret query params and `data-*` tokens; zero network calls.

## Reviewer Permission Justifications

- **`host_permissions: <all_urls>` + `all_frames: true`**: Required so the user can inspect elements on any website (including embedded iframes) on demand by holding the activation key. No data is transmitted off-device.
- **`storage`**: Stores user preferences, disabled origins, and optional local copy history (capped at 20 items).
- **`clipboardWrite`**: Allows writing the selected element description to the clipboard inside the user's click gesture.
- **`offscreen` (Chromium only)**: Used solely with `reasons: ["CLIPBOARD"]` as a fallback when a page's Permissions-Policy or insecure context blocks `navigator.clipboard.writeText`.
