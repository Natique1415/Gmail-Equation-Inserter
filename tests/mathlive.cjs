// Run through the unpacked extension fixture with node tests/phase4.cjs --mathlive.
const assert = require('node:assert/strict');

module.exports = async function testMathLive(page) {
  const prototype = page.locator('[data-tab="prototype"]');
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
  const frame = page.frameLocator('#geq-panel-prototype iframe');
  const source = frame.locator('#source');
  const click = id => frame.locator('#' + id).click();
  const type = text => page.keyboard.type(text);
  const key = k => page.keyboard.press(k);
  const value = async () => {
    await source.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())), null, { timeout: 3000 });
    return (await source.textContent()).replace(/\s/g, '');
  };
  const appearance = locator => locator.evaluate(element => {
    const style = getComputedStyle(element);
    return [style.backgroundColor, style.border, style.borderRadius, style.padding,
      style.fontSize, style.fontWeight, style.color];
  });
  const shared = ['.geq-struct-btn', '.geq-section-label', '#geq-visual-undo', '#geq-visual-clear'];
  const visual = await Promise.all(shared.map(selector => appearance(page.locator(selector).first())));
  await prototype.click();
  await frame.locator('math-field').waitFor();
  for (const [i, selector] of shared.entries()) {
    assert.deepEqual(await appearance(frame.locator(selector).first()), visual[i], selector);
  }
  assert(await frame.locator('#geq-visual-clear').isDisabled());
  console.log('PASS MathLive matches Visual tiles, labels and action styling');
  const network = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) network.push(request.url());
  });
  await click('fraction');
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
  await click('geq-visual-undo');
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
  assert.equal(await page.locator('#geq-insert').isVisible(), false);
  assert.equal(await page.locator('#geq-copy').isVisible(), false);
  assert.deepEqual(network, []);
  await page.locator('[data-tab="latex"]').click();
  assert.equal(await page.locator('#geq-latex-input').inputValue(), '');
  await prototype.click();
  await frame.locator('math-field').waitFor();
  assert.equal(await value(), nested);
  await frame.locator('math-field').click();
  await key('Escape');
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert.equal(await draft.innerHTML(), original);
  console.log('PASS Local editing, isolated tab state, Escape and unchanged draft');
};
