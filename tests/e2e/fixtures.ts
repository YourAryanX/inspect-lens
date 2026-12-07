import http from 'node:http';

const MAIN_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>InspectLens E2E Fixture</title>
  <style>
    body { font-family: sans-serif; margin: 0; padding: 24px; height: 2200px; }
    .section { margin-bottom: 24px; padding: 12px; border: 1px solid #cbd5e1; }
    .overlap-wrap { position: relative; width: 200px; height: 48px; }
    .overlap-under { position: absolute; inset: 0; }
    .overlap-glass { position: absolute; inset: 0; pointer-events: none; background: rgba(0,0,0,0.05); }
    .dropdown { position: relative; display: inline-block; }
    .dropdown-menu { display: block; margin-top: 4px; padding: 6px; border: 1px solid #94a3b8; }
  </style>
</head>
<body>
  <h1 id="page-title">InspectLens Fixture</h1>

  <div class="section">
    <a id="nav-link" href="/target-page?token=topsecret999&tab=info">Go Target</a>
    <button id="destructive-btn" data-testid="delete-account" type="button">Delete Account</button>
    <form id="demo-form">
      <label for="pw-input">Password</label>
      <input id="pw-input" type="password" value="hunter2-secret" placeholder="Enter password" />
      <label><input id="agree-cb" type="checkbox" checked /> Agree</label>
      <input id="r-one" type="radio" name="tier" value="pro" />
      <select id="plan-select" aria-label="Plan">
        <option value="free">Free</option>
        <option value="pro">Pro</option>
      </select>
      <textarea id="bio-area" placeholder="Short bio">user bio text</textarea>
      <button id="submit-btn" type="submit">Submit Form</button>
    </form>
    <div id="counters" data-submit-count="0" data-delete-count="0" data-ctx-count="0"></div>
  </div>

  <div class="section">
    <button id="svg-btn" aria-label="Star item">
      <svg width="24" height="24" viewBox="0 0 24 24"><path d="M12 2l3 7h7l-5.5 4.5 2 7L12 16l-6.5 4.5 2-7L2 9h7z"/></svg>
    </button>
    <div id="ctx-zone" style="padding:12px;border:1px dashed #64748b;">Right-click zone</div>
    <div id="nested-outer" style="padding:12px;background:#e2e8f0;">
      Outer
      <button id="nested-inner" type="button">Nested Inner</button>
    </div>
    <div class="overlap-wrap">
      <button id="under-btn" class="overlap-under" type="button">Under Glass</button>
      <div class="overlap-glass"></div>
    </div>
    <div><span></span></div>
  </div>

  <div class="section">
    <div id="open-shadow-host"></div>
    <div id="closed-shadow-host"></div>
  </div>

  <div class="section">
    <div id="spa-root"></div>
    <button id="spa-add" type="button">Add Dynamic Item</button>
  </div>

  <div class="section">
    <iframe id="same-origin-frame" src="/same-frame" width="320" height="90"></iframe>
    <iframe id="cross-origin-frame" src="http://127.0.0.1:__PORT2__/cross-frame" width="320" height="90"></iframe>
  </div>

  <script>
    let submitCount = 0;
    let deleteCount = 0;
    let ctxCount = 0;
    const counters = document.getElementById('counters');

    document.getElementById('demo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      submitCount++;
      counters.dataset.submitCount = String(submitCount);
    });
    document.getElementById('destructive-btn').addEventListener('click', () => {
      deleteCount++;
      counters.dataset.deleteCount = String(deleteCount);
    });
    document.getElementById('ctx-zone').addEventListener('contextmenu', (e) => {
      e.preventDefault();
      ctxCount++;
      counters.dataset.ctxCount = String(ctxCount);
    });

    const openHost = document.getElementById('open-shadow-host');
    const openShadow = openHost.attachShadow({ mode: 'open' });
    openShadow.innerHTML = '<button data-testid="open-shadow-btn" style="padding:8px;">Open Shadow Button</button>';

    const closedHost = document.getElementById('closed-shadow-host');
    const closedShadow = closedHost.attachShadow({ mode: 'closed' });
    closedShadow.innerHTML = '<button style="padding:8px;">Closed Shadow Button</button>';

    document.getElementById('spa-add').addEventListener('click', () => {
      const root = document.getElementById('spa-root');
      root.innerHTML = '<button id="dynamic-btn">Dynamic Action</button>';
    });
  </script>
</body>
</html>`;

const SAME_FRAME_HTML = `<!doctype html>
<html><body style="margin:8px;font-family:sans-serif;">
  <button id="same-frame-btn" data-testid="same-frame-cta">Same Frame Button</button>
</body></html>`;

const CROSS_FRAME_HTML = `<!doctype html>
<html><body style="margin:8px;font-family:sans-serif;">
  <button id="cross-frame-btn" data-testid="cross-frame-cta">Cross Frame Button</button>
</body></html>`;

function build10kHtml() {
  const rows: string[] = [];
  for (let i = 0; i < 2500; i++) {
    rows.push(
      `<div class="row-item" data-idx="${i}"><span>Row ${i}</span><b>Val</b><button type="button" data-testid="row-btn-${i}">Act ${i}</button></div>`,
    );
  }
  return `<!doctype html><html><body style="margin:16px;font-family:sans-serif;">${rows.join('')}</body></html>`;
}

export interface FixtureServers {
  url1: string;
  url2: string;
  close: () => Promise<void>;
}

export async function startFixtureServers(): Promise<FixtureServers> {
  let port2 = 0;
  const server2 = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(CROSS_FRAME_HTML);
  });

  await new Promise<void>((resolve) => {
    server2.listen(0, '127.0.0.1', () => {
      const addr = server2.address();
      if (addr && typeof addr === 'object') port2 = addr.port;
      resolve();
    });
  });

  const server1 = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/same-frame') {
      res.end(SAME_FRAME_HTML);
      return;
    }
    if (req.url === '/10k') {
      res.end(build10kHtml());
      return;
    }
    if (req.url?.startsWith('/target-page')) {
      res.end('<!doctype html><html><body><h1>Navigated!</h1></body></html>');
      return;
    }
    res.end(MAIN_HTML.replace('__PORT2__', String(port2)));
  });

  let port1 = 0;
  await new Promise<void>((resolve) => {
    server1.listen(0, '127.0.0.1', () => {
      const addr = server1.address();
      if (addr && typeof addr === 'object') port1 = addr.port;
      resolve();
    });
  });

  return {
    url1: `http://127.0.0.1:${port1}`,
    url2: `http://127.0.0.1:${port2}`,
    close: async () => {
      await Promise.all([
        new Promise<void>((r) => server1.close(() => r())),
        new Promise<void>((r) => server2.close(() => r())),
      ]);
    },
  };
}
