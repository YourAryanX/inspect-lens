export interface DetectedElement {
  element: Element;
  shadowHostChain: Element[];
  inOpenShadowDom: boolean;
  inClosedShadowDom: boolean;
  iframeElement: HTMLIFrameElement | null;
  promotedFromSvg: boolean;
}

const SVG_INTERNAL_TAGS = new Set([
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'use',
  'g',
  'defs',
  'clippath',
  'mask',
  'lineargradient',
  'radialgradient',
  'stop',
  'symbol',
  'text',
  'tspan',
]);

const INTERACTIVE_ANCESTOR_SELECTOR =
  'button, a[href], [role="button"], [role="link"], [role="menuitem"], [role="tab"], summary, label';

function promoteSvgElement(el: Element): { element: Element; promoted: boolean } {
  const tag = el.tagName.toLowerCase();
  if (!SVG_INTERNAL_TAGS.has(tag) && tag !== 'svg') {
    return { element: el, promoted: false };
  }

  const svg = tag === 'svg' ? el : el.closest('svg');
  if (!svg) return { element: el, promoted: false };

  // If SVG is inside an interactive ancestor (like an icon button or link)
  // and has no explicit accessible name of its own, promote to the interactive ancestor
  const interactive = svg.closest(INTERACTIVE_ANCESTOR_SELECTOR);
  if (
    interactive &&
    !svg.hasAttribute('aria-label') &&
    !svg.hasAttribute('aria-labelledby') &&
    !svg.querySelector(':scope > title')
  ) {
    return { element: interactive, promoted: true };
  }

  if (tag !== 'svg') {
    return { element: svg, promoted: true };
  }

  return { element: el, promoted: false };
}

function isClosedShadowHost(el: Element): boolean {
  // In content scripts, open shadow roots expose el.shadowRoot;
  // closed shadow roots have el.shadowRoot === null, but custom elements or known hosts
  // may still have internal shadow DOM. Check Element.prototype or browser chrome.dom.openOrClosedShadowRoot if available.
  if (el.shadowRoot) return false;
  const g = globalThis as unknown as {
    chrome?: { dom?: { openOrClosedShadowRoot?: (el: Element) => ShadowRoot | null } };
  };
  if (g.chrome?.dom?.openOrClosedShadowRoot) {
    try {
      const root = g.chrome.dom.openOrClosedShadowRoot(el);
      return root !== null && root.mode === 'closed';
    } catch {
      return false;
    }
  }
  // Heuristic fallback for custom elements (contain '-') without an open shadowRoot and without light DOM children
  const tag = el.tagName.toLowerCase();
  if (tag.includes('-') && el.childElementCount === 0) {
    return true;
  }
  return false;
}

/**
 * Finds the deepest element at viewport coordinates (x, y),
 * recursing into open shadow roots and same-origin iframes,
 * promoting SVG internals, and flagging closed shadow hosts.
 */
export function detectElementAtPoint(
  doc: Document,
  x: number,
  y: number,
): DetectedElement | null {
  let currentDoc: Document | ShadowRoot = doc;
  let localX = x;
  let localY = y;
  const shadowHostChain: Element[] = [];
  let iframeElement: HTMLIFrameElement | null = null;
  let candidate: Element | null = null;

  for (let depth = 0; depth < 20; depth++) {
    if (typeof currentDoc.elementFromPoint !== 'function') break;
    const hit = currentDoc.elementFromPoint(localX, localY);
    if (!hit) break;

    // Avoid infinite loops if shadowRoot.elementFromPoint returns the host itself
    if (hit === candidate) break;
    candidate = hit;

    // Recurse into open shadow root
    if (hit.shadowRoot) {
      shadowHostChain.push(hit);
      currentDoc = hit.shadowRoot;
      continue;
    }

    // Recurse into same-origin iframe
    if (hit.tagName.toLowerCase() === 'iframe') {
      const frame = hit as HTMLIFrameElement;
      try {
        const frameDoc = frame.contentDocument;
        if (frameDoc) {
          const rect = frame.getBoundingClientRect();
          localX -= rect.left;
          localY -= rect.top;
          iframeElement = frame;
          currentDoc = frameDoc;
          candidate = null;
          continue;
        }
      } catch {
        // Cross-origin iframe: stop at the iframe element in this frame
      }
    }

    break;
  }

  if (!candidate) return null;

  const inClosedShadowDom = isClosedShadowHost(candidate);
  const { element: promoted, promoted: promotedFromSvg } = promoteSvgElement(candidate);

  return {
    element: promoted,
    shadowHostChain,
    inOpenShadowDom: shadowHostChain.length > 0,
    inClosedShadowDom,
    iframeElement,
    promotedFromSvg,
  };
}

/**
 * Walks selection to parent or first child (for P1 ArrowUp / ArrowDown).
 */
export function walkElementHierarchy(
  current: Element,
  direction: 'up' | 'down',
): Element | null {
  if (direction === 'up') {
    if (current.parentElement) return current.parentElement;
    const root = current.getRootNode();
    if (root && 'host' in root && (root as ShadowRoot).host) {
      return (root as ShadowRoot).host;
    }
    return null;
  }

  // direction === 'down'
  if (current.shadowRoot && current.shadowRoot.firstElementChild) {
    return current.shadowRoot.firstElementChild;
  }
  return current.firstElementChild;
}
