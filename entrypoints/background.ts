import type { ExtensionMessage } from '../src/browser/messages';
import { addHistoryItem, getSettings, isOnboarded, saveSettings } from '../src/browser/storage';
import { DEFAULT_SETTINGS } from '../src/core/types';

let offscreenCreating: Promise<void> | null = null;

async function ensureOffscreenDocument(): Promise<boolean> {
  const offscreenApi = (globalThis as unknown as {
    chrome?: {
      offscreen?: {
        hasDocument?: () => Promise<boolean>;
        createDocument?: (opts: {
          url: string;
          reasons: string[];
          justification: string;
        }) => Promise<void>;
      };
    };
  }).chrome?.offscreen;

  if (!offscreenApi?.createDocument) return false;

  try {
    if (offscreenApi.hasDocument && (await offscreenApi.hasDocument())) {
      return true;
    }
    if (!offscreenCreating) {
      offscreenCreating = offscreenApi.createDocument({
        url: browser.runtime.getURL('/offscreen.html'),
        reasons: ['CLIPBOARD'],
        justification: 'Fallback clipboard write when page/iframe contexts deny clipboard access.',
      });
    }
    await offscreenCreating;
    offscreenCreating = null;
    return true;
  } catch {
    offscreenCreating = null;
    return false;
  }
}

async function copyInBackground(text: string): Promise<boolean> {
  // Try Chromium offscreen document first
  const hasOffscreen = await ensureOffscreenDocument();
  if (hasOffscreen) {
    try {
      const res = (await browser.runtime.sendMessage({
        type: 'INSPECTLENS_OFFSCREEN_COPY',
        text,
      })) as { ok?: boolean } | undefined;
      if (res?.ok) return true;
    } catch {
      // fall through
    }
  }

  // Fallback: navigator.clipboard in background (works in Firefox event pages)
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async (details) => {
    const current = await getSettings();
    await saveSettings({ ...DEFAULT_SETTINGS, ...current });

    if (details.reason === 'install') {
      const done = await isOnboarded();
      if (!done) {
        try {
          await browser.tabs.create({
            url: browser.runtime.getURL('/options.html?onboarding=1'),
          });
        } catch {
          // Ignore if tabs API is restricted
        }
      }
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const msg = message as ExtensionMessage | undefined;
    if (!msg) return false;

    if (msg.type === 'INSPECTLENS_COPY_BACKGROUND') {
      copyInBackground(msg.text)
        .then((ok) => sendResponse({ ok }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'INSPECTLENS_ADD_HISTORY') {
      addHistoryItem(msg.item)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    return false;
  });
});
