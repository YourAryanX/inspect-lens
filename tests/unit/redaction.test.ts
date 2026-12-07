import { describe, expect, it } from 'vitest';
import {
  maskDataAttributeValue,
  sanitizeInlineText,
  sanitizeSrc,
  sanitizeUrl,
} from '../../src/core/redaction';

describe('redaction', () => {
  it('collapses whitespace, strips control chars, escapes quotes, and truncates', () => {
    const input = '  Hello\n\t "World"\u0007  ';
    expect(sanitizeInlineText(input, 60)).toBe('Hello \\"World\\"');
    expect(sanitizeInlineText('a'.repeat(70), 20)).toHaveLength(20);
    expect(sanitizeInlineText('a'.repeat(70), 20).endsWith('…')).toBe(true);
  });

  it('outputs path only for same-origin links and redacts secret query params', () => {
    const url = 'https://app.example.com/dashboard?tab=billing&token=secret123&sig=abc';
    expect(sanitizeUrl(url, 'https://app.example.com')).toBe(
      '/dashboard?tab=billing&token=%5BREDACTED%5D&sig=%5BREDACTED%5D',
    );
  });

  it('keeps origin for cross-origin links while redacting secret params', () => {
    const url = 'https://auth.other.com/login?code=xyz&next=/home';
    expect(sanitizeUrl(url, 'https://app.example.com')).toBe(
      'https://auth.other.com/login?code=%5BREDACTED%5D&next=%2Fhome',
    );
  });

  it('collapses data: URIs to data-uri', () => {
    expect(sanitizeSrc('data:image/png;base64,iVBORw0KGgo=', 'https://app.example.com')).toBe(
      'data-uri',
    );
  });

  it('masks secret data-* attributes and JWT-like values', () => {
    expect(maskDataAttributeValue('data-auth-token', 'abc')).toBe('[REDACTED]');
    expect(
      maskDataAttributeValue('data-payload', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig'),
    ).toBe('[REDACTED]');
    expect(maskDataAttributeValue('data-testid', 'submit-btn')).toBe('submit-btn');
  });
});
