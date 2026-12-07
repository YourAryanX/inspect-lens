import { cssEscape } from './css-escape';

const IMPLICIT_ROLES: Record<string, string | ((el: Element) => string)> = {
  a: (el) => (el.hasAttribute('href') ? 'link' : ''),
  area: (el) => (el.hasAttribute('href') ? 'link' : ''),
  article: 'article',
  aside: 'complementary',
  button: 'button',
  datalist: 'listbox',
  details: 'group',
  dialog: 'dialog',
  fieldset: 'group',
  figure: 'figure',
  footer: (el) => (el.closest('article, aside, main, nav, section') ? '' : 'contentinfo'),
  form: 'form',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  header: (el) => (el.closest('article, aside, main, nav, section') ? '' : 'banner'),
  hr: 'separator',
  img: (el) => (el.getAttribute('alt') === '' ? 'presentation' : 'img'),
  input: (el) => {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    switch (type) {
      case 'button':
      case 'image':
      case 'reset':
      case 'submit':
        return 'button';
      case 'checkbox':
        return 'checkbox';
      case 'radio':
        return 'radio';
      case 'range':
        return 'slider';
      case 'number':
        return 'spinbutton';
      case 'search':
        return el.hasAttribute('list') ? 'combobox' : 'searchbox';
      case 'email':
      case 'tel':
      case 'text':
      case 'url':
        return el.hasAttribute('list') ? 'combobox' : 'textbox';
      default:
        return '';
    }
  },
  li: 'listitem',
  main: 'main',
  menu: 'list',
  nav: 'navigation',
  ol: 'list',
  optgroup: 'group',
  option: 'option',
  output: 'status',
  progress: 'progressbar',
  section: (el) =>
    el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')
      ? 'region'
      : '',
  select: (el) =>
    el.hasAttribute('multiple') || Number(el.getAttribute('size') || 0) > 1
      ? 'listbox'
      : 'combobox',
  summary: 'button',
  svg: 'img',
  table: 'table',
  tbody: 'rowgroup',
  td: 'cell',
  textarea: 'textbox',
  tfoot: 'rowgroup',
  th: 'columnheader',
  thead: 'rowgroup',
  tr: 'row',
  ul: 'list',
};

export function getImplicitRole(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const entry = IMPLICIT_ROLES[tag];
  if (!entry) return '';
  return typeof entry === 'function' ? entry(el) : entry;
}

export function getExplicitRole(el: Element): string {
  const raw = el.getAttribute('role');
  if (!raw) return '';
  const first = raw.trim().split(/\s+/)[0];
  return first ? first.toLowerCase() : '';
}

export function getEffectiveRole(el: Element): {
  role: string;
  explicitRole: string;
  implicitRole: string;
  shouldEmitRole: boolean;
} {
  const explicitRole = getExplicitRole(el);
  const implicitRole = getImplicitRole(el);
  const role = explicitRole || implicitRole;

  // Include Role only when it adds information (explicit role, or different from the tag's obvious meaning)
  const tag = el.tagName.toLowerCase();
  const redundantTagRoles = new Set([
    'button:button',
    'a:link',
    'img:img',
    'nav:navigation',
    'main:main',
    'form:form',
    'table:table',
    'ul:list',
    'ol:list',
    'li:listitem',
    'textarea:textbox',
  ]);
  const isRedundant =
    !explicitRole && (!role || redundantTagRoles.has(`${tag}:${role}`));

  return {
    role,
    explicitRole,
    implicitRole,
    shouldEmitRole: Boolean(role) && !isRedundant,
  };
}

function isNodeHidden(node: Element): boolean {
  if (node.hasAttribute('hidden')) return true;
  if (node.getAttribute('aria-hidden') === 'true') return true;
  const tag = node.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'template' || tag === 'noscript') {
    return true;
  }
  const win = node.ownerDocument?.defaultView;
  if (win && typeof win.getComputedStyle === 'function') {
    try {
      const style = win.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return true;
      }
    } catch {
      // Ignore computed style errors in detached/restricted nodes
    }
  }
  return false;
}

export function getVisibleTextContent(el: Element): string {
  const parts: string[] = [];

  function walk(node: Node): void {
    if (node.nodeType === 3 /* TEXT_NODE */) {
      const txt = node.nodeValue || '';
      if (txt.trim()) parts.push(txt.trim());
      return;
    }
    if (node.nodeType !== 1 /* ELEMENT_NODE */) return;
    const elem = node as Element;
    if (isNodeHidden(elem)) return;

    // For embedded img inside buttons/links, use alt text if present
    if (elem.tagName.toLowerCase() === 'img') {
      const alt = elem.getAttribute('alt')?.trim();
      if (alt) parts.push(alt);
      return;
    }
    for (let i = 0; i < elem.childNodes.length; i++) {
      const child = elem.childNodes[i];
      if (child) walk(child);
    }
  }

  walk(el);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function resolveLabelledBy(el: Element): string {
  const attr = el.getAttribute('aria-labelledby');
  if (!attr) return '';
  const root = el.getRootNode() as Document | ShadowRoot;
  const doc = el.ownerDocument;
  const ids = attr.trim().split(/\s+/);
  const chunks: string[] = [];

  for (const id of ids) {
    if (!id) continue;
    let ref: Element | null = null;
    if (typeof (root as Document).getElementById === 'function') {
      ref = (root as Document).getElementById(id);
    }
    if (!ref && typeof root.querySelector === 'function') {
      try {
        ref = root.querySelector(`#${cssEscape(id)}`);
      } catch {
        ref = null;
      }
    }
    if (!ref && doc) {
      ref = doc.getElementById(id);
    }
    if (ref) {
      const text = getVisibleTextContent(ref);
      if (text) chunks.push(text);
    }
  }

  return chunks.join(' ').replace(/\s+/g, ' ').trim();
}

function resolveNativeLabel(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (tag !== 'input' && tag !== 'select' && tag !== 'textarea' && tag !== 'meter' && tag !== 'progress') {
    return '';
  }
  const id = el.getAttribute('id');
  const root = el.getRootNode() as Document | ShadowRoot;
  if (id && typeof root.querySelector === 'function') {
    try {
      const label = root.querySelector(`label[for="${cssEscape(id)}"]`);
      if (label) {
        const text = getVisibleTextContent(label);
        if (text) return text;
      }
    } catch {
      // Ignore invalid selector
    }
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    // Avoid pulling the input's own placeholder/options if possible; walk label minus control
    const cloneParts: string[] = [];
    for (let i = 0; i < wrappingLabel.childNodes.length; i++) {
      const child = wrappingLabel.childNodes[i];
      if (!child || child === el) continue;
      if (child.nodeType === 3) {
        const txt = child.nodeValue?.trim();
        if (txt) cloneParts.push(txt);
      } else if (child.nodeType === 1) {
        const elem = child as Element;
        if (!elem.contains(el) && !isNodeHidden(elem)) {
          const txt = getVisibleTextContent(elem);
          if (txt) cloneParts.push(txt);
        }
      }
    }
    const text = cloneParts.join(' ').replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return '';
}

/**
 * Simplified accname algorithm:
 * 1. aria-labelledby
 * 2. aria-label
 * 3. Native <label for> or wrapping <label>
 * 4. alt (for img/area/input[type=image])
 * 5. Button value (input[type=submit|button|reset]) or placeholder
 * 6. title attribute
 * 7. SVG <title> child
 * 8. Visible text content (for buttons, links, headings, etc.)
 *
 * Never reads password or user-entered input values.
 */
export function computeAccessibleName(el: Element): string {
  const labelledBy = resolveLabelledBy(el);
  if (labelledBy) return labelledBy;

  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel) return ariaLabel;

  const nativeLabel = resolveNativeLabel(el);
  if (nativeLabel) return nativeLabel;

  const tag = el.tagName.toLowerCase();

  if (tag === 'img' || tag === 'area') {
    const alt = el.getAttribute('alt')?.trim();
    if (alt) return alt;
  }

  if (tag === 'input') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (type === 'image') {
      const alt = el.getAttribute('alt')?.trim();
      if (alt) return alt;
    }
    if (type === 'submit' || type === 'button' || type === 'reset') {
      const val = el.getAttribute('value')?.trim();
      if (val) return val;
      if (type === 'submit') return 'Submit';
      if (type === 'reset') return 'Reset';
    }
    const placeholder = el.getAttribute('placeholder')?.trim();
    if (placeholder) return placeholder;
  }

  if (tag === 'textarea') {
    const placeholder = el.getAttribute('placeholder')?.trim();
    if (placeholder) return placeholder;
  }

  if (tag === 'svg') {
    const titleEl = el.querySelector(':scope > title');
    const svgTitle = titleEl?.textContent?.trim();
    if (svgTitle) return svgTitle;
  }

  const title = el.getAttribute('title')?.trim();

  // Text content for text-bearing controls & containers
  if (
    tag !== 'input' &&
    tag !== 'textarea' &&
    tag !== 'select' &&
    tag !== 'img'
  ) {
    const text = getVisibleTextContent(el);
    if (text) return text;
  }

  if (title) return title;
  return '';
}
