import { describe, expect, it } from 'vitest';
import { generateSelectors, isGeneratedToken } from '../../src/core/selector-engine';

describe('selector-engine', () => {
  it('identifies generated CSS-in-JS, React useId, radix, UUID, and hash tokens', () => {
    expect(isGeneratedToken('css-1dbjc4n')).toBe(true);
    expect(isGeneratedToken('sc-bdVaJa')).toBe(true);
    expect(isGeneratedToken('jsx-123456')).toBe(true);
    expect(isGeneratedToken(':r1a:')).toBe(true);
    expect(isGeneratedToken('radix-12')).toBe(true);
    expect(isGeneratedToken('Button_root__x9k2P')).toBe(true);
    expect(isGeneratedToken('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isGeneratedToken('checkout-btn')).toBe(false);
    expect(isGeneratedToken('primary-nav')).toBe(false);
  });

  it('prioritizes data-testid and escapes special characters in IDs', () => {
    document.body.innerHTML = `
      <button id="user:1.name" data-testid="save-btn" class="css-1ab2c3 active p-4">Save</button>
    `;
    const btn = document.querySelector('button')!;
    const res = generateSelectors(btn);
    expect(res.css).toBe('[data-testid="save-btn"]');
    expect(res.confidence).toBe('stable');
    expect(res.unique).toBe(true);
    expect(res.playwright).toBe('getByTestId("save-btn")');
  });

  it('escapes special characters in stable IDs when no testid exists', () => {
    document.body.innerHTML = `<div id="item.1/alpha">Hello</div>`;
    const div = document.querySelector('div')!;
    const res = generateSelectors(div);
    expect(res.unique).toBe(true);
    expect(document.querySelectorAll(res.css)[0]).toBe(div);
  });

  it('handles duplicate siblings with fragile structural path and flags confidence', () => {
    document.body.innerHTML = `
      <ul class="list">
        <li>Item</li>
        <li>Item</li>
        <li id="target-parent"><span>Dup</span><span>Dup</span></li>
      </ul>
    `;
    const spans = document.querySelectorAll('#target-parent span');
    const second = spans[1]!;
    const res = generateSelectors(second);
    expect(res.unique).toBe(true);
    expect(res.confidence).toBe('fragile');
    expect(document.querySelectorAll(res.css)[0]).toBe(second);
  });

  it('handles open Shadow DOM and notes XPath limitation', () => {
    document.body.innerHTML = `<div id="host"></div>`;
    const host = document.getElementById('host')!;
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<button data-testid="shadow-cta">Launch</button>`;
    const innerBtn = shadow.querySelector('button')!;

    const res = generateSelectors(innerBtn, { shadowHostChain: [host] });
    expect(res.inShadowDom).toBe(true);
    expect(res.shadowHostChain).toEqual(['#host']);
    expect(res.css).toBe('[data-testid="shadow-cta"]');
    expect(res.unique).toBe(true);
    expect(res.xpathNote).toContain('shadow roots');
    expect(res.playwright).toBe('locator("#host").getByTestId("shadow-cta")');
  });
});
