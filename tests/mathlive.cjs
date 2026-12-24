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
  for (const width of [1060, 420]) {
    await modal.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
    await page.mouse.move(0, 0);
    const undo = await frame.locator('#geq-visual-undo').boundingBox();
    const clear = await frame.locator('#geq-visual-clear').boundingBox();
    assert.equal(undo.y, clear.y, 'Undo and Clear must stay together');
    if (process.env.GEQ_PREVIEW) {
      await modal.screenshot({ path: process.env.GEQ_PREVIEW + '/mathlive-' + width + '.png' });
    }
    const overflow = await source.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 0, 'Horizontal overflow at ' + width);
  }
  await modal.evaluate(el => { el.style.width = ''; });
  console.log('PASS Wide and narrow MathLive layouts');
  assert(await insert.isEnabled() && await copy.isEnabled());
  assert.deepEqual(network, []);
  const latex = page.locator('[data-tab="latex"]');
  await latex.click();
  assert.equal((await input.inputValue()).replace(/\s/g, ''), nested);
  await visual.click();
  assert.equal(await value(), nested);
  await latex.click();
  const raw = '  \\frac{1}{2}  ';
  await input.fill(raw);
  await visual.click();
  await page.locator('#geq-insert:enabled').waitFor();
  assert.match(await value(), /^\\frac(\{1\}\{2\}|12)$/);
  await latex.click();
  assert.equal(await input.inputValue(), raw);
  await visual.click();
  await click('geq-visual-clear');
  await click('root');
  await type('x');
  await page.locator('#geq-copy:enabled').waitFor();
  assert.deepEqual(network, []);
  await latex.click();
  assert.equal(await input.inputValue(), '\\sqrt{x}');
  await visual.click();
  await click('fraction');
  await page.locator('#geq-insert:disabled').waitFor();
  await latex.click();
  assert.match(await page.locator('#geq-validation-msg').textContent(), /empty boxes/);
  assert(await copy.isDisabled() && await insert.isDisabled());
  await visual.click();
  assert.match(await value(), /placeholder/);
  await click('geq-visual-undo');
  await page.locator('#geq-insert:enabled').waitFor();
  assert.equal(await value(), '\\sqrt{x}');
  console.log('PASS Unfilled templates block export and survive tab changes');
  await require('./png-proof.cjs')(page, frame);
  await frame.locator('math-field').click();
  await key('Escape');
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert.equal(await draft.innerHTML(), original);
  console.log('PASS Local editing, source round trips, Escape and unchanged draft');
};
