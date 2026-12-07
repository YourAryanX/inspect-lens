import type { ExtensionMessage } from '../../src/browser/messages';

browser.runtime.onMessage.addListener(
  (message: unknown, _sender, sendResponse) => {
    const msg = message as ExtensionMessage | undefined;
    if (!msg || msg.type !== 'INSPECTLENS_OFFSCREEN_COPY') return false;

    const textarea = document.getElementById('clip') as HTMLTextAreaElement | null;
    if (!textarea) {
      sendResponse({ ok: false });
      return false;
    }

    try {
      textarea.value = msg.text;
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      sendResponse({ ok });
    } catch {
      sendResponse({ ok: false });
    }
    return false;
  },
);
