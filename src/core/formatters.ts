import { sanitizeInlineText } from './redaction';
import type {
  BatchFormat,
  ElementSnapshot,
  MultiSelectItem,
  OutputFormat,
  TokenOptimizationLevel,
} from './types';

export function formatCompact(
  snap: ElementSnapshot,
  level: TokenOptimizationLevel = 'medium',
): string {
  if (level === 'high') {
    // High optimization: minimal uniquely-identifying fields only
    const parts: string[] = [`Element: ${snap.tag}`];
    if (snap.accessibleName) {
      parts.push(`Name: "${sanitizeInlineText(snap.accessibleName, 32)}"`);
    }
    parts.push(`CSS: "${sanitizeInlineText(snap.selectors.css, 100)}"`);
    if (snap.frameLabel) {
      parts.push(`Frame: "${sanitizeInlineText(snap.frameLabel, 60)}"`);
    }
    if (snap.shadowLabel) {
      parts.push(`Shadow: "${sanitizeInlineText(snap.shadowLabel, 60)}"`);
    }
    if (snap.selectors.confidence === 'fragile') {
      parts.push('Note: selector is fragile');
    }
    return parts.join(' | ');
  }

  const parts: string[] = [`Element: ${snap.tag}`];

  if (snap.accessibleName) {
    parts.push(`Name: "${snap.accessibleName}"`);
  }
  if (snap.role) {
    parts.push(`Role: ${snap.role}`);
  }
  if (snap.id) {
    parts.push(`ID: "${sanitizeInlineText(snap.id, 60)}"`);
  }
  if (snap.stableClasses.length > 0) {
    parts.push(`Class: "${snap.stableClasses.slice(0, 3).join(' ')}"`);
  }
  if (snap.text && snap.text !== snap.accessibleName) {
    parts.push(`Text: "${snap.text}"`);
  }
  if (snap.href) {
    parts.push(`Href: "${snap.href}"`);
  }
  if (snap.tag === 'img') {
    if (snap.src) parts.push(`Src: "${snap.src}"`);
    if (snap.imageInfo) {
      parts.push(
        `Size: ${snap.imageInfo.renderedWidth}x${snap.imageInfo.renderedHeight} (natural ${snap.imageInfo.naturalWidth}x${snap.imageInfo.naturalHeight})`,
      );
      if (snap.imageInfo.parentTag) {
        parts.push(`Parent: ${snap.imageInfo.parentTag}`);
      }
    }
  }
  if (snap.inputType) {
    parts.push(`Type: ${snap.inputType}`);
    if (snap.inputName) parts.push(`InputName: "${snap.inputName}"`);
    if (snap.inputPlaceholder && snap.inputPlaceholder !== snap.accessibleName) {
      parts.push(`Placeholder: "${snap.inputPlaceholder}"`);
    }
    if (snap.inputState.length > 0) {
      parts.push(`State: ${snap.inputState.join(',')}`);
    }
  } else if (snap.inputState.length > 0) {
    parts.push(`State: ${snap.inputState.join(',')}`);
  }

  const cssStr = sanitizeInlineText(snap.selectors.css, 140);
  parts.push(
    level === 'low'
      ? `CSS: "${cssStr}" (${snap.selectors.confidence})`
      : `CSS: "${cssStr}"`,
  );

  if (level === 'low') {
    if (snap.selectors.playwright) {
      const pw = snap.selectors.playwright.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim();
      parts.push(`Playwright: ${pw.length > 120 ? `${pw.slice(0, 119)}…` : pw}`);
    }
    if (snap.hierarchy) {
      parts.push(`Hierarchy: ${sanitizeInlineText(snap.hierarchy, 120)}`);
    }
    parts.push(`Box: ${snap.rect.width}x${snap.rect.height}`);
    if (snap.attributes.length > 0) {
      const attrSummary = snap.attributes
        .slice(0, 6)
        .map((a) => `${a.name}="${sanitizeInlineText(a.value, 40)}"`)
        .join(', ');
      parts.push(`Attrs: ${attrSummary}`);
    }
  }

  if (snap.frameLabel) {
    parts.push(`Frame: "${sanitizeInlineText(snap.frameLabel, 80)}"`);
  }
  if (snap.shadowLabel) {
    parts.push(`Shadow: "${sanitizeInlineText(snap.shadowLabel, 80)}"`);
  }
  if (snap.parentContext.length > 0) {
    parts.push(`Parents: "${snap.parentContext.join(' < ')}"`);
  }
  if (snap.notes.length > 0) {
    parts.push(`Note: ${snap.notes.join('; ')}`);
  }

  return parts.join(' | ');
}

export function formatCss(snap: ElementSnapshot): string {
  if (snap.selectors.inShadowDom && snap.selectors.shadowHostChain.length > 0) {
    return `${snap.selectors.shadowHostChain.join(' >> ')} >> ${snap.selectors.css}`;
  }
  return snap.selectors.css;
}

export function formatXPath(snap: ElementSnapshot): string {
  if (snap.selectors.inShadowDom) {
    return snap.selectors.xpathNote || 'XPath cannot cross shadow roots.';
  }
  return snap.selectors.xpath;
}

export function formatPlaywright(snap: ElementSnapshot): string {
  return snap.selectors.playwright;
}

export function formatDetailed(snap: ElementSnapshot): string {
  const lines: string[] = [
    `Element: <${snap.tag}>`,
    `Accessible Name: ${snap.accessibleName ? `"${snap.accessibleName}"` : '(none)'}`,
    `Role: ${snap.explicitRole || snap.implicitRole || '(none)'}`,
    `ID: ${snap.id ? `#${snap.id}` : '(none)'}`,
    `Classes: ${snap.classes.length ? snap.classes.join(' ') : '(none)'}`,
    `Text: ${snap.text ? `"${snap.text}"` : '(none)'}`,
    `CSS (${snap.selectors.confidence}, unique=${snap.selectors.unique}): ${formatCss(snap)}`,
    `XPath: ${formatXPath(snap)}`,
    `Playwright: ${snap.selectors.playwright}`,
    `Hierarchy: ${snap.hierarchy}`,
  ];

  if (snap.parentContext.length > 0) {
    lines.push(`Parent Context: ${snap.parentContext.join(' < ')}`);
  }
  if (snap.attributes.length > 0) {
    lines.push(
      `Attributes: ${snap.attributes.map((a) => `${a.name}="${a.value}"`).join(', ')}`,
    );
  }
  if (snap.frameLabel) {
    lines.push(`Frame: ${snap.frameLabel}`);
  }
  if (snap.shadowLabel) {
    lines.push(`Shadow: ${snap.shadowLabel}`);
  }
  if (snap.notes.length > 0) {
    lines.push(`Notes: ${snap.notes.join('; ')}`);
  }

  return lines.join('\n');
}

export function formatJson(
  snap: ElementSnapshot,
  level: TokenOptimizationLevel = 'medium',
): string {
  if (level === 'high') {
    return JSON.stringify(
      {
        schemaVersion: '1.0',
        tag: snap.tag,
        accessibleName: snap.accessibleName || null,
        css: snap.selectors.css,
        ...(snap.frameLabel ? { frame: snap.frameLabel } : {}),
        ...(snap.shadowLabel ? { shadow: snap.shadowLabel } : {}),
        ...(snap.notes.length ? { notes: snap.notes } : {}),
      },
      null,
      2,
    );
  }

  const payload = {
    schemaVersion: '1.0',
    tag: snap.tag,
    accessibleName: snap.accessibleName || null,
    role: snap.explicitRole || snap.implicitRole || null,
    id: snap.id || null,
    stableClasses: snap.stableClasses,
    text: snap.text || null,
    href: snap.href || null,
    src: snap.src || null,
    alt: snap.alt || null,
    input: snap.inputType
      ? {
          type: snap.inputType,
          name: snap.inputName || null,
          placeholder: snap.inputPlaceholder || null,
          state: snap.inputState,
        }
      : null,
    image: snap.imageInfo || null,
    selectors: {
      css: snap.selectors.css,
      confidence: snap.selectors.confidence,
      unique: snap.selectors.unique,
      xpath: snap.selectors.xpath || null,
      xpathNote: snap.selectors.xpathNote || null,
      playwright: snap.selectors.playwright,
      inShadowDom: snap.selectors.inShadowDom,
      inClosedShadowDom: snap.selectors.inClosedShadowDom,
      shadowHostChain: snap.selectors.shadowHostChain,
    },
    hierarchy: snap.hierarchy,
    parentContext: snap.parentContext,
    attributes: snap.attributes,
    frame: snap.frameLabel || null,
    notes: snap.notes,
    rect: snap.rect,
  };
  return JSON.stringify(payload, null, 2);
}

export function formatSnapshot(
  snap: ElementSnapshot,
  format: OutputFormat,
  tokenOptimization: TokenOptimizationLevel = 'medium',
): string {
  switch (format) {
    case 'compact':
      return formatCompact(snap, tokenOptimization);
    case 'css':
      return formatCss(snap);
    case 'xpath':
      return formatXPath(snap);
    case 'playwright':
      return formatPlaywright(snap);
    case 'detailed':
      return formatDetailed(snap);
    case 'json':
      return formatJson(snap, tokenOptimization);
  }
}

export function formatBatch(
  items: MultiSelectItem[],
  batchFormat: BatchFormat,
): string {
  return items
    .map((item, idx) => {
      const body = batchFormat === 'detailed' ? item.detailed : item.compact;
      return `${idx + 1}. ${body}`;
    })
    .join(batchFormat === 'detailed' ? '\n\n' : '\n');
}
