const SECRET_PARAM_PATTERN =
  /^(token|key|auth|session|sig|signature|code|password|passwd|secret|jwt|bearer|access_token|refresh_token|id_token|api_key|apikey|client_secret|state|nonce|csrf)$/i;

const SECRET_ATTR_NAME_PATTERN =
  /(token|secret|password|passwd|auth|session|cookie|jwt|bearer|apikey|api-key|api_key|private|credential|csrf|nonce|sig)/i;

const JWT_LIKE_PATTERN = /^eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;
const LONG_SECRET_VALUE_PATTERN = /^[A-Za-z0-9+/_=-]{32,}$/;

/**
 * Collapses whitespace, strips newlines and control characters,
 * escapes double quotes, and truncates with an ellipsis.
 */
export function sanitizeInlineText(raw: string, maxLen = 60): string {
  if (!raw) return '';
  // Strip ASCII control chars (0x00-0x1F, 0x7F) and collapse whitespace
  const collapsed = raw
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!collapsed) return '';

  const truncated =
    collapsed.length > maxLen
      ? `${collapsed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
      : collapsed;

  return truncated.replace(/"/g, '\\"');
}

export function isSecretAttributeName(name: string): boolean {
  return SECRET_ATTR_NAME_PATTERN.test(name);
}

export function looksLikeSecretValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (JWT_LIKE_PATTERN.test(trimmed)) return true;
  if (trimmed.length >= 36 && LONG_SECRET_VALUE_PATTERN.test(trimmed) && !trimmed.includes(' ')) {
    return true;
  }
  return false;
}

export function maskDataAttributeValue(attrName: string, value: string): string {
  if (isSecretAttributeName(attrName) || looksLikeSecretValue(value)) {
    return '[REDACTED]';
  }
  return sanitizeInlineText(value, 80);
}

export function sanitizeUrl(rawUrl: string, currentOrigin: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) return 'data-uri';
  if (trimmed.startsWith('javascript:')) return 'javascript:void(0)';

  try {
    const base = currentOrigin || 'https://example.invalid';
    const parsed = new URL(trimmed, base);

    // Redact secret query parameter values while keeping key structure
    const nextParams = new URLSearchParams();
    parsed.searchParams.forEach((val, key) => {
      if (SECRET_PARAM_PATTERN.test(key) || isSecretAttributeName(key)) {
        nextParams.set(key, '[REDACTED]');
      } else {
        nextParams.set(key, val);
      }
    });

    const query = nextParams.toString();
    const search = query ? `?${query}` : '';
    const hash = parsed.hash || '';

    if (currentOrigin && parsed.origin === currentOrigin) {
      return sanitizeInlineText(`${parsed.pathname}${search}${hash}`, 100);
    }

    return sanitizeInlineText(
      `${parsed.origin}${parsed.pathname}${search}${hash}`,
      120,
    );
  } catch {
    return sanitizeInlineText(trimmed, 100);
  }
}

export function sanitizeSrc(rawSrc: string, currentOrigin: string): string {
  const trimmed = rawSrc.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) return 'data-uri';
  if (trimmed.startsWith('blob:')) return 'blob-uri';
  return sanitizeUrl(trimmed, currentOrigin);
}
