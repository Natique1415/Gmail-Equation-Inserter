const assert = require('node:assert/strict');

module.exports = async function testAccessibility(page) {
  const key = value => page.keyboard.press(value);
  const trigger = page.locator('.geq-toolbar-btn');
  const modal = page.locator('#geq-modal');
  const tab = name => page.getByRole('tab', { name });
  const input = page.locator('#geq-latex-input');
  const frame = page.frameLocator('#geq-panel-visual iframe');
  const field = frame.locator('math-field');
  const height = page.getByRole('slider', { name: 'Insert height' });
  const focused = locator => locator.evaluate(el => el.matches(':focus'));
  const capture = async name => {
    if (process.env.GEQ_PREVIEW) {
      await modal.screenshot({ path: process.env.GEQ_PREVIEW + '/' + name + '.png' });
    }
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await trigger.press('Enter');
  await field.waitFor();
  assert(await page.getByRole('dialog', { name: 'Equation Editor' }).isVisible());
  assert.equal(await page.getByRole('tabpanel').count(), 1);
  assert.equal(await page.locator('#geq-overlay').evaluate(el => getComputedStyle(el).animationName), 'none');
  await key('Shift+Tab');
  assert(await focused(page.locator('#geq-close')));
  await key('Shift+Tab');
  assert(await focused(page.locator('#geq-cancel')));
  await key('Tab');
  assert(await focused(page.locator('#geq-close')));
  await key('Tab');
  await key('ArrowLeft');
  assert(await focused(tab('Recent')));
  assert.equal(await tab('Visual').getAttribute('aria-selected'), 'true');
  await key('Home');
  await key('Tab');
  assert(await focused(frame.locator('#fraction')));
  await key('ArrowDown');
  assert(await focused(frame.locator('#double-integral')));
  await key('ArrowUp');
  await key('Enter');
  await frame.locator('math-field:focus-within').waitFor();
  assert.match(await frame.locator('#field-status').textContent(), /2 empty boxes/);
  await page.keyboard.type('a+b');
  await key('Tab');
  assert.match(await frame.locator('#field-status').textContent(), /1 empty box/);
  await capture('placeholder');
  await page.keyboard.type('c');
  await key('Tab');
  assert(await focused(frame.locator('#geq-visual-undo')));
  await key('Tab');
  await key('Tab');
  assert(await focused(frame.locator('summary')));
  await key('Space');
  assert(await frame.locator('#source').isVisible());
  await key('Space');
  await key('Tab');
  assert(await focused(height));
  await key('ArrowRight');
  assert.equal(await height.getAttribute('aria-valuetext'), '23 pixels');
  console.log('PASS Dialog focus loop, tablist, two-dimensional palette navigation and keyboard exit from MathLive');

  await tab('Visual').focus();
  await key('ArrowRight');
  await key('Space');
  assert(await focused(input));
  await key('Shift+Tab');
  await key('ArrowLeft');
  assert(await focused(tab('Visual')));
  await key('Tab');
  assert(await focused(input));
  await key('Shift+Tab');
  assert(await focused(tab('LaTeX')));
  await key('Tab');
  await input.fill('\\frac{x}{');
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert.match(await page.locator('#geq-validation-msg').textContent(), /brace/);
  await input.fill('\\unsupportedCommand{a}');
  await page.locator('#geq-preview-error').waitFor();
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert(await page.locator('#geq-retry').isHidden());
  await capture('source-error');
  await field.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      HTMLCanvasElement.prototype.toBlob = original;
      callback(null);
    };
  });
  const latex = 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}';
  await input.fill(latex);
  const retry = page.getByRole('button', { name: 'Retry preview' });
  await retry.waitFor();
  assert.equal(await input.getAttribute('aria-invalid'), 'false');
  assert(await page.locator('#geq-copy').isDisabled());
  await retry.press('Enter');
  await page.locator('#geq-copy:enabled').waitFor();
  assert(await focused(input));
  assert.equal(await input.inputValue(), latex);
  assert.equal(await page.locator('#geq-preview').getAttribute('aria-busy'), 'false');
  await capture('source');
  console.log('PASS Source validation, preview error recovery, focus and input preservation');

  await tab('Visual').click();
  await frame.locator('math-field:focus-within').waitFor();
  const categories = frame.locator('#geq-sym-tabs');
  await categories.locator('[aria-pressed="true"]').focus();
  await key('ArrowRight');
  assert.equal(await categories.locator('[aria-pressed="true"]').getAttribute('data-group'), 'ops');
  await key('ArrowRight');
  assert(await frame.getByRole('button', { name: 'Less than or equal to', exact: true }).isVisible());
  await key('Home');
  await page.setViewportSize({ width: 390, height: 680 });
  await frame.getByRole('button', { name: 'More structures' }).click();
  await frame.getByRole('button', { name: 'Previous structures', disabled: false }).waitFor();
  assert(await frame.locator('#geq-structures').evaluate(el => el.scrollTop > 0));
  await capture('compact');
  await frame.getByRole('button', { name: 'Previous structures' }).press('Enter');
  assert(await focused(frame.locator('#fraction')));
  for (const [width, height] of [[390, 680], [320, 568]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['Recent', 'LaTeX', 'Visual']) {
      await tab(name).click();
      assert(await modal.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
        name + ' dialog overflows at ' + width);
      assert.equal(await page.getByRole('tabpanel').count(), 1);
      assert.equal(await tab(name).getAttribute('aria-selected'), 'true');
    }
  }
  await capture('narrow');
  await frame.locator('math-field:focus-within').waitFor();
  const popupUrl = await field.evaluate(() => new URL('../popup/popup.html', location.href).href);
  await key('Escape');
  await modal.waitFor({ state: 'detached' });
  assert(await focused(trigger));
  console.log('PASS Compact palettes, category keys, stable dialog dimensions and Escape focus restoration');

  await page.goto(popupUrl);
  assert.equal(await page.getByRole('listitem').count(), 5);
  const guide = page.getByRole('link', { name: /LaTeX Guide/ });
  await key('Tab');
  assert(await focused(guide));
  assert(await guide.evaluate(el => el.matches(':focus-visible')));
  console.log('PASS Popup instructions and keyboard access to the guide');
};
