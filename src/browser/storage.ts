import { DEFAULT_SETTINGS, type HistoryItem, type InspectLensSettings } from '../core/types';

const SETTINGS_KEY = 'inspectlens_settings';
const HISTORY_KEY = 'inspectlens_history';
const ONBOARDED_KEY = 'inspectlens_onboarded';
const MAX_HISTORY = 20;

export async function getSettings(): Promise<InspectLensSettings> {
  try {
    const res = await browser.storage.local.get(SETTINGS_KEY);
    const stored = res[SETTINGS_KEY] as Partial<InspectLensSettings> | undefined;
    return { ...DEFAULT_SETTINGS, ...(stored || {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(
  patch: Partial<InspectLensSettings>,
): Promise<InspectLensSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await browser.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function replaceSettings(
  next: InspectLensSettings,
): Promise<InspectLensSettings> {
  const merged = { ...DEFAULT_SETTINGS, ...next };
  await browser.storage.local.set({ [SETTINGS_KEY]: merged });
  return merged;
}

export async function getHistory(): Promise<HistoryItem[]> {
  try {
    const res = await browser.storage.local.get(HISTORY_KEY);
    const items = res[HISTORY_KEY] as HistoryItem[] | undefined;
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function addHistoryItem(item: HistoryItem): Promise<HistoryItem[]> {
  const settings = await getSettings();
  if (!settings.historyEnabled) return [];
  const current = await getHistory();
  const deduped = current.filter((h) => h.output !== item.output);
  const next = [item, ...deduped].slice(0, MAX_HISTORY);
  await browser.storage.local.set({ [HISTORY_KEY]: next });
  return next;
}

export async function clearHistory(): Promise<void> {
  await browser.storage.local.set({ [HISTORY_KEY]: [] });
}

export async function isOnboarded(): Promise<boolean> {
  try {
    const res = await browser.storage.local.get(ONBOARDED_KEY);
    return Boolean(res[ONBOARDED_KEY]);
  } catch {
    return false;
  }
}

export async function markOnboarded(): Promise<void> {
  await browser.storage.local.set({ [ONBOARDED_KEY]: true });
}

export function subscribeSettings(
  cb: (settings: InspectLensSettings) => void,
): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string,
  ) => {
    if (areaName !== 'local') return;
    if (changes[SETTINGS_KEY]) {
      const val = changes[SETTINGS_KEY].newValue as Partial<InspectLensSettings> | undefined;
      cb({ ...DEFAULT_SETTINGS, ...(val || {}) });
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}
