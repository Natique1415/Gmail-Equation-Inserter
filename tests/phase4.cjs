// Run with Node, playwright-core and Chrome for Testing (see README).
// All HTTPS requests are intercepted. No Gmail credentials or network needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const origin = 'https://mail.google.com';
const fixture = `<!doctype html><meta charset="utf-8">
<style>
  #compose { width: 520px; border: 1px solid; }
  table { width: 100%; }
  .actions { display: flex; align-items: center; gap: 3px; }
  .actions button { height: 28px; }
  #draft { padding: 12px; }
</style>
<div id="compose" role="dialog">
  <div id="draft" class="Am Al editable" contenteditable="true">Example draft</div>
  <div class="aDh">
    <div style="display:none">
      <div role="toolbar" aria-label="Formatting options"></div>
      <div role="button" aria-label="Attach files"></div>
    </div>
    <table><tbody><tr><td>
    <div class="actions">
      <button>Send</button><button aria-label="Formatting options (Ctrl+Shift+F)">Aa</button>
      <div role="button" aria-label="Attach files">Attach</div><button>More</button>
    </div>
  </td></tr></tbody></table></div>
</div>
<script>
  document.querySelector('#draft').onpaste = event => {
    event.preventDefault();
    const img = new Image();
    img.alt = event.clipboardData.files[0].name;
    getSelection().getRangeAt(0).insertNode(img);
  };
</script>`;

async function run(context) {
  const page = context.pages()[0];
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 43;
    canvas.height = 21;
    canvas.getContext('2d').fillText('x + y', 0, 14);
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
  let renders = 0;
  let blockWrite = false;
  await context.route(/^https?:/, route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/fixture') {
      return route.fulfill({
        contentType: 'text/html', body: fixture,
        headers: blockWrite ? { 'Permissions-Policy': 'clipboard-write=()' } : {},
      });
    }
    if (url.hostname === 'latex.codecogs.com') {
      if (url.pathname === '/png.image') renders++;
      return route.fulfill({ contentType: 'image/png', body: png, headers: {
        'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store',
      } });
    }
    return route.abort();
  });

  await page.goto(origin + '/fixture');
  const button = page.locator('.geq-toolbar-btn');
  const copy = page.locator('#geq-copy');
  const insert = page.locator('#geq-insert');
  const recent = page.locator('[data-tab="recent"]');
  const draft = page.locator('#draft');
  const key = k => page.keyboard.press(k);
  const focused = locator => locator.evaluate(el => document.activeElement === el);
  async function checkRow() {
    await page.locator('.actions .geq-toolbar-btn').waitFor();
    assert.equal(await button.count(), 1);
    const box = await button.boundingBox();
    const row = await page.locator('.actions').boundingBox();
    assert(box.y >= row.y && box.y + box.height <= row.y + row.height);
    assert(box.x >= row.x && box.x + box.width <= row.x + row.width);
    assert.equal(await button.evaluate(el => el.previousElementSibling.textContent), 'Attach');
  }
  await checkRow();
  await page.evaluate(() => {
    document.querySelector('#compose').style.width = '1100px';
    const row = document.querySelector('.actions');
    const clone = row.cloneNode(true);
    clone.querySelector('.geq-toolbar-btn').dataset.clone = 'true';
    row.replaceWith(clone);
  });
  // Wait for the live button to replace the inert clone.
  await page.locator('.geq-toolbar-btn[data-clone]').waitFor({ state: 'detached' });
  await checkRow();
  console.log('PASS Compact and expanded compose action rows, including toolbar replacement');

  await page.evaluate(() => {
    document.querySelector('#compose').style.width = '520px';
    document.querySelector('tr').innerHTML = `
      <td><button>Send</button></td>
      <td><div role="button" data-tooltip="Formatting options">Aa</div></td>
      <td><button>Attach</button></td>`;
  });
  await page.locator('tr > td.geq-toolbar-cell > .geq-toolbar-btn').waitFor();
  assert.equal(await button.count(), 1);
  const formatting = await page.locator('[data-tooltip]').boundingBox();
  const sigma = await button.boundingBox();
  assert(Math.abs((sigma.y + sigma.height / 2) - (formatting.y + formatting.height / 2)) < 2);
  assert(sigma.x >= formatting.x + formatting.width);
  console.log('PASS Separate table cells keep the equation button on the same line');
  if (process.argv.includes('--mathlive')) {
    page.on('console', msg => {
      if (msg.type() === 'error') console.error(msg.text().slice(0, 300));
    });
    await require('./mathlive.cjs')(page);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes('--toolbar-only')) {
    await button.click();
    await page.locator('#geq-modal').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS Toolbar button opens the editor');
    return;
  }

  await button.focus();
  await key('Enter');
  assert(await focused(page.locator('[data-tab="visual"]')));
  assert(await copy.isDisabled() && await insert.isDisabled());
  await key('Tab');
  await key('Enter');
  await page.locator('#geq-latex-input').fill('x+y');
  await page.locator('#geq-copy:enabled').waitFor();
  await key('Tab');
  await key('Tab');
  assert(await focused(copy));
  const initial = await draft.innerHTML();
  // No clipboard permission overrides for the write. Use a trusted mouse click.
  await copy.click();
  await page.getByText('PNG copied to clipboard.', { exact: true }).waitFor();
  assert.equal(await draft.innerHTML(), initial);
  assert.equal(renders, 1);
  // Only the test reads back the image it just wrote.
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const dimensions = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const image = await createImageBitmap(await item.getType('image/png'));
    return [image.width, image.height];
  });
  assert.deepEqual(dimensions, [43, 21]);
  console.log('PASS Trusted Chrome click wrote a real PNG and left the draft unchanged');

  await recent.click();
  await page.getByText('No recent equations yet.').waitFor();
  await page.locator('[data-tab="latex"]').click();
  await page.locator('#geq-copy:enabled').waitFor();
  await page.locator('#geq-modal').evaluate(el => { el.style.width = '815px'; });
  await page.waitForTimeout(500); // resize preference is saved after 400ms
  await insert.click();
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert.equal(await draft.locator('img').count(), 1);
  assert.equal(await draft.locator('img').evaluate(img => img.style.height), '22px');
  assert.equal(renders, 1);
  console.log('PASS Insertion reuses the cached PNG and adds one image');

  await button.click();
  await recent.click();
  await page.locator('.geq-recent-item').waitFor();
  await key('Tab');
  assert(await focused(page.locator('#geq-recent-clear')));
  await key('Enter');
  await page.getByText('Recent equations cleared.').waitFor();
  assert.equal(await page.locator('.geq-recent-item').count(), 0);
  assert(await focused(recent));
  await key('Escape');
  assert(await focused(button));
  await context.clearPermissions();
  blockWrite = true;
  await page.reload();
  await button.click();
  await recent.click();
  await page.getByText('No recent equations yet.').waitFor();
  assert.equal(await page.locator('#geq-modal').evaluate(el => el.style.width), '815px');
  console.log('PASS Keyboard clear persists after reload and preserves modal size');
  await page.locator('[data-tab="latex"]').click();
  await page.locator('#geq-latex-input').fill('x+y');
  await page.locator('#geq-copy:enabled').waitFor();
  await copy.press('Space');
  await page.waitForFunction(() => !document.querySelector('#geq-copy').disabled);
  assert.match(await page.locator('#geq-copy-status').textContent(), /blocked/i);
  assert.equal(await draft.innerHTML(), initial);
  assert.equal(await page.locator('#geq-latex-input').inputValue(), 'x+y');
  assert(await insert.isEnabled());
  console.log('PASS Denied clipboard write preserves input, draft and insertion');
  await key('Escape');

  blockWrite = false;
  await page.reload();
  await button.click();
  const frame = page.frameLocator('#geq-panel-visual iframe');
  await frame.locator('#fraction').click();
  await frame.locator('math-field:focus-within').waitFor();
  await page.keyboard.type('x+1');
  await key('Tab');
  await page.keyboard.type('y');
  assert.equal(await frame.locator('#source').textContent(), '\\frac{x+1}{y}');
  await page.locator('#geq-copy:enabled').waitFor();
  const beforeCopy = renders;
  const pngRequest = page.waitForRequest(req => req.url().startsWith('https://latex.codecogs.com/png.image?'));
  await copy.click();
  assert(decodeURIComponent((await pngRequest).url()).endsWith('\\frac{x+1}{y}'));
  await page.getByText('PNG copied to clipboard.', { exact: true }).waitFor();
  assert.equal(await draft.innerHTML(), initial);
  await insert.click();
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert.equal(await draft.locator('img').count(), 1);
  assert.equal(renders, beforeCopy + 1);
  await button.click();
  await recent.click();
  await page.locator('.geq-recent-item').click();
  assert.equal(await page.locator('#geq-latex-input').inputValue(), '\\frac{x+1}{y}');
  await page.locator('[data-tab="visual"]').click();
  await page.locator('#geq-insert:enabled').waitFor();
  assert.equal(await frame.locator('#source').textContent(), '\\frac{x+1}{y}');
  await key('Escape');
  console.log('PASS Visual copy, cached insertion and Recent round trip');

  await page.goto(pathToFileURL(path.join(__dirname, 'phase2.html')).href);
  await page.waitForFunction(() => /All tests passed|failure\(s\)/.test(document.querySelector('#results').textContent), null, {timeout: 20000});
  const report = await page.locator('#results').innerText();
  console.log(report);
  assert.match(report, /All tests passed/);
  assert.deepEqual(errors, []);
}

(async () => {
  const context = await chromium.launchPersistentContext('', {
    executablePath: chromium.executablePath(),
    headless: true,
    args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
    viewport: {width: 1280, height: 900},
  });
  try {
    console.log('Chrome for Testing', context.browser().version());
    await run(context);
  } finally {
    await context.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
