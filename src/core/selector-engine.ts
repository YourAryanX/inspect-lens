import { computeAccessibleName, getEffectiveRole } from './accessible-name';
import { cssEscape } from './css-escape';
import type { SelectorCandidate, SelectorConfidence, SelectorResult } from './types';

const GENERATED_PATTERNS = [
  /^:r[0-9a-z]+:$/i, // React useId :r1:, :r1a:
  /^radix-/i,
  /^headlessui-/i,
  /^mui-/i,
  /^chakra-/i,
  /^css-[a-z0-9]{4,}$/i, // Emotion
  /^sc-[a-z0-9]{4,}$/i, // Styled-components
  /^jsx-[0-9]+$/i, // Styled-jsx
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i, // UUID
  /__[a-zA-Z0-9]{5,}$/, // CSS Modules suffix
  /_[a-zA-Z0-9]{6,}$/, // Hash suffix
  /\d{5,}/, // Long digit runs
  /^[a-z]{1,3}-[a-f0-9]{6,}$/i,
];

const STATE_CLASSES = new Set([
  'active',
  'is-active',
  'open',
  'is-open',
  'opened',
  'hover',
  'hovered',
  'focus',
  'focused',
  'focus-visible',
  'selected',
  'is-selected',
  'disabled',
  'is-disabled',
  'checked',
  'expanded',
  'collapsed',
  'visible',
  'hidden',
  'show',
  'showing',
  'loading',
  'is-loading',
  'error',
  'has-error',
  'invalid',
  'valid',
]);

const UTILITY_CLASS_PATTERN =
  /^(sm:|md:|lg:|xl:|2xl:|hover:|focus:|dark:)?(-?[mp][trblxy]?-|w-|h-|min-|max-|flex|grid|block|inline|hidden|text-|font-|bg-|border|rounded|shadow|items-|justify-|gap-|space-|col-|row-|z-|top-|right-|bottom-|left-|inset-|overflow-|cursor-|transition|duration-|opacity-|ring-|sr-only)/;

export function isGeneratedToken(token: string): boolean {
  if (!token || token.length > 48) return true;
  if (GENERATED_PATTERNS.some((re) => re.test(token))) return true;
  // High entropy alphanumeric mix with no vowel/word structure (e.g., x9kQ2mP7)
  if (token.length >= 10 && /[A-Z]/.test(token) && /[a-z]/.test(token) && /\d/.test(token) && !/[-_]/.test(token)) {
    return true;
  }
  return false;
}

export function isStateClass(cls: string): boolean {
  return STATE_CLASSES.has(cls.toLowerCase());
}

export function isUtilityClass(cls: string): boolean {
  return UTILITY_CLASS_PATTERN.test(cls);
}

export function isStableId(id: string): boolean {
  if (!id) return false;
  return !isGeneratedToken(id);
}

export function getStableClasses(el: Element): {
  semantic: string[];
  utility: string[];
} {
  const semantic: string[] = [];
  const utility: string[] = [];
  const raw = Array.from(el.classList || []);

  for (const cls of raw) {
    if (!cls || isStateClass(cls) || isGeneratedToken(cls)) continue;
    if (isUtilityClass(cls)) {
      utility.push(cls);
    } else {
      semantic.push(cls);
    }
  }
  return { semantic, utility };
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function validateCandidate(
  root: Document | ShadowRoot,
  target: Element,
  selector: string,
  confidence: SelectorConfidence,
  reason: string,
): SelectorCandidate | null {
  try {
    const matches = root.querySelectorAll(selector);
    if (matches.length === 1 && matches[0] === target) {
      return {
        selector,
        confidence,
        reason,
        unique: true,
        matchCount: 1,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function buildDirectCandidates(
  el: Element,
  root: Document | ShadowRoot,
  testIdAttributes: string[],
): SelectorCandidate[] {
  const candidates: SelectorCandidate[] = [];
  const tag = el.tagName.toLowerCase();

  // 1-3: Configurable test attributes
  for (const attr of testIdAttributes) {
    const val = el.getAttribute(attr);
    if (val) {
      const sel = `[${cssEscape(attr)}="${escapeAttrValue(val)}"]`;
      const valid = validateCandidate(root, el, sel, 'stable', attr);
      if (valid) candidates.push(valid);
      const tagSel = `${tag}${sel}`;
      const validTag = validateCandidate(root, el, tagSel, 'stable', `${tag}+${attr}`);
      if (validTag) candidates.push(validTag);
    }
  }

  // 4: aria-label
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel && ariaLabel.length <= 80) {
    const sel = `[aria-label="${escapeAttrValue(ariaLabel)}"]`;
    const valid = validateCandidate(root, el, sel, 'stable', 'aria-label');
    if (valid) candidates.push(valid);
    const tagSel = `${tag}${sel}`;
    const validTag = validateCandidate(root, el, tagSel, 'stable', `${tag}+aria-label`);
    if (validTag) candidates.push(validTag);
  }

  // 5: role + accessible name
  const roleAttr = el.getAttribute('role')?.trim();
  if (roleAttr && ariaLabel) {
    const sel = `[role="${escapeAttrValue(roleAttr)}"][aria-label="${escapeAttrValue(ariaLabel)}"]`;
    const valid = validateCandidate(root, el, sel, 'stable', 'role+aria-label');
    if (valid) candidates.push(valid);
  }

  // 6: unique stable id
  const id = el.getAttribute('id');
  if (id && isStableId(id)) {
    const sel = `#${cssEscape(id)}`;
    const valid = validateCandidate(root, el, sel, 'stable', 'id');
    if (valid) candidates.push(valid);
  }

  // 7: stable name attribute
  const nameAttr = el.getAttribute('name')?.trim();
  if (nameAttr && !isGeneratedToken(nameAttr)) {
    const sel = `${tag}[name="${escapeAttrValue(nameAttr)}"]`;
    const valid = validateCandidate(root, el, sel, 'moderate', 'name');
    if (valid) candidates.push(valid);
  }

  // 8: other meaningful semantic attributes
  const semanticAttrs = ['href', 'type', 'placeholder', 'for', 'title', 'alt'];
  for (const attr of semanticAttrs) {
    const val = el.getAttribute(attr)?.trim();
    if (!val || val.length > 100 || val.startsWith('data:')) continue;
    const sel = `${tag}[${attr}="${escapeAttrValue(val)}"]`;
    const valid = validateCandidate(root, el, sel, 'moderate', attr);
    if (valid) candidates.push(valid);
  }

  // 9: stable classes
  const { semantic, utility } = getStableClasses(el);
  if (semantic.length > 0) {
    for (const cls of semantic.slice(0, 3)) {
      const escaped = `.${cssEscape(cls)}`;
      const v1 = validateCandidate(root, el, escaped, 'moderate', 'class');
      if (v1) candidates.push(v1);
      const v2 = validateCandidate(root, el, `${tag}${escaped}`, 'moderate', 'tag+class');
      if (v2) candidates.push(v2);
    }
    if (semantic.length >= 2) {
      const pair = `${tag}.${cssEscape(semantic[0]!)}.${cssEscape(semantic[1]!)}`;
      const vp = validateCandidate(root, el, pair, 'moderate', 'tag+classes');
      if (vp) candidates.push(vp);
    }
  } else if (utility.length > 0) {
    // Never rely on more than 2 utility classes
    const utilSel =
      utility.length >= 2
        ? `${tag}.${cssEscape(utility[0]!)}.${cssEscape(utility[1]!)}`
        : `${tag}.${cssEscape(utility[0]!)}`;
    const vu = validateCandidate(root, el, utilSel, 'fragile', 'utility-class');
    if (vu) candidates.push(vu);
  }

  return candidates;
}

function getElementSegment(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.getAttribute('id');
  if (id && isStableId(id)) {
    return `#${cssEscape(id)}`;
  }

  const { semantic } = getStableClasses(el);
  const classPart = semantic[0] ? `.${cssEscape(semantic[0])}` : '';

  const parent = el.parentElement;
  if (!parent) return `${tag}${classPart}`;

  const sameTagSiblings = Array.from(parent.children).filter(
    (c) => c.tagName.toLowerCase() === tag,
  );
  if (sameTagSiblings.length <= 1) {
    return `${tag}${classPart}`;
  }
  const index = sameTagSiblings.indexOf(el) + 1;
  return `${tag}${classPart}:nth-of-type(${index})`;
}

function buildAncestorDescendantCandidate(
  el: Element,
  root: Document | ShadowRoot,
  testIdAttributes: string[],
): SelectorCandidate | null {
  const leafTag = el.tagName.toLowerCase();
  const leafOptions: string[] = [];

  for (const attr of testIdAttributes) {
    const val = el.getAttribute(attr);
    if (val) leafOptions.push(`[${cssEscape(attr)}="${escapeAttrValue(val)}"]`);
  }
  const nameAttr = el.getAttribute('name');
  if (nameAttr && !isGeneratedToken(nameAttr)) {
    leafOptions.push(`${leafTag}[name="${escapeAttrValue(nameAttr)}"]`);
  }
  const { semantic } = getStableClasses(el);
  if (semantic[0]) {
    leafOptions.push(`${leafTag}.${cssEscape(semantic[0])}`);
  }
  leafOptions.push(getElementSegment(el));

  let ancestor = el.parentElement;
  let depth = 0;
  while (ancestor && depth < 5) {
    const anchorCandidates = buildDirectCandidates(ancestor, root, testIdAttributes);
    const anchor = anchorCandidates.find((c) => c.confidence !== 'fragile');
    if (anchor) {
      for (const leaf of leafOptions) {
        const combined = `${anchor.selector} ${leaf}`;
        const conf: SelectorConfidence = leaf.includes(':nth-of-type(')
          ? 'fragile'
          : 'moderate';
        const valid = validateCandidate(
          root,
          el,
          combined,
          conf,
          'ancestor+descendant',
        );
        if (valid) return valid;
      }
    }
    ancestor = ancestor.parentElement;
    depth++;
  }
  return null;
}

function buildStructuralPath(
  el: Element,
  root: Document | ShadowRoot,
): SelectorCandidate {
  const segments: string[] = [];
  let current: Element | null = el;

  while (current && current.nodeType === 1) {
    const seg = getElementSegment(current);
    segments.unshift(seg);
    if (seg.startsWith('#')) break;

    const candidate = segments.join(' > ');
    const valid = validateCandidate(root, el, candidate, 'fragile', 'structural');
    if (valid) return valid;

    if (current.tagName.toLowerCase() === 'body' || current.tagName.toLowerCase() === 'html') {
      break;
    }
    current = current.parentElement;
  }

  const finalSelector = segments.join(' > ');
  const verified = validateCandidate(root, el, finalSelector, 'fragile', 'structural');
  if (verified) return verified;

  return {
    selector: finalSelector,
    confidence: 'fragile',
    reason: 'structural-fallback',
    unique: false,
    matchCount: 0,
  };
}

function escapeXPathLiteral(str: string): string {
  if (!str.includes('"')) return `"${str}"`;
  if (!str.includes("'")) return `'${str}'`;
  const parts = str.split('"').map((p) => `"${p}"`);
  return `concat(${parts.join(', \'"\', ')})`;
}

function isUniqueXPath(doc: Document, target: Element, xpath: string): boolean {
  if (typeof doc.evaluate !== 'function') return false;
  try {
    const res = doc.evaluate(xpath, doc, null, 7 /* ORDERED_NODE_SNAPSHOT_TYPE */, null);
    return res.snapshotLength === 1 && res.snapshotItem(0) === target;
  } catch {
    return false;
  }
}

function buildXPath(
  el: Element,
  inShadowDom: boolean,
  testIdAttributes: string[],
): { xpath: string; note?: string } {
  if (inShadowDom) {
    return {
      xpath: '',
      note: 'XPath cannot cross shadow roots; use the shadow-relative CSS selector.',
    };
  }

  const doc = el.ownerDocument;
  const tag = el.tagName.toLowerCase();

  for (const attr of testIdAttributes) {
    const val = el.getAttribute(attr);
    if (val) {
      const xp = `//${tag}[@${attr}=${escapeXPathLiteral(val)}]`;
      if (isUniqueXPath(doc, el, xp)) return { xpath: xp };
    }
  }

  const id = el.getAttribute('id');
  if (id && isStableId(id)) {
    const xp = `//${tag}[@id=${escapeXPathLiteral(id)}]`;
    if (isUniqueXPath(doc, el, xp)) return { xpath: xp };
  }

  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel && ariaLabel.length <= 80) {
    const xp = `//${tag}[@aria-label=${escapeXPathLiteral(ariaLabel)}]`;
    if (isUniqueXPath(doc, el, xp)) return { xpath: xp };
  }

  const nameAttr = el.getAttribute('name')?.trim();
  if (nameAttr && !isGeneratedToken(nameAttr)) {
    const xp = `//${tag}[@name=${escapeXPathLiteral(nameAttr)}]`;
    if (isUniqueXPath(doc, el, xp)) return { xpath: xp };
  }

  // Safe short text() only for leaf-like interactive elements
  if (
    (tag === 'button' || tag === 'a' || tag === 'label' || tag === 'h1' || tag === 'h2' || tag === 'h3') &&
    el.childElementCount === 0
  ) {
    const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt && txt.length <= 40 && !/[\r\n]/.test(txt)) {
      const xp = `//${tag}[normalize-space()=${escapeXPathLiteral(txt)}]`;
      if (isUniqueXPath(doc, el, xp)) return { xpath: xp };
    }
  }

  // Positional fallback
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.nodeType === 1) {
    const curTag = cur.tagName.toLowerCase();
    const curId = cur.getAttribute('id');
    if (curId && isStableId(curId)) {
      parts.unshift(`//${curTag}[@id=${escapeXPathLiteral(curId)}]`);
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (!parent) {
      parts.unshift(`/${curTag}`);
      break;
    }
    const siblings = Array.from(parent.children).filter(
      (c) => c.tagName.toLowerCase() === curTag,
    );
    const idx = siblings.length > 1 ? `[${siblings.indexOf(cur) + 1}]` : '';
    parts.unshift(`/${curTag}${idx}`);
    cur = parent;
  }

  return { xpath: parts.join('') };
}

function buildPlaywrightLocator(
  el: Element,
  root: Document | ShadowRoot,
  css: string,
  shadowHostChainSelectors: string[],
  testIdAttributes: string[],
): string {
  const quote = (s: string) => JSON.stringify(s);
  const scopePrefix =
    shadowHostChainSelectors.length > 0
      ? `${shadowHostChainSelectors.map((h) => `locator(${quote(h)})`).join('.')}.`
      : '';

  // 1. getByTestId (Playwright uses data-testid by default; note if custom test attr)
  const testIdAttr = testIdAttributes[0] || 'data-testid';
  const testIdVal = el.getAttribute(testIdAttr);
  if (testIdVal && testIdAttr === 'data-testid') {
    const matches = root.querySelectorAll(`[data-testid="${escapeAttrValue(testIdVal)}"]`);
    if (matches.length === 1 && matches[0] === el) {
      return `${scopePrefix}getByTestId(${quote(testIdVal)})`;
    }
  }

  // 2. getByRole with accessible name (count matches first!)
  const { role } = getEffectiveRole(el);
  const accName = computeAccessibleName(el);
  if (role && accName && accName.length <= 60) {
    // Approximate role-match count in root to avoid recommending an ambiguous locator
    const roleMatches = Array.from(
      root.querySelectorAll(
        'button, a[href], input, select, textarea, h1, h2, h3, h4, h5, h6, summary, [role]',
      ),
    ).filter((node) => {
      const nodeRole = getEffectiveRole(node).role;
      if (nodeRole !== role) return false;
      return computeAccessibleName(node) === accName;
    });
    if (roleMatches.length === 1 && roleMatches[0] === el) {
      return `${scopePrefix}getByRole(${quote(role)}, { name: ${quote(accName)} })`;
    }
  }

  // 3. getByLabel for form controls
  const tag = el.tagName.toLowerCase();
  if ((tag === 'input' || tag === 'select' || tag === 'textarea') && accName && accName.length <= 60) {
    const labelMatches = Array.from(root.querySelectorAll('input, select, textarea')).filter(
      (node) => computeAccessibleName(node) === accName,
    );
    if (labelMatches.length === 1 && labelMatches[0] === el) {
      return `${scopePrefix}getByLabel(${quote(accName)})`;
    }
  }

  // 4. getByPlaceholder
  const placeholder = el.getAttribute('placeholder')?.trim();
  if (placeholder) {
    const matches = root.querySelectorAll(`[placeholder="${escapeAttrValue(placeholder)}"]`);
    if (matches.length === 1 && matches[0] === el) {
      return `${scopePrefix}getByPlaceholder(${quote(placeholder)})`;
    }
  }

  // 5. Fallback to locator(css)
  return `${scopePrefix}locator(${quote(css)})`;
}

export function generateSelectors(
  el: Element,
  options: {
    shadowHostChain?: Element[];
    inClosedShadowDom?: boolean;
    testIdAttributes?: string[];
  } = {},
): SelectorResult {
  const testIdAttributes = options.testIdAttributes?.length
    ? options.testIdAttributes
    : ['data-testid', 'data-test', 'data-cy'];
  const rootNode = el.getRootNode();
  const root: Document | ShadowRoot =
    rootNode && 'querySelectorAll' in rootNode
      ? (rootNode as Document | ShadowRoot)
      : el.ownerDocument;

  const shadowHosts = options.shadowHostChain || [];
  const inShadowDom = shadowHosts.length > 0;
  const inClosedShadowDom = Boolean(options.inClosedShadowDom);

  // Build host chain selectors in their respective roots
  const shadowHostChain: string[] = [];
  for (const host of shadowHosts) {
    const hostRoot = (host.getRootNode() as Document | ShadowRoot) || host.ownerDocument;
    const hostDirect = buildDirectCandidates(host, hostRoot, testIdAttributes);
    const bestHost = hostDirect[0] || buildStructuralPath(host, hostRoot);
    shadowHostChain.push(bestHost.selector);
  }

  const direct = buildDirectCandidates(el, root, testIdAttributes);
  let chosen: SelectorCandidate | null = direct[0] || null;

  if (!chosen) {
    chosen = buildAncestorDescendantCandidate(el, root, testIdAttributes);
  }
  if (!chosen) {
    chosen = buildStructuralPath(el, root);
  }

  const { xpath, note: xpathNote } = buildXPath(el, inShadowDom, testIdAttributes);
  const playwright = buildPlaywrightLocator(
    el,
    root,
    chosen.selector,
    shadowHostChain,
    testIdAttributes,
  );

  return {
    css: chosen.selector,
    confidence: chosen.confidence,
    unique: chosen.unique,
    reason: chosen.reason,
    xpath,
    xpathNote,
    playwright,
    shadowHostChain,
    inShadowDom,
    inClosedShadowDom,
  };
}
