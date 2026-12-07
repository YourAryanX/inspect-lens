import { copyTextWithLadder } from '../src/browser/clipboard';
import type { ExtensionMessage } from '../src/browser/messages';
import { InspectLensOverlay } from '../src/browser/overlay';
import { getSettings, subscribeSettings } from '../src/browser/storage';
import { analyzeElement } from '../src/core/element-analyzer';
import { detectElementAtPoint, walkElementHierarchy } from '../src/core/element-detector';
import {
  formatBatch,
  formatCompact,
  formatDetailed,
  formatSnapshot,
} from '../src/core/formatters';
import {
  ActivationStateMachine,
  isModifierPressed,
  resolveActivationModifier,
} from '../src/core/state-machine';
import { estimateTokens } from '../src/core/token-estimator';
import {
  DEFAULT_SETTINGS,
  type ElementSnapshot,
  type HistoryItem,
  type InspectLensSettings,
  type MultiSelectItem,
} from '../src/core/types';

function matchesShortcut(e: KeyboardEvent, shortcut: string): boolean {
  if (!shortcut) return false;
  const parts = shortcut
    .split('+')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) return false;

  const keyPart = parts[parts.length - 1];
  const needCtrl = parts.includes('ctrl') || parts.includes('control');
  const needMeta = parts.includes('meta') || parts.includes('cmd');
  const needAlt = parts.includes('alt');
  const needShift = parts.includes('shift');

  if (e.ctrlKey !== needCtrl) return false;
  if (e.metaKey !== needMeta) return false;
  if (e.altKey !== needAlt) return false;
  if (e.shiftKey !== needShift) return false;

  return e.key.toLowerCase() === keyPart;
}

const CAPTURE_EVENTS = [
  'pointerdown',
  'mousedown',
  'pointerup',
  'mouseup',
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
  'dragstart',
] as const;

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  runAt: 'document_idle',

  main() {
    const isMac =
      typeof navigator !== 'undefined' &&
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

    let settings: InspectLensSettings = { ...DEFAULT_SETTINGS };
    const stateMachine = new ActivationStateMachine(500);

    let activeListenersAttached = false;
    let captureListenersAttached = false;
    let rafId: number | null = null;
    let pendingPointer: { x: number; y: number; mods: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean } } | null = null;
    let lastCursorX = 0;
    let lastCursorY = 0;
    let lastTarget: Element | null = null;
    let lastSnapshot: ElementSnapshot | null = null;
    let forceDetailedPreview = false;
    let lastHandledDownAt = 0;
    let multiSelectItems: MultiSelectItem[] = [];
    let gestureCleanupTimer: number | null = null;

    const overlay = new InspectLensOverlay({
      onCopyAll: () => {
        void copyMultiSelectBatch();
      },
      onClearTray: () => {
        multiSelectItems = [];
        overlay.updateTray(multiSelectItems);
      },
      onRemoveTrayItem: (id: string) => {
        multiSelectItems = multiSelectItems.filter((item) => item.id !== id);
        overlay.updateTray(multiSelectItems);
      },
    });

    function isSiteDisabled(): boolean {
      if (!settings.enabled) return true;
      try {
        return settings.disabledOrigins.includes(window.location.origin);
      } catch {
        return false;
      }
    }

    function targetModifier() {
      return resolveActivationModifier(settings.activationKey, isMac);
    }

    function attachCaptureListeners(): void {
      if (captureListenersAttached) return;
      for (const evt of CAPTURE_EVENTS) {
        window.addEventListener(evt, onCapturePointerEvent, { capture: true, passive: false });
      }
      captureListenersAttached = true;
    }

    function detachCaptureListeners(): void {
      if (!captureListenersAttached) return;
      for (const evt of CAPTURE_EVENTS) {
        window.removeEventListener(evt, onCapturePointerEvent, { capture: true });
      }
      captureListenersAttached = false;
    }

    function attachActiveListeners(): void {
      if (activeListenersAttached) return;
      window.addEventListener('mousemove', onMouseMove, { capture: true, passive: true });
      window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', onScrollOrResize, { passive: true });
      document.documentElement?.addEventListener('mouseleave', onPointerLeaveWindow, { passive: true });
      attachCaptureListeners();
      activeListenersAttached = true;
    }

    function detachActiveListeners(): void {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      pendingPointer = null;

      if (activeListenersAttached) {
        window.removeEventListener('mousemove', onMouseMove, { capture: true });
        window.removeEventListener('scroll', onScrollOrResize, { capture: true });
        window.removeEventListener('resize', onScrollOrResize);
        document.documentElement?.removeEventListener('mouseleave', onPointerLeaveWindow);
        activeListenersAttached = false;
      }

      // Keep capture listeners only while a click gesture is mid-flight (~500ms)
      if (!stateMachine.isGestureSuppressed(performance.now())) {
        detachCaptureListeners();
      }
    }

    function forceDeactivate(): void {
      stateMachine.forceIdle();
      lastTarget = null;
      lastSnapshot = null;
      forceDetailedPreview = false;
      overlay.hideInspection();
      detachActiveListeners();
    }

    function getFrameLabel(): string {
      if (window.top === window.self) return '';
      try {
        return window.location.origin + window.location.pathname;
      } catch {
        return 'iframe';
      }
    }

    function inspectElement(el: Element, shadowHostChain: Element[], inClosedShadowDom: boolean, promotedFromSvg: boolean): void {
      if (!el.isConnected) {
        lastTarget = null;
        lastSnapshot = null;
        overlay.hideInspection();
        return;
      }

      if (el !== lastTarget || !lastSnapshot) {
        lastTarget = el;
        lastSnapshot = analyzeElement(
          {
            element: el,
            shadowHostChain,
            inOpenShadowDom: shadowHostChain.length > 0,
            inClosedShadowDom,
            iframeElement: null,
            promotedFromSvg,
          },
          settings,
          {
            currentOrigin: window.location.origin,
            frameLabel: getFrameLabel(),
          },
        );
      } else {
        const rect = el.getBoundingClientRect();
        lastSnapshot.rect = {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      }

      overlay.ensureMounted(settings);
      overlay.updateHighlight(lastSnapshot.rect, settings.showMeasurements);
      overlay.updatePopup(
        lastSnapshot,
        lastCursorX,
        lastCursorY,
        settings,
        forceDetailedPreview,
      );
    }

    function runDetectionAt(x: number, y: number): void {
      try {
        const detected = detectElementAtPoint(document, x, y);
        if (!detected) {
          lastTarget = null;
          lastSnapshot = null;
          overlay.hideInspection();
          return;
        }
        inspectElement(
          detected.element,
          detected.shadowHostChain,
          detected.inClosedShadowDom,
          detected.promotedFromSvg,
        );
      } catch {
        forceDeactivate();
      }
    }

    async function performCopyText(text: string, snap?: ElementSnapshot): Promise<void> {
      overlay.ensureMounted(settings);
      const res = await copyTextWithLadder(text, overlay.getShadowRoot());
      if (res.ok) {
        overlay.showToast('Copied to clipboard ✓');
        if (snap && settings.historyEnabled) {
          const item: HistoryItem = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: Date.now(),
            origin: window.location.origin,
            format: forceDetailedPreview ? 'detailed' : settings.defaultFormat,
            output: text,
            tag: snap.tag,
            label: snap.accessibleName || snap.id || snap.stableClasses[0] || snap.tag,
            selector: snap.selectors.css,
            tokenEstimate: estimateTokens(text),
          };
          browser.runtime
            .sendMessage({ type: 'INSPECTLENS_ADD_HISTORY', item } satisfies ExtensionMessage)
            .catch(() => {});
        }
      } else {
        overlay.showToast('Clipboard blocked — copy manually below', true);
        overlay.showManualCopy(text);
      }
    }

    async function copyMultiSelectBatch(): Promise<void> {
      if (multiSelectItems.length === 0) return;
      const text = formatBatch(multiSelectItems, settings.batchFormat);
      await performCopyText(text);
      if (settings.autoClearMultiSelect) {
        multiSelectItems = [];
        overlay.updateTray(multiSelectItems);
      }
    }

    function handleElementSelection(isMultiSelectClick: boolean): void {
      if (!lastSnapshot) {
        runDetectionAt(lastCursorX, lastCursorY);
      }
      const snap = lastSnapshot;
      if (!snap) return;

      if (isMultiSelectClick && settings.multiSelectEnabled) {
        const compact = formatCompact(snap, settings.tokenOptimization);
        const detailed = formatDetailed(snap);
        const item: MultiSelectItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          snapshot: snap,
          compact,
          detailed,
          label: snap.accessibleName || snap.id || snap.stableClasses[0] || snap.tag,
          selector: snap.selectors.css,
        };
        multiSelectItems = [...multiSelectItems, item];
        overlay.ensureMounted(settings);
        overlay.updateTray(multiSelectItems);
        overlay.showToast(`Added (${multiSelectItems.length})`);
        return;
      }

      const format = forceDetailedPreview ? 'detailed' : settings.defaultFormat;
      const output = formatSnapshot(snap, format, settings.tokenOptimization);
      void performCopyText(output, snap);
    }

    function onCapturePointerEvent(event: Event): void {
      try {
        // Never intercept clicks on our own overlay tray or manual-copy panel
        const target = event.target as Element | null;
        if (target?.getAttribute?.('data-inspectlens-host') === 'true') {
          return;
        }

        const now = performance.now();
        const isSuppressedGesture = stateMachine.isGestureSuppressed(now);

        if (!stateMachine.isActive() && !isSuppressedGesture) {
          detachCaptureListeners();
          return;
        }

        if (settings.allowWebsiteInteraction) {
          // Optional mode: only copy on down without blocking website
          if (event.type === 'pointerdown' || event.type === 'mousedown') {
            const pe = event as PointerEvent | MouseEvent;
            if (pe.button === 0 || pe.button === 2) {
              if (now - lastHandledDownAt > 60) {
                lastHandledDownAt = now;
                lastCursorX = pe.clientX;
                lastCursorY = pe.clientY;
                const isMulti =
                  settings.multiSelectKey === 'shift' ? pe.shiftKey : pe.altKey;
                handleElementSelection(isMulti);
              }
            }
          }
          return;
        }

        // Default strict suppression: block navigation, forms, context menus
        event.preventDefault();
        event.stopImmediatePropagation();

        if (event.type === 'pointerdown' || event.type === 'mousedown') {
          const pe = event as PointerEvent | MouseEvent;
          if (pe.button !== 0 && pe.button !== 2) return;

          if (now - lastHandledDownAt > 60) {
            lastHandledDownAt = now;
            stateMachine.beginGesture(now);

            if (gestureCleanupTimer !== null) {
              window.clearTimeout(gestureCleanupTimer);
            }
            gestureCleanupTimer = window.setTimeout(() => {
              gestureCleanupTimer = null;
              if (!stateMachine.isActive()) {
                detachCaptureListeners();
              }
            }, 520);

            lastCursorX = pe.clientX;
            lastCursorY = pe.clientY;
            const isMulti =
              settings.multiSelectKey === 'shift' ? pe.shiftKey : pe.altKey;
            handleElementSelection(isMulti);
          }
        }
      } catch {
        forceDeactivate();
      }
    }

    function onMouseMove(event: MouseEvent): void {
      try {
        lastCursorX = event.clientX;
        lastCursorY = event.clientY;

        const nextState = stateMachine.onPointerMove(
          {
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
          },
          targetModifier(),
        );

        if (nextState !== 'ACTIVE') {
          forceDeactivate();
          return;
        }

        pendingPointer = {
          x: event.clientX,
          y: event.clientY,
          mods: {
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
          },
        };

        if (rafId === null) {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            if (!pendingPointer || !stateMachine.isActive()) return;
            const pt = pendingPointer;
            pendingPointer = null;
            runDetectionAt(pt.x, pt.y);
          });
        }
      } catch {
        forceDeactivate();
      }
    }

    function onScrollOrResize(): void {
      try {
        if (!stateMachine.isActive() || !lastTarget || !lastSnapshot) return;
        if (!lastTarget.isConnected) {
          lastTarget = null;
          lastSnapshot = null;
          overlay.hideInspection();
          return;
        }
        const rect = lastTarget.getBoundingClientRect();
        lastSnapshot.rect = {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
        overlay.updateHighlight(lastSnapshot.rect, settings.showMeasurements);
      } catch {
        forceDeactivate();
      }
    }

    function onPointerLeaveWindow(): void {
      try {
        if (!stateMachine.isSticky()) {
          forceDeactivate();
        } else {
          overlay.hideInspection();
        }
      } catch {
        forceDeactivate();
      }
    }

    function onKeyDown(event: KeyboardEvent): void {
      try {
        if (isSiteDisabled()) return;

        if (event.key === 'Escape') {
          if (stateMachine.isActive() || stateMachine.getState() === 'ARMED') {
            event.preventDefault();
            forceDeactivate();
          }
          return;
        }

        if (matchesShortcut(event, settings.toggleShortcut)) {
          event.preventDefault();
          const next = stateMachine.toggleSticky();
          if (next === 'ACTIVE') {
            attachActiveListeners();
            overlay.ensureMounted(settings);
            if (lastCursorX || lastCursorY) {
              runDetectionAt(lastCursorX, lastCursorY);
            }
          } else {
            forceDeactivate();
          }
          return;
        }

        if (stateMachine.isActive()) {
          if (event.key === 'ArrowUp' && lastTarget) {
            event.preventDefault();
            const parent = walkElementHierarchy(lastTarget, 'up');
            if (parent) inspectElement(parent, [], false, false);
            return;
          }
          if (event.key === 'ArrowDown' && lastTarget) {
            event.preventDefault();
            const child = walkElementHierarchy(lastTarget, 'down');
            if (child) inspectElement(child, [], false, false);
            return;
          }
          if (matchesShortcut(event, settings.copyCurrentShortcut)) {
            event.preventDefault();
            handleElementSelection(false);
            return;
          }
          if (matchesShortcut(event, settings.toggleDetailsShortcut)) {
            event.preventDefault();
            forceDetailedPreview = !forceDetailedPreview;
            if (lastSnapshot) {
              overlay.updatePopup(
                lastSnapshot,
                lastCursorX,
                lastCursorY,
                settings,
                forceDetailedPreview,
              );
            }
            return;
          }
        }

        const nextState = stateMachine.onKeyDown(
          {
            key: event.key,
            code: event.code,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
            repeat: event.repeat,
          },
          targetModifier(),
        );

        if (nextState === 'IDLE') {
          forceDeactivate();
        }
      } catch {
        forceDeactivate();
      }
    }

    function onKeyUp(event: KeyboardEvent): void {
      try {
        const nextState = stateMachine.onKeyUp(
          {
            key: event.key,
            code: event.code,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
          },
          targetModifier(),
        );
        if (nextState === 'IDLE') {
          forceDeactivate();
        }
      } catch {
        forceDeactivate();
      }
    }

    function onWindowBlur(): void {
      forceDeactivate();
    }

    function onVisibilityChange(): void {
      if (document.hidden) {
        forceDeactivate();
      }
    }

    function onPassivePointerMoveForActivation(event: MouseEvent): void {
      try {
        if (stateMachine.isActive()) return;
        lastCursorX = event.clientX;
        lastCursorY = event.clientY;
        if (isSiteDisabled()) return;

        // If already ARMED (or if pointer already has the activation modifier in an iframe),
        // transition to ACTIVE immediately and attach active listeners.
        const mod = targetModifier();
        const modPressed = isModifierPressed(
          {
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
          },
          mod,
        );

        if (
          !stateMachine.isActive() &&
          (stateMachine.getState() === 'ARMED' || modPressed)
        ) {
          const next = stateMachine.onPointerMove(
            {
              ctrlKey: event.ctrlKey,
              metaKey: event.metaKey,
              altKey: event.altKey,
              shiftKey: event.shiftKey,
            },
            mod,
          );
          if (next === 'ACTIVE') {
            attachActiveListeners();
            runDetectionAt(event.clientX, event.clientY);
          }
        }
      } catch {
        forceDeactivate();
      }
    }

    // Idle listeners (near-zero cost: no timers, no MutationObserver, no DOM scans)
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp, { passive: true });
    window.addEventListener('mousemove', onPassivePointerMoveForActivation, { passive: true });
    window.addEventListener('blur', onWindowBlur, { passive: true });
    window.addEventListener('pagehide', onWindowBlur, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange, { passive: true });

    // Load initial settings & subscribe to live updates
    void getSettings().then((loaded) => {
      settings = loaded;
      if (isSiteDisabled()) forceDeactivate();
    });

    subscribeSettings((updated) => {
      settings = updated;
      lastTarget = null;
      lastSnapshot = null;
      overlay.applySettings(settings);
      if (isSiteDisabled()) {
        forceDeactivate();
      }
    });

    browser.runtime.onMessage.addListener((message: unknown) => {
      const msg = message as ExtensionMessage | undefined;
      if (!msg) return false;
      if (msg.type === 'INSPECTLENS_TOGGLE_INSPECT') {
        if (isSiteDisabled()) return false;
        const next = stateMachine.toggleSticky();
        if (next === 'ACTIVE') {
          attachActiveListeners();
          overlay.ensureMounted(settings);
        } else {
          forceDeactivate();
        }
      }
      return false;
    });
  },
});
