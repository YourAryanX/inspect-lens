export interface TooltipEntry {
  badge: string;
  title: string;
  description: string;
  example?: string;
}

export const TOOLTIPS: Record<string, TooltipEntry> = {
  // Section headers
  'sec-general': {
    badge: 'Section',
    title: 'General Settings',
    description:
      'Control whether InspectLens is active, which key arms inspection, keyboard shortcuts, and visual theme.',
  },
  'sec-inspection': {
    badge: 'Section',
    title: 'Inspection Behavior',
    description:
      'Customize the highlight box, hover card density, DOM parent context, pixel measurements, and multi-select.',
  },
  'sec-clipboard': {
    badge: 'Section',
    title: 'Clipboard & Output',
    description:
      'Choose what format is copied on click, token estimates, and which HTML attributes are kept or redacted.',
  },
  'sec-privacy': {
    badge: 'Section',
    title: 'Privacy & Sites',
    description:
      'Manage local-only copy history and sites where InspectLens stays completely paused. Nothing is ever uploaded.',
  },

  // General settings
  enabled: {
    badge: 'Master Switch',
    title: 'Enable InspectLens',
    description:
      'Turns InspectLens on or off across all websites. When off, holding Ctrl/Cmd will not activate inspection.',
  },
  activationKey: {
    badge: 'Core Loop',
    title: 'Activation Key',
    description:
      'The modifier key you hold down while hovering and clicking elements. Auto uses Ctrl on Windows/Linux and Cmd on macOS.',
    example: 'Hold Ctrl → Hover element → Click to copy',
  },
  toggleShortcut: {
    badge: 'Shortcut',
    title: 'Secondary Toggle Shortcut',
    description:
      'Locks inspection ON hands-free without holding a key—helpful on sites that reserve Ctrl+hover. Press Esc to exit.',
    example: 'Press Alt+Shift+H → Hover & Click → Esc',
  },
  copyCurrentShortcut: {
    badge: 'Shortcut',
    title: 'Copy Current Element Shortcut',
    description:
      'Copies the currently highlighted element using the keyboard while inspection is active, without needing a mouse click.',
    example: 'Hold Ctrl + Hover → Press Alt+Shift+C',
  },
  toggleDetailsShortcut: {
    badge: 'Shortcut',
    title: 'Toggle Details Shortcut',
    description:
      'Temporarily switches the hover card preview between your default format and Detailed Developer mode.',
    example: 'While hovering → Press Alt+Shift+D',
  },
  theme: {
    badge: 'Appearance',
    title: 'Theme',
    description:
      'Sets pure black Dark mode, pure white Light mode, or System-matched styling for the hover card, popup, and settings.',
  },
  popupPlacement: {
    badge: 'Layout',
    title: 'Popup Placement',
    description:
      'Preferred corner next to your cursor for the floating hover card. Auto flips at viewport edges so it never clips.',
  },

  // Inspection settings
  highlightStyle: {
    badge: 'Visual',
    title: 'Highlight Style',
    description:
      'Controls how the hovered element is outlined: Outline + 10% Tint, Solid Outline only, or a minimal 1px Subtle outline.',
  },
  popupDensity: {
    badge: 'Layout',
    title: 'Popup Density',
    description:
      'Adjusts padding inside the floating hover card. Compact keeps it minimal; Comfortable adds extra breathing room.',
  },
  includeParentContext: {
    badge: 'AI Context',
    title: 'Include Parent & Grandparent Context',
    description:
      'Appends the 2 nearest parent elements so AI agents know where a generic button or icon lives.',
    example: 'Parents: "form#login < main.auth-card"',
  },
  showMeasurements: {
    badge: 'Visual',
    title: 'Show Element Measurements (px)',
    description:
      'Displays a small pill badge showing the element’s rendered width × height in pixels above the highlight.',
    example: '140 × 40',
  },
  multiSelectEnabled: {
    badge: 'Batch Copy',
    title: 'Enable Multi-Select Tray',
    description:
      'Collect multiple elements in one pass into a bottom-right tray, then copy all of them as a numbered list.',
    example: 'Hold Ctrl + Shift → Click 3 items → Copy All',
  },
  multiSelectKey: {
    badge: 'Batch Copy',
    title: 'Multi-Select Modifier',
    description:
      'The extra key held alongside your activation key to add an element to the Multi-Select Tray instead of copying immediately.',
  },
  autoClearMultiSelect: {
    badge: 'Batch Copy',
    title: 'Auto-clear Tray After Copy All',
    description:
      'Automatically empties the Multi-Select Tray right after you click Copy All so you are ready for the next batch.',
  },
  testIdAttributes: {
    badge: 'Selectors',
    title: 'Test ID Attributes',
    description:
      'Comma-separated attribute names checked first when building stable selectors, in priority order.',
    example: 'data-testid, data-test, data-cy → [data-testid="save"]',
  },

  // Clipboard & Output
  defaultFormat: {
    badge: 'Output',
    title: 'Default Output Format',
    description:
      'Format copied to your clipboard on click: Compact (fewest tokens for AI), CSS, XPath, Playwright, Detailed, or JSON.',
    example: 'Element: button | Name: "Save" | CSS: "#save-btn"',
  },
  tokenOptimization: {
    badge: 'AI Tokens',
    title: 'Token Optimization Level',
    description:
      'Controls how much context Compact & JSON include: High = essentials only (~14 tok), Medium = balanced default (~28 tok), Low = rich developer context with hierarchy, Playwright, box & attributes (~75 tok).',
    example: 'High: Element: button | Name: "Save" | CSS: "#save-btn"',
  },
  batchFormat: {
    badge: 'Output',
    title: 'Multi-Select Batch Format',
    description:
      'Controls whether each item in a Copy All batch uses Compact one-liners or full Detailed blocks.',
  },
  showTokenEstimate: {
    badge: 'AI Tokens',
    title: 'Show Token Estimate in Popup',
    description:
      'Shows estimated token count (chars / 4) and percentage saved compared to Detailed format in the hover card footer.',
    example: '≈ 28 tok (-68%)',
  },
  allowWebsiteInteraction: {
    badge: 'Advanced',
    title: 'Allow website interaction while copying',
    description:
      'Lets clicks pass through to the website instead of blocking navigation, forms, or context menus. Reliability varies by site.',
    example: 'Off (Recommended): Ctrl+Click copies without navigating',
  },
  attributeAllowList: {
    badge: 'Filter',
    title: 'Attribute Allow List',
    description:
      'Optional comma-separated list of attributes to include in Detailed/JSON output. Leave empty to use smart defaults.',
    example: 'href, aria-label, data-testid',
  },
  attributeDenyList: {
    badge: 'Filter',
    title: 'Attribute Deny List',
    description:
      'Comma-separated attribute names to always exclude from output, useful for noisy tracking attributes.',
    example: 'data-analytics, data-tracking, style',
  },

  // Privacy & Sites
  historyEnabled: {
    badge: 'Local Only',
    title: 'Save Recent Copies Locally',
    description:
      'Stores up to 20 recent copies in browser.storage.local so you can re-copy them from the toolbar popup. Never uploaded.',
  },
  clearHistoryBtn: {
    badge: 'Privacy',
    title: 'Clear Local History',
    description:
      'Immediately deletes all locally stored copy history items from browser.storage.local.',
  },
  disabledOrigins: {
    badge: 'Per-Site',
    title: 'Disabled Sites',
    description:
      'List of website origins where InspectLens stays completely idle and never attaches active listeners.',
    example: 'https://docs.google.com',
  },

  // Popup controls
  'popup-status': {
    badge: 'Site Status',
    title: 'Pause or Enable on This Site',
    description:
      'Temporarily pauses InspectLens on the current website origin (or globally if on a restricted page) without changing other sites.',
  },
  'popup-formats': {
    badge: 'Quick Switch',
    title: 'Output Format',
    description:
      'Click any pill to switch what gets copied when you Ctrl+Click an element. Compact uses the fewest tokens for AI agents.',
    example: 'Compact · CSS · XPath · Playwright · Detailed · JSON',
  },
  'popup-token-opt': {
    badge: 'AI Tokens',
    title: 'Token Optimization (High / Med / Low)',
    description:
      'High copies only essential identifiers (~14 tok). Medium is balanced (~28 tok). Low adds hierarchy, parents, Playwright, dimensions & safe attributes (~75 tok). Applies to Compact & JSON.',
    example: 'High: fewest tokens · Low: richest developer context',
  },
  'popup-history': {
    badge: 'Re-copy',
    title: 'Recent Copies',
    description:
      'Click any recent item to copy its exact output back to your clipboard. Stored locally only (max 20 items).',
  },
};
