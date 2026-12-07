import {
  clearHistory,
  getSettings,
  isOnboarded,
  markOnboarded,
  replaceSettings,
  saveSettings,
} from '../../src/browser/storage';
import type { InspectLensSettings, TokenOptimizationLevel } from '../../src/core/types';
import { initTooltips } from '../../src/ui/tooltip';

const RESERVED_SHORTCUTS = new Set([
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Ctrl+F',
  'Ctrl+T',
  'Ctrl+W',
  'Ctrl+R',
  'Meta+C',
  'Meta+V',
  'Meta+X',
  'Meta+F',
  'Meta+T',
  'Meta+W',
  'Meta+R',
]);

function showSaved(msg = 'Saved'): void {
  const el = document.getElementById('statusToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  window.setTimeout(() => {
    el.classList.remove('visible');
  }, 1400);
}

function parseCsv(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function renderOrigins(
  origins: string[],
  onRemove: (origin: string) => void,
): void {
  const list = document.getElementById('disabledOriginsList');
  if (!list) return;
  list.innerHTML = '';
  for (const origin of origins) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = origin;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary';
    btn.textContent = 'Remove';
    btn.addEventListener('click', () => onRemove(origin));
    li.append(span, btn);
    list.appendChild(li);
  }
}

function updateLivePreview(s: InspectLensSettings): void {
  const highlight = document.getElementById('previewHighlight');
  const measure = document.getElementById('previewMeasure');
  const card = document.getElementById('previewCard');
  const selector = document.getElementById('previewSelector');
  const metaLeft = document.getElementById('previewMetaLeft');

  if (highlight) highlight.setAttribute('data-style', s.highlightStyle);
  if (measure) measure.classList.toggle('hidden', !s.showMeasurements);
  if (card) card.setAttribute('data-density', s.popupDensity);

  const previewSelectors: Record<InspectLensSettings['defaultFormat'], string> = {
    compact: '[data-testid="save-changes"]',
    css: '[data-testid="save-changes"]',
    xpath: '//button[@id="save-btn"]',
    playwright: 'getByTestId("save-changes")',
    detailed: '[data-testid="save-changes"]',
    json: '"css": "[data-testid=\\"save-changes\\"]"',
  };
  if (selector) selector.textContent = previewSelectors[s.defaultFormat];

  if (metaLeft) {
    const fmt =
      (s.defaultFormat === 'compact' || s.defaultFormat === 'json') &&
      s.tokenOptimization !== 'medium'
        ? `${s.defaultFormat.toUpperCase()} · ${s.tokenOptimization.toUpperCase()}`
        : s.defaultFormat.toUpperCase();
    if (!s.showTokenEstimate) {
      metaLeft.textContent = fmt;
    } else if (s.defaultFormat === 'compact') {
      const tok =
        s.tokenOptimization === 'high'
          ? '≈ 14 tok (-82%)'
          : s.tokenOptimization === 'low'
            ? '≈ 68 tok (-12%)'
            : '≈ 24 tok (-68%)';
      metaLeft.textContent = `${fmt} · ${tok}`;
    } else {
      metaLeft.textContent = `${fmt} · ≈ 36 tok (est)`;
    }
  }
}

function formatKeyCombo(e: KeyboardEvent): string | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.metaKey) mods.push('Meta');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');

  if (['Control', 'Meta', 'Alt', 'Shift'].includes(e.key)) return null;
  if (mods.length === 0) return null;

  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return [...mods, key].join('+');
}

async function init(): Promise<void> {
  let settings = await getSettings();
  document.documentElement.setAttribute('data-theme', settings.theme);
  initTooltips();

  const params = new URLSearchParams(window.location.search);
  const onboardingCard = document.getElementById('onboardingCard');
  const alreadyOnboarded = await isOnboarded();
  if (params.get('onboarding') === '1' || !alreadyOnboarded) {
    onboardingCard?.classList.remove('hidden');
  }
  document.getElementById('dismissOnboarding')?.addEventListener('click', async () => {
    await markOnboarded();
    onboardingCard?.classList.add('hidden');
  });

  const checkboxIds: (keyof InspectLensSettings)[] = [
    'enabled',
    'includeParentContext',
    'showMeasurements',
    'multiSelectEnabled',
    'autoClearMultiSelect',
    'showTokenEstimate',
    'allowWebsiteInteraction',
    'historyEnabled',
  ];

  const selectIds: (keyof InspectLensSettings)[] = [
    'activationKey',
    'theme',
    'popupPlacement',
    'highlightStyle',
    'popupDensity',
    'multiSelectKey',
    'defaultFormat',
    'batchFormat',
  ];

  const shortcutIds: (keyof InspectLensSettings)[] = [
    'toggleShortcut',
    'copyCurrentShortcut',
    'toggleDetailsShortcut',
  ];

  const csvIds: (keyof InspectLensSettings)[] = [
    'testIdAttributes',
    'attributeAllowList',
    'attributeDenyList',
  ];

  const tokenOptBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#tokenOptControl .seg-btn'),
  );
  function syncTokenOptUI(level: TokenOptimizationLevel): void {
    for (const btn of tokenOptBtns) {
      const active = btn.dataset.opt === level;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    }
  }

  function populateForm(s: InspectLensSettings): void {
    for (const id of checkboxIds) {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el) el.checked = Boolean(s[id]);
    }
    for (const id of selectIds) {
      const el = document.getElementById(id) as HTMLSelectElement | null;
      if (el) el.value = String(s[id]);
    }
    syncTokenOptUI(s.tokenOptimization);
    for (const btn of tokenOptBtns) {
    btn.addEventListener('click', async () => {
      const level = btn.dataset.opt as TokenOptimizationLevel | undefined;
      if (!level) return;
      settings = await saveSettings({ tokenOptimization: level });
      syncTokenOptUI(level);
      updateLivePreview(settings);
      showSaved(`Token optimization: ${level}`);
    });
  }

  for (const id of shortcutIds) {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el) el.value = String(s[id]);
    }
    for (const id of csvIds) {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el) el.value = (s[id] as string[]).join(', ');
    }
    renderOrigins(s.disabledOrigins, async (origin) => {
      settings = await saveSettings({
        disabledOrigins: settings.disabledOrigins.filter((o) => o !== origin),
      });
      populateForm(settings);
      showSaved('Site re-enabled');
    });
    updateLivePreview(s);
  }

  populateForm(settings);

  for (const id of checkboxIds) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    el?.addEventListener('change', async () => {
      settings = await saveSettings({ [id]: el.checked });
      updateLivePreview(settings);
      showSaved();
    });
  }

  for (const id of selectIds) {
    const el = document.getElementById(id) as HTMLSelectElement | null;
    el?.addEventListener('change', async () => {
      settings = await saveSettings({ [id]: el.value });
      if (id === 'theme') {
        document.documentElement.setAttribute('data-theme', settings.theme);
      }
      updateLivePreview(settings);
      showSaved();
    });
  }

  for (const btn of tokenOptBtns) {
    btn.addEventListener('click', async () => {
      const level = btn.dataset.opt as TokenOptimizationLevel | undefined;
      if (!level) return;
      settings = await saveSettings({ tokenOptimization: level });
      syncTokenOptUI(level);
      updateLivePreview(settings);
      showSaved(`Token optimization: ${level}`);
    });
  }

  for (const id of shortcutIds) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) continue;

    el.addEventListener('focus', () => {
      el.classList.add('recording');
      el.dataset.prevValue = el.value;
      el.value = 'Press shortcut keys… (Esc to cancel)';
    });

    el.addEventListener('blur', () => {
      el.classList.remove('recording');
      if (el.value.startsWith('Press shortcut')) {
        el.value = el.dataset.prevValue || String(settings[id]);
      }
    });

    el.addEventListener('keydown', async (e) => {
      e.preventDefault();
      if (e.key === 'Escape') {
        el.value = el.dataset.prevValue || String(settings[id]);
        el.blur();
        return;
      }
      const combo = formatKeyCombo(e);
      if (!combo) return;
      if (RESERVED_SHORTCUTS.has(combo)) {
        showSaved(`${combo} is a reserved browser shortcut`);
        return;
      }
      el.value = combo;
      el.dataset.prevValue = combo;
      settings = await saveSettings({ [id]: combo });
      el.blur();
      showSaved(`Shortcut set to ${combo}`);
    });
  }

  for (const id of csvIds) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    el?.addEventListener('change', async () => {
      settings = await saveSettings({ [id]: parseCsv(el.value) });
      showSaved();
    });
  }

  document.getElementById('addOriginBtn')?.addEventListener('click', async () => {
    const input = document.getElementById('newOriginInput') as HTMLInputElement | null;
    const raw = input?.value.trim();
    if (!raw) return;
    try {
      const origin = new URL(raw).origin;
      if (!settings.disabledOrigins.includes(origin)) {
        settings = await saveSettings({
          disabledOrigins: [...settings.disabledOrigins, origin],
        });
        populateForm(settings);
        showSaved('Site added');
      }
      if (input) input.value = '';
    } catch {
      showSaved('Invalid URL (use https://example.com)');
    }
  });

  document.getElementById('clearHistoryBtn')?.addEventListener('click', async () => {
    await clearHistory();
    showSaved('History cleared');
  });

  document.getElementById('exportBtn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inspectlens-settings.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  const importFile = document.getElementById('importFile') as HTMLInputElement | null;
  document.getElementById('importBtn')?.addEventListener('click', () => {
    importFile?.click();
  });
  importFile?.addEventListener('change', async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as InspectLensSettings;
      settings = await replaceSettings(parsed);
      document.documentElement.setAttribute('data-theme', settings.theme);
      populateForm(settings);
      showSaved('Settings imported');
    } catch {
      showSaved('Invalid JSON file');
    }
  });
}

void init();
