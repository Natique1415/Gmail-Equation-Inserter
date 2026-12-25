// Run through the unpacked extension fixture with node tests/phase4.cjs --mathlive.
const assert = require('node:assert/strict');

module.exports = async function testMathLive(page) {
  const visual = page.locator('[data-tab="visual"]');
  const insert = page.locator('#geq-insert');
  const copy = page.locator('#geq-copy');
  const input = page.locator('#geq-latex-input');
  const draft = page.locator('#draft');
  const original = await draft.innerHTML();
  // Reproduce the empty srcdoc found on the iframe in live Gmail.
  await page.evaluate(() => {
    new MutationObserver(() => {
      for (const iframe of document.querySelectorAll('iframe:not([srcdoc])')) {
        iframe.srcdoc = '';
      }
    }).observe(document.body, { subtree: true, childList: true });
  });
  const network = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) network.push(request.url());
  });
  await page.locator('.geq-toolbar-btn').click();
  const frame = page.frameLocator('#geq-panel-visual iframe');
  const source = frame.locator('#source');
  const click = id => frame.locator('#' + id).click();
  const type = text => page.keyboard.type(text);
  const key = k => page.keyboard.press(k);
  const value = async () => {
    await source.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())), null, { timeout: 3000 });
    return (await source.textContent()).replace(/\s/g, '');
  };
  await frame.locator('math-field').waitFor();
  assert(await visual.evaluate(el => el.classList.contains('geq-tab-active')));
  assert.equal(await page.locator('.geq-tab').count(), 3);
  assert(await frame.locator('#geq-visual-clear').isDisabled());
  assert(await insert.isDisabled() && await copy.isDisabled());
  await page.emulateMedia({ colorScheme: 'dark' });
  await click('root');
  await frame.locator('math-field:focus-within').waitFor();
  await type('1');
  assert.match(await value(), /^\\sqrt(1|\{1\})$/);
  const highlight = frame.locator('math-field .ML__contains-highlight').first();
  await highlight.waitFor();
  if (process.env.GEQ_PREVIEW) {
    await frame.locator('#workspace').screenshot({ path: process.env.GEQ_PREVIEW + '/root-dark.png' });
  }
  assert.equal(await highlight.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  console.log('PASS Active root remains transparent with a dark OS preference');
  await page.emulateMedia({ colorScheme: 'light' });
  await click('geq-visual-clear');
  await click('fraction');
  assert.match(await value(), /placeholder/);
  assert(await insert.isDisabled() && await copy.isDisabled());
  await frame.locator('math-field:focus-within').waitFor();
  await type('x+2');
  await key('Tab');
  await type('y-3');
  assert.equal(await value(), '\\frac{x+2}{y-3}');
  await key('ArrowRight');
  await type('+5');
  assert.equal(await value(), '\\frac{x+2}{y-3}+5');
  await key('Backspace');
  await type('7');
  assert.equal(await value(), '\\frac{x+2}{y-3}+7');
  console.log('PASS Editable fraction, Tab navigation and cursor edits');

  await click('geq-visual-clear');
  assert.equal(await value(), '');
  await page.locator('#geq-insert:disabled').waitFor();
  await click('geq-visual-undo');
  await page.locator('#geq-insert:enabled').waitFor();
  assert.equal(await value(), '\\frac{x+2}{y-3}+7');
  await click('geq-visual-clear');
  await click('fraction');
  await click('root');
  await type('x');
  await click('power');
  await type('2');
  await key('Tab');
  await type('y');
  const nested = await value();
  assert.match(nested, /^\\frac\{\\sqrt\{x\^(2|\{2\})\}\}\{y\}$/);
  console.log('PASS Nested root and power:', nested);
  const fonts = await source.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts).filter(f => f.status === 'loaded').length;
  });
  assert(fonts > 0, 'Bundled fonts failed to load');
  const modal = page.locator('#geq-modal');
  for (const [width, height] of [[1060, 730], [420, 730], [420, 600]]) {
    await modal.evaluate((el, size) => {
      el.style.width = size.width + 'px';
      el.style.height = size.height + 'px';
    }, { width, height });
    await page.mouse.move(0, 0);
    const undo = await frame.locator('#geq-visual-undo').boundingBox();
    const clear = await frame.locator('#geq-visual-clear').boundingBox();
    assert.equal(undo.y, clear.y, 'Undo and Clear must stay together');
    if (process.env.GEQ_PREVIEW) {
      await modal.screenshot({ path: process.env.GEQ_PREVIEW + '/mathlive-' + width + 'x' + height + '.png' });
    }
    const overflow = await source.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 0, 'Horizontal overflow at ' + width);
    assert(await frame.locator('summary').evaluate(el => el.getBoundingClientRect().bottom <= window.innerHeight),
      'Source toggle cut off at ' + width + 'x' + height);
  }
  await modal.evaluate(el => { el.style.width = ''; el.style.height = ''; });
  console.log('PASS Wide and narrow MathLive layouts');
  assert(await insert.isEnabled() && await copy.isEnabled());
  assert.deepEqual(network, []);
  // Let Chrome composite the extension frame again before sending mouse
  // input across origins. Hidden frames resume animation on the next paint.
  async function openVisual() {
    await visual.click();
    await source.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  const latex = page.locator('[data-tab="latex"]');
  await latex.click();
  assert.equal((await input.inputValue()).replace(/\s/g, ''), nested);
  await openVisual();
  assert.equal(await value(), nested);
  await latex.click();
  const raw = '  \\frac{1}{2}  ';
  await input.fill(raw);
  await openVisual();
  await page.locator('#geq-insert:enabled').waitFor();
  assert.match(await value(), /^\\frac(\{1\}\{2\}|12)$/);
  await latex.click();
  assert.equal(await input.inputValue(), raw);
  await openVisual();
  await click('geq-visual-clear');
  assert.equal(await value(), '');
  await click('root');
  await frame.locator('math-field:focus-within').waitFor();
  await type('x');
  assert.equal(await value(), '\\sqrt{x}');
  await page.locator('#geq-copy:enabled').waitFor();
  assert.deepEqual(network, []);
  await latex.click();
  assert.equal(await input.inputValue(), '\\sqrt{x}');
  await openVisual();
  await click('fraction');
  assert.match(await value(), /placeholder/);
  await page.locator('#geq-insert:disabled').waitFor();
  await latex.click();
  assert.match(await page.locator('#geq-validation-msg').textContent(), /empty boxes/);
  assert(await copy.isDisabled() && await insert.isDisabled());
  await openVisual();
  assert.match(await value(), /placeholder/);
  await click('geq-visual-undo');
  await page.locator('#geq-insert:enabled').waitFor();
  assert.equal(await value(), '\\sqrt{x}');
  console.log('PASS Unfilled templates block export and survive tab changes');
  await require('./palette.cjs')(page, frame);
  assert.deepEqual(network, []);
  await require('./renderer.cjs')(page, frame);
  await frame.locator('math-field').click();
  await key('Escape');
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert.equal(await draft.innerHTML(), original);
  console.log('PASS Local editing, source round trips, Escape and unchanged draft');
};
