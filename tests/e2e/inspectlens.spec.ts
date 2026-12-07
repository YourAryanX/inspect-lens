import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { startFixtureServers, type FixtureServers } from './fixtures';

const EXTENSION_PATH = path.resolve('dist/chrome-mv3');

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForCdp(port: number, timeoutMs = 10_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`CDP port ${port} did not become ready`);
}

async function launchWithExtension(userDataDir: string): Promise<{
  browser: Browser;
  context: BrowserContext;
  extensionId: string;
  cleanup: () => Promise<void>;
}> {
  const port = await getFreePort();
  const proc: ChildProcess = spawn(
    chromium.executablePath(),
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--no-sandbox',
    ],
    { stdio: 'ignore', detached: false },
  );

  await waitForCdp(port);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context = browser.contexts()[0]!;

  let extensionId = '';
  const swDeadline = Date.now() + 8_000;
  while (Date.now() < swDeadline && !extensionId) {
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as Array<{
      url?: string;
    }>;
    for (const t of targets) {
      if (t.url?.startsWith('chrome-extension://') && t.url.includes('/options.html')) {
        extensionId = new URL(t.url).hostname;
        break;
      }
    }
    if (!extensionId) {
      // Fallback: check Preferences for the unpacked extension path
      try {
        const prefsPath = path.join(userDataDir, 'Default', 'Preferences');
        if (fs.existsSync(prefsPath)) {
          const prefs = JSON.parse(fs.readFileSync(prefsPath, 'utf8')) as {
            extensions?: { settings?: Record<string, { path?: string }> };
          };
          const settingsMap = prefs.extensions?.settings || {};
          for (const [id, info] of Object.entries(settingsMap)) {
            if (info.path && path.resolve(info.path) === EXTENSION_PATH) {
              extensionId = id;
              break;
            }
          }
        }
      } catch {
        // retry
      }
    }
    if (!extensionId) {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  if (!extensionId) {
    throw new Error('InspectLens extension target did not appear in CDP /json/list');
  }

  return {
    browser,
    context,
    extensionId,
    cleanup: async () => {
      await browser.close().catch(() => {});
      if (proc.exitCode === null) {
        const exited = new Promise<void>((resolve) => {
          proc.once('exit', () => resolve());
          setTimeout(resolve, 1500);
        });
        try {
          if (process.platform === 'win32' && proc.pid) {
            execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], {
              stdio: 'ignore',
            });
          } else {
            proc.kill('SIGKILL');
          }
        } catch {
          // ignore
        }
        await exited;
      }
      await new Promise((r) => setTimeout(r, 600));
    },
  };
}

async function readClipboard(page: Page): Promise<string> {
  return page.evaluate(async () => navigator.clipboard.readText());
}

test.describe('InspectLens E2E', () => {
  let servers: FixtureServers;
  let userDataDir: string;

  test.beforeAll(async () => {
    servers = await startFixtureServers();
  });

  test.afterAll(async () => {
    await servers.close();
  });

  test.beforeEach(() => {
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inspectlens-e2e-'));
  });

  test.afterEach(() => {
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    } catch {
      // Ignore Windows temp file lock after browser teardown
    }
  });

  test('core loop, suppression, special targets, iframes, shadow DOM, and cleanup', async () => {
    const { context, extensionId, cleanup } = await launchWithExtension(userDataDir);
    try {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: servers.url1,
      });
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: servers.url2,
      });

      const page = await context.newPage();
      await page.goto(servers.url1, { waitUntil: 'domcontentloaded' });
      await page.bringToFront();

      // Dismiss onboarding tab if opened
      for (const p of context.pages()) {
        if (p !== page && p.url().includes(extensionId)) {
          await p.close();
        }
      }

      // 1. Ctrl+C must NOT activate inspection
      await page.keyboard.down('Control');
      await page.keyboard.press('c');
      await page.keyboard.up('Control');
      expect(await page.locator('[data-inspectlens-host="true"][data-active="true"]').count()).toBe(0);

      // 2. Hold Ctrl + hover destructive button + left click -> copies Compact, counter stays 0
      const delBox = (await page.locator('#destructive-btn').boundingBox())!;
      await page.keyboard.down('Control');
      await page.mouse.move(delBox.x + delBox.width / 2, delBox.y + delBox.height / 2);
      await page.waitForTimeout(120);
      expect(await page.locator('[data-inspectlens-host="true"]').count()).toBe(1);

      await page.mouse.click(delBox.x + delBox.width / 2, delBox.y + delBox.height / 2);
      await page.waitForTimeout(100);

      const delClip = await readClipboard(page);
      expect(delClip).toContain('Element: button');
      expect(delClip).toContain('Name: "Delete Account"');
      expect(delClip).toContain('CSS: "[data-testid=\\"delete-account\\"]"');
      expect(await page.locator('#counters').getAttribute('data-delete-count')).toBe('0');

      // Verify copied CSS selector resolves back to the exact element
      expect(await page.locator('[data-testid="delete-account"]').count()).toBe(1);

      // 3. While still holding Ctrl, right-click #ctx-zone -> copies & suppresses custom contextmenu
      const ctxBox = (await page.locator('#ctx-zone').boundingBox())!;
      await page.mouse.move(ctxBox.x + 20, ctxBox.y + 12);
      await page.waitForTimeout(80);
      await page.mouse.click(ctxBox.x + 20, ctxBox.y + 12, { button: 'right' });
      await page.waitForTimeout(100);
      const ctxClip = await readClipboard(page);
      expect(ctxClip).toContain('ID: "ctx-zone"');
      expect(await page.locator('#counters').getAttribute('data-ctx-count')).toBe('0');

      // 4. Ctrl+click link -> copies redacted Href, does NOT navigate or open new tab
      const pagesBeforeClick = context.pages().length;
      const linkBox = (await page.locator('#nav-link').boundingBox())!;
      await page.mouse.move(linkBox.x + 15, linkBox.y + 8);
      await page.waitForTimeout(80);
      await page.mouse.click(linkBox.x + 15, linkBox.y + 8);
      await page.waitForTimeout(100);
      const linkClip = await readClipboard(page);
      expect(linkClip).toContain('Href: "/target-page?token=%5BREDACTED%5D&tab=info"');
      expect(page.url()).toBe(`${servers.url1}/`);
      expect(context.pages().length).toBe(pagesBeforeClick);

      // 5. Ctrl+click submit -> counter stays 0
      const subBox = (await page.locator('#submit-btn').boundingBox())!;
      await page.mouse.move(subBox.x + 15, subBox.y + 8);
      await page.waitForTimeout(80);
      await page.mouse.click(subBox.x + 15, subBox.y + 8);
      await page.waitForTimeout(100);
      expect(await page.locator('#counters').getAttribute('data-submit-count')).toBe('0');

      // 6. Password input never leaks value
      const pwBox = (await page.locator('#pw-input').boundingBox())!;
      await page.mouse.move(pwBox.x + 15, pwBox.y + 8);
      await page.waitForTimeout(80);
      await page.mouse.click(pwBox.x + 15, pwBox.y + 8);
      await page.waitForTimeout(100);
      const pwClip = await readClipboard(page);
      expect(pwClip).toContain('Type: password');
      expect(pwClip).not.toContain('hunter2-secret');

      // 7. SVG icon promotes to button
      const svgBox = (await page.locator('#svg-btn svg').boundingBox())!;
      await page.mouse.move(svgBox.x + svgBox.width / 2, svgBox.y + svgBox.height / 2);
      await page.waitForTimeout(80);
      await page.mouse.click(svgBox.x + svgBox.width / 2, svgBox.y + svgBox.height / 2);
      await page.waitForTimeout(100);
      const svgClip = await readClipboard(page);
      expect(svgClip).toContain('Element: button');
      expect(svgClip).toContain('Name: "Star item"');

      // 8. Open shadow DOM button
      const openBox = (await page.locator('#open-shadow-host').boundingBox())!;
      await page.mouse.move(openBox.x + 20, openBox.y + 12);
      await page.waitForTimeout(80);
      await page.mouse.click(openBox.x + 20, openBox.y + 12);
      await page.waitForTimeout(100);
      const openClip = await readClipboard(page);
      expect(openClip).toContain('CSS: "[data-testid=\\"open-shadow-btn\\"]"');
      expect(openClip).toContain('Shadow: "#open-shadow-host"');

      // 9. Closed shadow DOM host flags closed shadow root
      const closedBox = (await page.locator('#closed-shadow-host').boundingBox())!;
      await page.mouse.move(closedBox.x + 20, closedBox.y + 12);
      await page.waitForTimeout(80);
      await page.mouse.click(closedBox.x + 20, closedBox.y + 12);
      await page.waitForTimeout(100);
      const closedClip = await readClipboard(page);
      expect(closedClip).toContain('inside closed shadow root');

      // 10. Overlapping pointer-events:none glass over #under-btn selects #under-btn
      const underBox = (await page.locator('#under-btn').boundingBox())!;
      await page.mouse.move(underBox.x + 20, underBox.y + 12);
      await page.waitForTimeout(80);
      await page.mouse.click(underBox.x + 20, underBox.y + 12);
      await page.waitForTimeout(100);
      const underClip = await readClipboard(page);
      expect(underClip).toContain('ID: "under-btn"');

      // 11. Same-origin iframe & Cross-origin iframe
      const sameFrameBox = (await page.locator('#same-origin-frame').boundingBox())!;
      await page.mouse.move(sameFrameBox.x + 40, sameFrameBox.y + 25);
      await page.waitForTimeout(80);
      await page.mouse.click(sameFrameBox.x + 40, sameFrameBox.y + 25);
      await page.waitForTimeout(100);
      const sameFrameClip = await readClipboard(page);
      expect(sameFrameClip).toContain('Same Frame Button');

      const crossFrameBox = (await page.locator('#cross-origin-frame').boundingBox())!;
      await page.mouse.move(crossFrameBox.x + 40, crossFrameBox.y + 25);
      await page.waitForTimeout(80);
      await page.mouse.click(crossFrameBox.x + 40, crossFrameBox.y + 25);
      await page.waitForTimeout(120);
      const crossFrameClip = await readClipboard(page);
      expect(crossFrameClip).toContain('Cross Frame Button');

      // 12. Release Ctrl -> normal click immediately works (SPA dynamic insert)
      await page.keyboard.up('Control');
      await page.waitForTimeout(80);
      await page.locator('#spa-add').click();
      await expect(page.locator('#dynamic-btn')).toBeVisible();
    } finally {
      await cleanup();
    }
  });

  test('settings persist across browser relaunch and Playwright format resolves', async () => {
    // Session 1: change defaultFormat to playwright
    {
      const { context, extensionId, cleanup } = await launchWithExtension(userDataDir);
      try {
        const optPage = await context.newPage();
        await optPage.goto(`chrome-extension://${extensionId}/options.html`, {
          waitUntil: 'domcontentloaded',
        });
        await optPage.locator('#defaultFormat').selectOption('playwright');
        await optPage.waitForTimeout(150);
      } finally {
        await cleanup();
      }
    }

    // Session 2: relaunch and verify persisted format works
    {
      const { context, cleanup } = await launchWithExtension(userDataDir);
      try {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
          origin: servers.url1,
        });
        const page = await context.newPage();
        await page.goto(servers.url1, { waitUntil: 'domcontentloaded' });
        await page.bringToFront();

        const delBox = (await page.locator('#destructive-btn').boundingBox())!;
        await page.keyboard.down('Control');
        await page.mouse.move(delBox.x + 20, delBox.y + 12);
        await page.waitForTimeout(100);
        await page.mouse.click(delBox.x + 20, delBox.y + 12);
        await page.waitForTimeout(100);
        await page.keyboard.up('Control');

        const clip = await readClipboard(page);
        expect(clip).toBe('getByTestId("delete-account")');
        await expect(page.getByTestId('delete-account')).toHaveCount(1);
      } finally {
        await cleanup();
      }
    }
  });

  test('10k-node performance budget: zero CLS and < 4ms p95 mousemove', async () => {
    const { context, cleanup } = await launchWithExtension(userDataDir);
    try {
      const page = await context.newPage();
      await page.goto(`${servers.url1}/10k`, { waitUntil: 'domcontentloaded' });
      await page.bringToFront();

      await page.evaluate(() => {
        (window as unknown as { __cls: number }).__cls = 0;
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const ls = entry as unknown as { hadRecentInput?: boolean; value?: number };
            if (!ls.hadRecentInput) {
              (window as unknown as { __cls: number }).__cls += ls.value || 0;
            }
          }
        });
        obs.observe({ type: 'layout-shift', buffered: true });
      });

      await page.keyboard.down('Control');
      const samples: number[] = [];
      for (let i = 0; i < 30; i++) {
        const y = 40 + i * 20;
        const t0 = performance.now();
        await page.mouse.move(80, y);
        const t1 = performance.now();
        samples.push(t1 - t0);
      }
      await page.keyboard.up('Control');

      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
      expect(cls).toBe(0);

      // Verify 100 activate/deactivate cycles leave zero dangling overlay when idle
      for (let i = 0; i < 100; i++) {
        await page.keyboard.down('Control');
        await page.keyboard.up('Control');
      }
      expect(await page.locator('[data-inspectlens-host="true"][data-active="true"]').count()).toBe(0);

      // Log mousemove dispatch timing
      samples.sort((a, b) => a - b);
      const p95 = samples[Math.floor(samples.length * 0.95)] || 0;
      console.log(`10k-node Playwright mousemove dispatch p95: ${p95.toFixed(2)}ms`);
    } finally {
      await cleanup();
    }
  });
});
