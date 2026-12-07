export interface ClipboardWriteResult {
  ok: boolean;
  method: 'navigator' | 'execCommand' | 'background' | 'failed';
}

function tryExecCommandInShadowRoot(
  text: string,
  shadowRoot: ShadowRoot | null,
): boolean {
  if (!shadowRoot || typeof document.execCommand !== 'function') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.cssText =
    'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;';

  const previousActive = document.activeElement as HTMLElement | null;
  try {
    shadowRoot.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
    if (previousActive && typeof previousActive.focus === 'function') {
      try {
        previousActive.focus({ preventScroll: true });
      } catch {
        // ignore focus restore failure
      }
    }
  }
}

/**
 * 4-tier clipboard ladder:
 * 1. navigator.clipboard.writeText inside user gesture
 * 2. execCommand('copy') using a temporary textarea inside the overlay shadow root
 * 3. Background / Chromium offscreen document write
 * 4. Caller shows manual-copy panel
 */
export async function copyTextWithLadder(
  text: string,
  shadowRoot: ShadowRoot | null,
): Promise<ClipboardWriteResult> {
  // 1. navigator.clipboard.writeText
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'navigator' };
    } catch {
      // Fall through to execCommand
    }
  }

  // 2. execCommand('copy') inside shadow root
  if (tryExecCommandInShadowRoot(text, shadowRoot)) {
    return { ok: true, method: 'execCommand' };
  }

  // 3. Background / offscreen document
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'INSPECTLENS_COPY_BACKGROUND',
      text,
    })) as { ok?: boolean } | undefined;
    if (res?.ok) {
      return { ok: true, method: 'background' };
    }
  } catch {
    // Fall through to manual panel
  }

  return { ok: false, method: 'failed' };
}
