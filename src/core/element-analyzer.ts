import { computeAccessibleName, getEffectiveRole, getVisibleTextContent } from './accessible-name';
import type { DetectedElement } from './element-detector';
import {
  isSecretAttributeName,
  maskDataAttributeValue,
  sanitizeInlineText,
  sanitizeSrc,
  sanitizeUrl,
} from './redaction';
import { generateSelectors, getStableClasses, isStableId } from './selector-engine';
import type { AttributeEntry, ElementSnapshot, InspectLensSettings, RectBox } from './types';

const DEFAULT_RELEVANT_ATTRS = new Set([
  'href',
  'src',
  'alt',
  'title',
  'name',
  'role',
  'type',
  'placeholder',
  'for',
  'disabled',
  'checked',
  'selected',
  'readonly',
  'required',
  'tabindex',
]);

function shouldIncludeAttribute(
  name: string,
  settings: Pick<InspectLensSettings, 'attributeAllowList' | 'attributeDenyList'>,
): boolean {
  const lower = name.toLowerCase();
  if (lower === 'value') return false; // Never read input values
  if (settings.attributeDenyList.some((d) => d.toLowerCase() === lower)) {
    return false;
  }
  if (settings.attributeAllowList.length > 0) {
    return settings.attributeAllowList.some((a) => a.toLowerCase() === lower);
  }
  return (
    DEFAULT_RELEVANT_ATTRS.has(lower) ||
    lower.startsWith('aria-') ||
    lower.startsWith('data-')
  );
}

export function buildHierarchyPath(el: Element, maxDepth = 5): string {
  const parts: string[] = [];
  let cur: Element | null = el;
  let count = 0;

  while (cur && cur.nodeType === 1 && count < maxDepth) {
    const tag = cur.tagName.toLowerCase();
    const id = cur.getAttribute('id');
    const { semantic } = getStableClasses(cur);

    let seg = tag;
    if (id && isStableId(id)) {
      seg += `#${id}`;
    } else if (semantic[0]) {
      seg += `.${semantic[0]}`;
    }
    parts.unshift(seg);

    if (tag === 'body' || tag === 'html') break;
    cur = cur.parentElement;
    count++;
  }

  return parts.join(' > ');
}

function buildCompactDescriptor(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.getAttribute('id');
  const { semantic } = getStableClasses(el);
  const name = sanitizeInlineText(computeAccessibleName(el), 30);

  let desc = tag;
  if (id && isStableId(id)) desc += `#${id}`;
  else if (semantic[0]) desc += `.${semantic[0]}`;
  if (name && name !== tag) desc += `("${name}")`;
  return desc;
}

export function analyzeElement(
  detected: DetectedElement,
  settings: Pick<
    InspectLensSettings,
    | 'testIdAttributes'
    | 'attributeAllowList'
    | 'attributeDenyList'
    | 'includeParentContext'
  > & { tokenOptimization?: InspectLensSettings['tokenOptimization'] },
  options: {
    currentOrigin: string;
    frameLabel?: string;
    rectOverride?: RectBox;
  },
): ElementSnapshot {
  const el = detected.element;
  const tag = el.tagName.toLowerCase();
  const { role, explicitRole, implicitRole, shouldEmitRole } = getEffectiveRole(el);
  const accessibleName = sanitizeInlineText(computeAccessibleName(el), 60);

  const rawId = el.getAttribute('id') || '';
  const id = isStableId(rawId) ? rawId : '';
  const classes = Array.from(el.classList || []);
  const { semantic } = getStableClasses(el);
  const stableClasses = semantic.slice(0, 3);

  // Text content: omit for form inputs/images; collapse & truncate
  let text = '';
  if (tag !== 'input' && tag !== 'textarea' && tag !== 'select' && tag !== 'img') {
    text = sanitizeInlineText(getVisibleTextContent(el), 60);
  }
  if (text && accessibleName && text === accessibleName) {
    text = '';
  }

  // Href (links)
  const rawHref = el.getAttribute('href') || '';
  const href = rawHref ? sanitizeUrl(rawHref, options.currentOrigin) : '';

  // Src & Image metadata
  const rawSrc = el.getAttribute('src') || '';
  const src = rawSrc ? sanitizeSrc(rawSrc, options.currentOrigin) : '';
  const alt = sanitizeInlineText(el.getAttribute('alt') || '', 60);

  const rawRect = options.rectOverride || el.getBoundingClientRect();
  const rect: RectBox = {
    left: Math.round(rawRect.left),
    top: Math.round(rawRect.top),
    width: Math.round(rawRect.width),
    height: Math.round(rawRect.height),
  };

  let imageInfo: ElementSnapshot['imageInfo'];
  if (tag === 'img') {
    const img = el as HTMLImageElement;
    imageInfo = {
      renderedWidth: rect.width,
      renderedHeight: rect.height,
      naturalWidth: img.naturalWidth || 0,
      naturalHeight: img.naturalHeight || 0,
      parentTag: el.parentElement ? el.parentElement.tagName.toLowerCase() : '',
    };
  }

  // Input metadata (never read values!)
  let inputType = '';
  let inputName = '';
  let inputPlaceholder = '';
  const inputState: string[] = [];

  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    inputType = tag === 'input' ? (el.getAttribute('type') || 'text').toLowerCase() : tag;
    inputName = sanitizeInlineText(el.getAttribute('name') || '', 40);
    inputPlaceholder = sanitizeInlineText(el.getAttribute('placeholder') || '', 40);
    if ((el as HTMLInputElement).disabled || el.hasAttribute('disabled')) {
      inputState.push('disabled');
    }
    if ((el as HTMLInputElement).checked || el.hasAttribute('checked')) {
      inputState.push('checked');
    }
    if ((el as HTMLInputElement).readOnly || el.hasAttribute('readonly')) {
      inputState.push('readonly');
    }
    if ((el as HTMLInputElement).required || el.hasAttribute('required')) {
      inputState.push('required');
    }
  } else if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
    inputState.push('disabled');
  }

  // Relevant attributes with redaction
  const attributes: AttributeEntry[] = [];
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    if (!attr) continue;
    if (!shouldIncludeAttribute(attr.name, settings)) continue;

    let value = attr.value;
    if (attr.name === 'href') {
      value = href;
    } else if (attr.name === 'src') {
      value = src;
    } else if (attr.name.startsWith('data-') || isSecretAttributeName(attr.name)) {
      value = maskDataAttributeValue(attr.name, value);
    } else {
      value = sanitizeInlineText(value, 80);
    }

    attributes.push({ name: attr.name, value });
  }

  const selectors = generateSelectors(el, {
    shadowHostChain: detected.shadowHostChain,
    inClosedShadowDom: detected.inClosedShadowDom,
    testIdAttributes: settings.testIdAttributes,
  });

  const notes: string[] = [];
  if (selectors.confidence === 'fragile') {
    notes.push('selector is fragile');
  }
  if (detected.inClosedShadowDom) {
    notes.push('inside closed shadow root');
  }
  if (detected.inOpenShadowDom) {
    notes.push('shadow-relative CSS; document.querySelector cannot reach');
  }
  if (detected.promotedFromSvg) {
    notes.push('promoted from SVG child');
  }

  const shadowLabel = detected.inClosedShadowDom
    ? 'closed'
    : detected.inOpenShadowDom
      ? selectors.shadowHostChain.join(' >> ')
      : '';

  const parentContext: string[] = [];
  if (settings.includeParentContext || settings.tokenOptimization === 'low') {
    const p1 = el.parentElement;
    if (p1) {
      parentContext.push(buildCompactDescriptor(p1));
      const p2 = p1.parentElement;
      if (p2) parentContext.push(buildCompactDescriptor(p2));
    }
  }

  return {
    tag,
    accessibleName,
    role: shouldEmitRole ? role : '',
    explicitRole,
    implicitRole,
    id,
    classes,
    stableClasses,
    text,
    href,
    src,
    alt,
    inputType,
    inputName,
    inputPlaceholder,
    inputState,
    imageInfo,
    attributes,
    selectors,
    hierarchy: buildHierarchyPath(el),
    parentContext,
    frameLabel: options.frameLabel || '',
    shadowLabel,
    notes,
    rect,
  };
}
