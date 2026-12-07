import { describe, expect, it } from 'vitest';
import { computeAccessibleName, getEffectiveRole } from '../../src/core/accessible-name';

describe('accessible-name and role', () => {
  it('resolves aria-labelledby, aria-label, native label, alt, placeholder, and text', () => {
    document.body.innerHTML = `
      <span id="lbl-1">Billing</span>
      <span id="lbl-2">Address</span>
      <input id="addr" aria-labelledby="lbl-1 lbl-2" />
      <button aria-label="Close modal"><svg><path /></svg></button>
      <label for="email">Work Email</label>
      <input id="email" type="email" placeholder="you@co.com" value="secret@co.com" />
      <img src="/logo.png" alt="Acme Logo" />
      <input type="password" value="super-secret-pw" placeholder="Password" />
      <button id="vis-btn">Save <span style="display:none">Hidden</span> Changes</button>
    `;

    const addr = document.getElementById('addr')!;
    expect(computeAccessibleName(addr)).toBe('Billing Address');

    const closeBtn = document.querySelector('button[aria-label]')!;
    expect(computeAccessibleName(closeBtn)).toBe('Close modal');

    const email = document.getElementById('email')!;
    expect(computeAccessibleName(email)).toBe('Work Email');

    const img = document.querySelector('img')!;
    expect(computeAccessibleName(img)).toBe('Acme Logo');

    const pw = document.querySelector('input[type="password"]')!;
    expect(computeAccessibleName(pw)).toBe('Password');
    expect(computeAccessibleName(pw)).not.toContain('super-secret-pw');

    const visBtn = document.getElementById('vis-btn')!;
    expect(computeAccessibleName(visBtn)).toBe('Save Changes');
  });

  it('computes implicit vs explicit roles and suppresses redundant roles', () => {
    document.body.innerHTML = `
      <button id="b1">Click</button>
      <div id="b2" role="button" tabindex="0">Div Button</div>
      <a id="a1" href="/home">Home</a>
    `;

    const b1 = getEffectiveRole(document.getElementById('b1')!);
    expect(b1.implicitRole).toBe('button');
    expect(b1.shouldEmitRole).toBe(false);

    const b2 = getEffectiveRole(document.getElementById('b2')!);
    expect(b2.explicitRole).toBe('button');
    expect(b2.shouldEmitRole).toBe(true);

    const a1 = getEffectiveRole(document.getElementById('a1')!);
    expect(a1.implicitRole).toBe('link');
    expect(a1.shouldEmitRole).toBe(false);
  });
});
