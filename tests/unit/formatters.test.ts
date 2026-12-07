import { describe, expect, it } from 'vitest';
import { analyzeElement } from '../../src/core/element-analyzer';
import { formatBatch, formatSnapshot } from '../../src/core/formatters';
import { calculateSavingsPercent, estimateTokens } from '../../src/core/token-estimator';
import { DEFAULT_SETTINGS } from '../../src/core/types';

describe('formatters & token estimator', () => {
  it('produces deterministic Compact, CSS, XPath, Playwright, Detailed, and JSON outputs', () => {
    document.body.innerHTML = `
      <main>
        <a id="pricing-link" class="nav-link active" href="https://app.example.com/pricing?token=abc123&plan=pro">
          View Pricing
        </a>
      </main>
    `;
    const link = document.getElementById('pricing-link')!;
    const snap = analyzeElement(
      {
        element: link,
        shadowHostChain: [],
        inOpenShadowDom: false,
        inClosedShadowDom: false,
        iframeElement: null,
        promotedFromSvg: false,
      },
      DEFAULT_SETTINGS,
      { currentOrigin: 'https://app.example.com' },
    );

    const compact = formatSnapshot(snap, 'compact');
    expect(compact).toContain('Element: a');
    expect(compact).toContain('Name: "View Pricing"');
    expect(compact).toContain('ID: "pricing-link"');
    expect(compact).toContain('Class: "nav-link"');
    expect(compact).not.toContain('active');
    expect(compact).toContain('Href: "/pricing?token=%5BREDACTED%5D&plan=pro"');
    expect(compact).toContain('CSS: "#pricing-link"');
    // Text omitted when equal to Name
    expect(compact).not.toContain('Text: "View Pricing"');

    expect(formatSnapshot(snap, 'css')).toBe('#pricing-link');
    expect(formatSnapshot(snap, 'xpath')).toBe('//a[@id="pricing-link"]');
    expect(formatSnapshot(snap, 'playwright')).toBe('getByRole("link", { name: "View Pricing" })');

    const detailed = formatSnapshot(snap, 'detailed');
    expect(detailed).toContain('Hierarchy: body > main > a#pricing-link');

    const json = JSON.parse(formatSnapshot(snap, 'json'));
    expect(json.schemaVersion).toBe('1.0');
    expect(json.tag).toBe('a');
    expect(json.selectors.css).toBe('#pricing-link');

    const tokensCompact = estimateTokens(compact);
    const tokensDetailed = estimateTokens(detailed);
    expect(tokensCompact).toBeGreaterThan(0);
    expect(tokensCompact).toBeLessThan(tokensDetailed);
    expect(calculateSavingsPercent(compact, detailed)).toBeGreaterThan(0);

    const batch = formatBatch(
      [
        { id: '1', snapshot: snap, compact, detailed, label: 'View Pricing', selector: '#pricing-link' },
      ],
      'compact',
    );
    expect(batch).toBe(`1. ${compact}`);
  });

  it('supports high, medium, and low token optimization levels with strict redaction', () => {
    document.body.innerHTML = `
      <main class="shell">
        <form id="auth-form">
          <button id="save-btn" data-testid="save-changes" class="btn primary" type="submit" data-auth-token="secret123">
            Save Changes
          </button>
        </form>
      </main>
    `;
    const btn = document.getElementById('save-btn')!;
    const detected = {
      element: btn,
      shadowHostChain: [],
      inOpenShadowDom: false,
      inClosedShadowDom: false,
      iframeElement: null,
      promotedFromSvg: false,
    };

    const snapMed = analyzeElement(detected, DEFAULT_SETTINGS, {
      currentOrigin: 'https://app.example.com',
    });
    const snapLow = analyzeElement(
      detected,
      { ...DEFAULT_SETTINGS, tokenOptimization: 'low' },
      { currentOrigin: 'https://app.example.com' },
    );

    const outHigh = formatSnapshot(snapMed, 'compact', 'high');
    const outMed = formatSnapshot(snapMed, 'compact', 'medium');
    const outLow = formatSnapshot(snapLow, 'compact', 'low');

    expect(outHigh).toBe('Element: button | Name: "Save Changes" | CSS: "[data-testid=\\"save-changes\\"]"');
    expect(outMed).toContain('ID: "save-btn"');
    expect(outMed).toContain('Class: "btn primary"');

    expect(outLow).toContain('Playwright: getByTestId("save-changes")');
    expect(outLow).toContain('Hierarchy: body > main.shell > form#auth-form > button#save-btn');
    expect(outLow).toContain('Parents:');
    expect(outLow).toContain('Box:');
    expect(outLow).toContain('data-auth-token="[REDACTED]"');
    expect(outLow).not.toContain('secret123');

    expect(estimateTokens(outHigh)).toBeLessThan(estimateTokens(outMed));
    expect(estimateTokens(outMed)).toBeLessThan(estimateTokens(outLow));

    const jsonHigh = JSON.parse(formatSnapshot(snapMed, 'json', 'high'));
    expect(Object.keys(jsonHigh)).toEqual(['schemaVersion', 'tag', 'accessibleName', 'css']);
  });
});
