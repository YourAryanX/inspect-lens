import { formatCompact, formatCss, formatSnapshot } from '../core/formatters';
import { calculateSavingsPercent, estimateTokens } from '../core/token-estimator';
import type {
  ElementSnapshot,
  InspectLensSettings,
  MultiSelectItem,
  OutputFormat,
  RectBox,
} from '../core/types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const OVERLAY_CSS = `
  :host, *, *::before, *::after {
    box-sizing: border-box;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .hl-root {
    --hl-accent: #3b82f6;
    --hl-accent-strong: #2563eb;
    --hl-accent-tint: rgba(59, 130, 246, 0.1);
    --hl-fragile: #f59e0b;
    --hl-bg: #0b0b0d;
    --hl-card-bg: linear-gradient(180deg, #1d1d21 0%, #101012 100%);
    --hl-card-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 14px 36px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.28);
    --hl-fg: #ffffff;
    --hl-muted: #a1a1aa;
    --hl-border: rgba(255, 255, 255, 0.14);
    --hl-code-bg: #09090b;
    --hl-pill-bg: linear-gradient(180deg, #2b2b30 0%, #1c1c20 100%);
    --hl-success: #22c55e;
    --hl-error: #ef4444;
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 2147483647;
  }
  .hl-root[data-theme="light"] {
    --hl-accent: #2563eb;
    --hl-accent-strong: #1d4ed8;
    --hl-accent-tint: rgba(37, 99, 235, 0.09);
    --hl-bg: #ffffff;
    --hl-card-bg: linear-gradient(180deg, #ffffff 0%, #fafbfd 100%);
    --hl-card-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 12px 32px rgba(16, 24, 40, 0.14), 0 2px 6px rgba(16, 24, 40, 0.06);
    --hl-fg: #101828;
    --hl-muted: #475467;
    --hl-border: #dde2ea;
    --hl-code-bg: #f4f6f9;
    --hl-pill-bg: linear-gradient(180deg, #ffffff 0%, #f3f5f8 100%);
  }
  @media (prefers-color-scheme: light) {
    .hl-root[data-theme="system"] {
      --hl-accent: #2563eb;
      --hl-accent-strong: #1d4ed8;
      --hl-accent-tint: rgba(37, 99, 235, 0.09);
      --hl-bg: #ffffff;
      --hl-card-bg: linear-gradient(180deg, #ffffff 0%, #fafbfd 100%);
      --hl-card-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 12px 32px rgba(16, 24, 40, 0.14), 0 2px 6px rgba(16, 24, 40, 0.06);
      --hl-fg: #101828;
      --hl-muted: #475467;
      --hl-border: #dde2ea;
      --hl-code-bg: #f4f6f9;
      --hl-pill-bg: linear-gradient(180deg, #ffffff 0%, #f3f5f8 100%);
    }
  }
  .hl-highlight {
    position: fixed;
    top: 0;
    left: 0;
    border: 2px solid var(--hl-accent);
    background: var(--hl-accent-tint);
    border-radius: 4px;
    pointer-events: none;
    will-change: transform, width, height;
    transition: opacity 80ms ease-out;
    opacity: 0;
  }
  .hl-highlight[data-style="solid-outline"] {
    background: transparent;
  }
  .hl-highlight[data-style="subtle"] {
    border-width: 1px;
    background: rgba(59, 130, 246, 0.05);
  }
  .hl-highlight.visible {
    opacity: 1;
  }
  .hl-measure {
    position: fixed;
    top: 0;
    left: 0;
    background: var(--hl-accent);
    color: #ffffff;
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
    padding: 4px 8px;
    border-radius: 9999px;
    pointer-events: none;
    white-space: nowrap;
    opacity: 0;
  }
  .hl-measure.visible {
    opacity: 1;
  }
  .hl-popup {
    position: fixed;
    top: 0;
    left: 0;
    width: max-content;
    max-width: 280px;
    background: var(--hl-card-bg);
    color: var(--hl-fg);
    border: 1px solid var(--hl-border);
    border-radius: 14px;
    padding: 10px;
    box-shadow: var(--hl-card-shadow);
    pointer-events: none;
    font-size: 12px;
    line-height: 1.4;
    opacity: 0;
    transition: opacity 80ms ease-out;
    will-change: transform, opacity;
  }
  .hl-popup.visible {
    opacity: 1;
  }
  .hl-popup[data-density="comfortable"] {
    padding: 12px;
    line-height: 1.5;
  }
  .hl-head {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 6px;
  }
  .hl-tag {
    font-family: "Cascadia Code", "SF Mono", Consolas, ui-monospace, monospace;
    font-weight: 600;
    font-size: 11px;
    letter-spacing: -0.01em;
    color: var(--hl-fg);
    background: var(--hl-pill-bg);
    border: 1px solid var(--hl-border);
    padding: 2px 9px;
    border-radius: 9999px;
  }
  .hl-badge-fragile {
    font-size: 10px;
    font-weight: 600;
    color: var(--hl-fragile);
    background: rgba(245, 158, 11, 0.14);
    padding: 2px 7px;
    border-radius: 9999px;
  }
  .hl-walk-hint {
    margin-left: auto;
    font-size: 9.5px;
    font-weight: 600;
    color: var(--hl-muted);
    opacity: 0.85;
  }
  .hl-idclass {
    font-family: "Cascadia Code", "SF Mono", Consolas, ui-monospace, monospace;
    font-size: 11px;
    color: var(--hl-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 155px;
  }
  .hl-name {
    font-weight: 600;
    font-size: 12.5px;
    letter-spacing: -0.015em;
    color: var(--hl-fg);
    margin-bottom: 5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hl-text {
    color: var(--hl-muted);
    font-size: 11px;
    margin-bottom: 5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hl-selector {
    font-family: "Cascadia Code", "SF Mono", Consolas, ui-monospace, monospace;
    font-size: 11px;
    background: var(--hl-code-bg);
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid var(--hl-border);
    word-break: break-all;
    color: var(--hl-fg);
  }
  .hl-meta {
    margin-top: 7px;
    font-size: 10.5px;
    font-weight: 500;
    color: var(--hl-muted);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .hl-meta-action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--hl-accent);
    font-weight: 600;
  }
  .hl-mouse-icon {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
  }
  .hl-toast {
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%) translateY(8px);
    background: var(--hl-bg);
    color: var(--hl-fg);
    border: 1px solid var(--hl-border);
    padding: 8px 16px;
    border-radius: 9999px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: -0.01em;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
    opacity: 0;
    pointer-events: none;
    transition: opacity 90ms ease-out, transform 90ms ease-out;
  }
  .hl-toast.error {
    border-color: var(--hl-error);
    color: var(--hl-error);
  }
  .hl-toast.visible {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
  .hl-manual {
    position: fixed;
    bottom: 20px;
    right: 20px;
    width: 340px;
    max-width: calc(100vw - 32px);
    background: var(--hl-bg);
    color: var(--hl-fg);
    border: 1px solid var(--hl-border);
    border-radius: 16px;
    padding: 12px;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.4);
    pointer-events: auto;
    display: none;
  }
  .hl-manual.visible {
    display: block;
  }
  .hl-manual-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
    font-size: 12px;
    font-weight: 600;
  }
  .hl-manual textarea {
    width: 100%;
    height: 84px;
    font-family: "JetBrains Mono", "SF Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    background: var(--hl-code-bg);
    color: var(--hl-fg);
    border: 1px solid var(--hl-border);
    border-radius: 10px;
    padding: 8px;
    resize: vertical;
  }
  .hl-btn {
    background: var(--hl-pill-bg);
    color: var(--hl-fg);
    border: 1px solid var(--hl-border);
    border-radius: 9999px;
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  .hl-btn-primary {
    background: var(--hl-accent);
    color: #ffffff;
    border-color: transparent;
  }
  .hl-tray {
    position: fixed;
    bottom: 16px;
    right: 16px;
    width: 288px;
    max-height: 228px;
    overflow: auto;
    background: var(--hl-bg);
    color: var(--hl-fg);
    border: 1px solid var(--hl-border);
    border-radius: 16px;
    padding: 10px;
    box-shadow: 0 14px 34px rgba(0, 0, 0, 0.4);
    pointer-events: auto;
    display: none;
    font-size: 11px;
  }
  .hl-tray.visible {
    display: block;
  }
  .hl-tray-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
    font-weight: 600;
  }
  .hl-tray-actions {
    display: flex;
    gap: 5px;
  }
  .hl-tray-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .hl-tray-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    background: var(--hl-code-bg);
    border: 1px solid var(--hl-border);
    border-radius: 8px;
  }
  .hl-tray-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .hl-highlight, .hl-popup, .hl-toast {
      transition: none !important;
    }
  }
`;

export interface OverlayCallbacks {
  onCopyAll: () => void;
  onClearTray: () => void;
  onRemoveTrayItem: (id: string) => void;
}

export class InspectLensOverlay {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private rootEl: HTMLDivElement | null = null;
  private highlightEl: HTMLDivElement | null = null;
  private measureEl: HTMLDivElement | null = null;
  private popupEl: HTMLDivElement | null = null;
  private toastEl: HTMLDivElement | null = null;
  private manualEl: HTMLDivElement | null = null;
  private manualTextarea: HTMLTextAreaElement | null = null;
  private trayEl: HTMLDivElement | null = null;
  private toastTimer: number | null = null;
  private callbacks: OverlayCallbacks;

  constructor(callbacks: OverlayCallbacks) {
    this.callbacks = callbacks;
  }

  getShadowRoot(): ShadowRoot | null {
    return this.shadow;
  }

  ensureMounted(settings: InspectLensSettings): void {
    if (this.host && this.host.isConnected) {
      this.applySettings(settings);
      return;
    }

    // Remove any stray host if somehow present
    const existing = document.querySelector('[data-inspectlens-host="true"]');
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.setAttribute('data-inspectlens-host', 'true');
    host.style.cssText =
      'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; contain: strict;';

    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = OVERLAY_CSS;

    const root = document.createElement('div');
    root.className = 'hl-root';
    root.setAttribute('data-theme', settings.theme);

    const highlight = document.createElement('div');
    highlight.className = 'hl-highlight';
    highlight.setAttribute('data-style', settings.highlightStyle);

    const measure = document.createElement('div');
    measure.className = 'hl-measure';

    const popup = document.createElement('div');
    popup.className = 'hl-popup';
    popup.setAttribute('data-density', settings.popupDensity);

    const toast = document.createElement('div');
    toast.className = 'hl-toast';

    const manual = document.createElement('div');
    manual.className = 'hl-manual';
    manual.innerHTML = `
      <div class="hl-manual-head">
        <span>Clipboard blocked — press Ctrl/Cmd+C</span>
        <button type="button" class="hl-btn" data-hl-close-manual>Close</button>
      </div>
      <textarea readonly></textarea>
    `;
    const manualTextarea = manual.querySelector('textarea') as HTMLTextAreaElement;
    manual.querySelector('[data-hl-close-manual]')?.addEventListener('click', () => {
      manual.classList.remove('visible');
    });

    const tray = document.createElement('div');
    tray.className = 'hl-tray';
    tray.innerHTML = `
      <div class="hl-tray-head">
        <span data-hl-tray-count>Selected (0)</span>
        <div class="hl-tray-actions">
          <button type="button" class="hl-btn hl-btn-primary" data-hl-copy-all>Copy All</button>
          <button type="button" class="hl-btn" data-hl-clear-tray>Clear</button>
        </div>
      </div>
      <div class="hl-tray-list"></div>
    `;
    tray.querySelector('[data-hl-copy-all]')?.addEventListener('click', () => {
      this.callbacks.onCopyAll();
    });
    tray.querySelector('[data-hl-clear-tray]')?.addEventListener('click', () => {
      this.callbacks.onClearTray();
    });

    root.append(highlight, measure, popup, toast, manual, tray);
    shadow.append(style, root);
    (document.documentElement || document.body).appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.rootEl = root;
    this.highlightEl = highlight;
    this.measureEl = measure;
    this.popupEl = popup;
    this.toastEl = toast;
    this.manualEl = manual;
    this.manualTextarea = manualTextarea;
    this.trayEl = tray;
  }

  applySettings(settings: InspectLensSettings): void {
    if (this.rootEl) this.rootEl.setAttribute('data-theme', settings.theme);
    if (this.highlightEl) {
      this.highlightEl.setAttribute('data-style', settings.highlightStyle);
    }
    if (this.popupEl) {
      this.popupEl.setAttribute('data-density', settings.popupDensity);
    }
  }

  updateHighlight(rect: RectBox, showMeasurements: boolean): void {
    if (!this.highlightEl || !this.measureEl) return;
    this.host?.setAttribute('data-active', 'true');
    this.highlightEl.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
    this.highlightEl.style.width = `${Math.max(0, rect.width)}px`;
    this.highlightEl.style.height = `${Math.max(0, rect.height)}px`;
    this.highlightEl.classList.add('visible');

    if (showMeasurements) {
      this.measureEl.textContent = `${rect.width} × ${rect.height}`;
      const mTop = rect.top >= 22 ? rect.top - 20 : rect.top + rect.height + 4;
      const mLeft = Math.max(4, Math.min(window.innerWidth - 90, rect.left));
      this.measureEl.style.transform = `translate3d(${mLeft}px, ${mTop}px, 0)`;
      this.measureEl.classList.add('visible');
    } else {
      this.measureEl.classList.remove('visible');
    }
  }

  updatePopup(
    snap: ElementSnapshot,
    cursorX: number,
    cursorY: number,
    settings: InspectLensSettings,
    forceDetailed = false,
  ): void {
    if (!this.popupEl) return;
    const idOrClass = snap.id
      ? `#${snap.id}`
      : snap.stableClasses[0]
        ? `.${snap.stableClasses[0]}`
        : '';

    const selectorText = formatCss(snap);
    const activeFormat: OutputFormat = forceDetailed ? 'detailed' : settings.defaultFormat;
    const formatted = formatSnapshot(snap, activeFormat, settings.tokenOptimization);
    const compact = formatCompact(snap, settings.tokenOptimization);
    const tokens = estimateTokens(formatted);
    const detailed = formatSnapshot(snap, 'detailed');
    const savedPct =
      activeFormat === 'compact' ? calculateSavingsPercent(compact, detailed) : 0;

    const fragileBadge =
      snap.selectors.confidence === 'fragile'
        ? `<span class="hl-badge-fragile">Fragile</span>`
        : '';

    const nameHtml = snap.accessibleName
      ? `<div class="hl-name">${escapeHtml(snap.accessibleName)}</div>`
      : '';

    const textHtml =
      snap.text && snap.text !== snap.accessibleName
        ? `<div class="hl-text">"${escapeHtml(snap.text)}"</div>`
        : '';

    const formatLabel =
      (activeFormat === 'compact' || activeFormat === 'json') &&
      settings.tokenOptimization !== 'medium'
        ? `${activeFormat.toUpperCase()} · ${settings.tokenOptimization.toUpperCase()}`
        : activeFormat.toUpperCase();
    const metaParts: string[] = [formatLabel];
    if (settings.showTokenEstimate) {
      metaParts.push(
        savedPct > 0
          ? `≈ ${tokens} tok (-${savedPct}%)`
          : `≈ ${tokens} tok (est)`,
      );
    }

    const mouseIconSvg = `<svg class="hl-mouse-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="1.5" width="9" height="13" rx="4.5"/><line x1="8" y1="4.2" x2="8" y2="6.8"/></svg>`;

    this.popupEl.innerHTML = `
      <div class="hl-head">
        <span class="hl-tag">&lt;${escapeHtml(snap.tag)}&gt;</span>
        ${idOrClass ? `<span class="hl-idclass">${escapeHtml(idOrClass)}</span>` : ''}
        ${fragileBadge}
        <span class="hl-walk-hint" title="ArrowUp / ArrowDown">↑↓</span>
      </div>
      ${nameHtml}
      ${textHtml}
      <div class="hl-selector">${escapeHtml(selectorText)}</div>
      <div class="hl-meta"><span>${escapeHtml(metaParts.join(' · '))}</span><span class="hl-meta-action">Click ${mouseIconSvg} to copy</span></div>
    `;

    this.popupEl.classList.add('visible');

    // Measure popup and place beside cursor without overlapping target
    const popRect = this.popupEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 14;

    let left = cursorX + gap;
    let top = cursorY + gap;

    if (settings.popupPlacement === 'top-left') {
      left = cursorX - popRect.width - gap;
      top = cursorY - popRect.height - gap;
    } else if (settings.popupPlacement === 'top-right') {
      left = cursorX + gap;
      top = cursorY - popRect.height - gap;
    } else if (settings.popupPlacement === 'bottom-left') {
      left = cursorX - popRect.width - gap;
      top = cursorY + gap;
    }

    // Flip at viewport edges
    if (left + popRect.width > vw - 8) {
      left = cursorX - popRect.width - gap;
    }
    if (left < 8) {
      left = 8;
    }
    if (top + popRect.height > vh - 8) {
      top = cursorY - popRect.height - gap;
    }
    if (top < 8) {
      top = 8;
    }

    this.popupEl.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }

  hideInspection(): void {
    this.host?.setAttribute('data-active', 'false');
    this.highlightEl?.classList.remove('visible');
    this.measureEl?.classList.remove('visible');
    this.popupEl?.classList.remove('visible');
  }

  showToast(message: string, isError = false): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('error', isError);
    this.toastEl.classList.add('visible');

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl?.classList.remove('visible');
      this.toastTimer = null;
    }, 1800);
  }

  showManualCopy(text: string): void {
    if (!this.manualEl || !this.manualTextarea) return;
    this.manualTextarea.value = text;
    this.manualEl.classList.add('visible');
    this.manualTextarea.focus({ preventScroll: true });
    this.manualTextarea.select();
  }

  updateTray(items: MultiSelectItem[]): void {
    if (!this.trayEl) return;
    const countEl = this.trayEl.querySelector('[data-hl-tray-count]');
    const listEl = this.trayEl.querySelector('.hl-tray-list');
    if (!countEl || !listEl) return;

    if (items.length === 0) {
      this.trayEl.classList.remove('visible');
      listEl.innerHTML = '';
      return;
    }

    countEl.textContent = `Selected (${items.length})`;
    listEl.innerHTML = items
      .map(
        (item, idx) => `
      <div class="hl-tray-item">
        <span class="hl-tray-label">${idx + 1}. &lt;${escapeHtml(item.snapshot.tag)}&gt; ${escapeHtml(item.label || item.selector)}</span>
        <button type="button" class="hl-btn" data-hl-remove="${escapeHtml(item.id)}">×</button>
      </div>
    `,
      )
      .join('');

    listEl.querySelectorAll('[data-hl-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-hl-remove');
        if (id) this.callbacks.onRemoveTrayItem(id);
      });
    });

    this.trayEl.classList.add('visible');
  }

  destroy(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.rootEl = null;
    this.highlightEl = null;
    this.measureEl = null;
    this.popupEl = null;
    this.toastEl = null;
    this.manualEl = null;
    this.manualTextarea = null;
    this.trayEl = null;
  }
}
