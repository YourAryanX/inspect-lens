import { clearHistory, getHistory, getSettings, saveSettings } from '../../src/browser/storage';
import { resolveActivationModifier } from '../../src/core/state-machine';
import type {
  HistoryItem,
  InspectLensSettings,
  OutputFormat,
  TokenOptimizationLevel,
} from '../../src/core/types';
import { initTooltips } from '../../src/ui/tooltip';

const isMac =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

function formatKeyLabel(settings: InspectLensSettings): string {
  const mod = resolveActivationModifier(settings.activationKey, isMac);
  if (mod === 'meta') return 'Cmd';
  if (mod === 'alt') return 'Alt';
  return 'Ctrl';
}

function showToast(msg: string): void {
  const el = document.getElementById('popupToast');
  if (!el) return;
  el.textContent = msg;
  window.setTimeout(() => {
    if (el.textContent === msg) el.textContent = '';
  }, 1600);
}

function renderHistory(items: HistoryItem[]): void {
  const list = document.getElementById('historyList');
  if (!list) return;
  if (items.length === 0) {
    list.innerHTML = '<div class="empty">No recent copies yet.</div>';
    return;
  }

  list.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-item';

    const top = document.createElement('div');
    top.className = 'history-top';
    const title = document.createElement('span');
    title.textContent = `<${item.tag}> ${item.label}`;
    const meta = document.createElement('span');
    meta.textContent = `${item.format} · ≈${item.tokenEstimate}t`;
    top.append(title, meta);

    const sel = document.createElement('div');
    sel.className = 'history-selector';
    sel.textContent = item.selector;

    btn.append(top, sel);
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(item.output);
        showToast('Copied to clipboard ✓');
      } catch {
        showToast('Copy failed in popup');
      }
    });
    list.appendChild(btn);
  }
}

async function init(): Promise<void> {
  let settings = await getSettings();
  document.documentElement.setAttribute('data-theme', settings.theme);
  initTooltips();

  let currentOrigin: string | null = null;
  try {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    const url = tabs[0]?.url;
    if (url && /^https?:/i.test(url)) {
      currentOrigin = new URL(url).origin;
    }
  } catch {
    currentOrigin = null;
  }

  const keyLabel = formatKeyLabel(settings);
  const keyBadge = document.getElementById('keyBadge');
  const guideKey = document.getElementById('guideKey');
  if (keyBadge) keyBadge.textContent = `Hold ${keyLabel} + Hover + Click`;
  if (guideKey) guideKey.textContent = keyLabel;

  const pills = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#formatPills .pill-chip'),
  );
  const tokenOptControl = document.getElementById('tokenOptControl');
  const tokenOptBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#tokenOptControl .seg-btn'),
  );

  function syncFormatPills(active: OutputFormat): void {
    for (const pill of pills) {
      const isMatch = pill.dataset.format === active;
      pill.classList.toggle('active', isMatch);
      pill.setAttribute('aria-checked', String(isMatch));
    }
    const usesOpt = active === 'compact' || active === 'json';
    tokenOptControl?.classList.toggle('dimmed', !usesOpt);
  }

  function syncTokenOpt(level: TokenOptimizationLevel): void {
    for (const btn of tokenOptBtns) {
      const isMatch = btn.dataset.opt === level;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-checked', String(isMatch));
    }
  }

  syncFormatPills(settings.defaultFormat);
  syncTokenOpt(settings.tokenOptimization);

  for (const pill of pills) {
    pill.addEventListener('click', async () => {
      const fmt = pill.dataset.format as OutputFormat | undefined;
      if (!fmt) return;
      settings = await saveSettings({ defaultFormat: fmt });
      syncFormatPills(fmt);
      showToast(`Format: ${fmt.toUpperCase()}`);
    });
  }

  for (const btn of tokenOptBtns) {
    btn.addEventListener('click', async () => {
      const level = btn.dataset.opt as TokenOptimizationLevel | undefined;
      if (!level) return;
      settings = await saveSettings({ tokenOptimization: level });
      syncTokenOpt(level);
      showToast(`Token Opt: ${level.toUpperCase()}`);
    });
  }

  const statusLabel = document.getElementById('siteStatusLabel');
  const originEl = document.getElementById('siteOrigin');
  const toggleBtn = document.getElementById('toggleSiteBtn');

  function updateStatusUI(): void {
    const siteDisabled =
      !settings.enabled ||
      (currentOrigin !== null && settings.disabledOrigins.includes(currentOrigin));
    if (statusLabel) {
      statusLabel.textContent = siteDisabled ? 'Paused' : 'Active';
    }
    if (originEl) {
      originEl.textContent = currentOrigin || 'Global status';
    }
    if (toggleBtn) {
      toggleBtn.textContent = siteDisabled ? 'Enable' : 'Pause';
    }
  }

  updateStatusUI();

  toggleBtn?.addEventListener('click', async () => {
    if (currentOrigin) {
      const exists = settings.disabledOrigins.includes(currentOrigin);
      const nextOrigins = exists
        ? settings.disabledOrigins.filter((o) => o !== currentOrigin)
        : [...settings.disabledOrigins, currentOrigin];
      settings = await saveSettings({ disabledOrigins: nextOrigins });
    } else {
      settings = await saveSettings({ enabled: !settings.enabled });
    }
    updateStatusUI();
  });

  document.getElementById('openOptions')?.addEventListener('click', () => {
    void browser.runtime.openOptionsPage();
  });

  document.getElementById('clearHistoryBtn')?.addEventListener('click', async () => {
    await clearHistory();
    renderHistory([]);
    showToast('History cleared');
  });

  const history = await getHistory();
  renderHistory(history);
}

void init();
