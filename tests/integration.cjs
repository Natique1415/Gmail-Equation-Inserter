// Continue the offline compose fixture after inserting a fraction and a root.
const assert = require('node:assert/strict');

module.exports = async function testIntegration(page) {
  const tab = name => page.locator('[data-tab="' + name + '"]').click();
  const open = () => page.locator('.geq-toolbar-btn').click();
  const input = page.locator('#geq-latex-input');
  const field = page.frameLocator('#geq-panel-visual iframe').locator('math-field');
  const items = page.locator('.geq-recent-item');
  const ready = () => page.locator('#geq-insert:enabled').waitFor();
  const preview = page.locator('#geq-preview-img');
  await page.reload();
  await open();
  await tab('latex');
  const invalid = '\\notARealCommand{x}';
  await input.fill(invalid);
  await tab('visual');
  await page.locator('#geq-insert-error').waitFor();
  assert(await input.isVisible());
  assert.equal(await input.inputValue(), invalid);
  assert(await page.locator('#geq-copy').isDisabled());
  await tab('recent');
  await items.first().waitFor();
  assert.equal(await items.count(), 2);
  assert.equal(await items.first().locator('.geq-recent-target').textContent(), 'LaTeX');
  await items.first().click();
  assert(await input.isVisible());
  assert.equal(await input.inputValue(), '\\sqrt{z}');
  console.log('PASS Failed Visual import preserves source, Recent restores to LaTeX');

  // Hold one real frame notification until after the tab switch, without
  // relying on process scheduling or fixed sleeps to trigger the race.
  async function delayedEdit(text) {
    await field.evaluate((mf, value) => {
      const post = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function (msg, ...args) {
        if (msg.type !== 'change') return post.call(this, msg, ...args);
        MessagePort.prototype.postMessage = post;
        window.releaseEdit = () => post.call(this, msg);
      };
      mf.position = mf.lastOffset;
      mf.insert(value);
    }, text);
  }
  await tab('visual');
  await ready();
  await delayedEdit('+a');
  await tab('latex');
  await field.evaluate(() => window.releaseEdit());
  await page.waitForFunction(() => document.querySelector('#geq-latex-input').value.endsWith('+a'));
  assert.equal(await input.inputValue(), '\\sqrt{z}+a');
  await tab('visual');
  await ready();
  await delayedEdit('+b');
  await tab('latex');
  const raw = '  \\frac{x+7}{y-2}  ';
  await input.fill(raw);
  await field.evaluate(() => window.releaseEdit());
  await tab('visual');
  await ready();
  assert.equal(await field.evaluate(mf => mf.value), raw.trim());
  await tab('latex');
  assert.equal(await input.inputValue(), raw);
  console.log('PASS Last Visual edit survives a switch and cannot overwrite newer LaTeX');

  await page.locator('#geq-size').fill('34');
  await tab('recent');
  await preview.waitFor();
  assert.equal(await preview.evaluate(img => img.style.height), '34px');
  assert.equal(await items.count(), 2);
  await page.locator('#geq-copy').click();
  await page.getByText('PNG copied to clipboard.', { exact: true }).waitFor();
  assert.equal(await page.locator('#draft img').count(), 0);
  assert.equal(await items.count(), 2);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });
  // Compare decoded pixels because Chrome can re-encode clipboard PNGs.
  const pixels = async from => page.evaluate(async from => {
    let image;
    if (from === 'clipboard') {
      const [item] = await navigator.clipboard.read();
      image = await createImageBitmap(await item.getType('image/png'));
    } else if (from === 'preview') {
      image = await createImageBitmap(document.querySelector('#geq-preview-img'));
    } else {
      image = await createImageBitmap(window.pasted);
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    image.close();
    return canvas.toDataURL();
  }, from);
  const expected = await pixels('preview');
  assert(await pixels('clipboard') === expected, 'Clipboard differs from preview');
  await page.locator('#geq-insert').click();
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert(await pixels('paste') === expected, 'Inserted image differs from preview');
  assert.equal(await page.locator('#draft img').evaluate(img => img.style.height), '34px');
  console.log('PASS Recent preview, Copy and Insert have identical pixels and preserve insertion size');

  await open();
  await tab('recent');
  await items.first().waitFor();
  assert.equal(await items.count(), 3);
  assert.equal(await items.first().getAttribute('data-latex'), raw.trim());
  await items.first().click();
  await ready();
  assert.equal(await field.evaluate(mf => mf.value), raw.trim());
  await tab('recent');
  await page.locator('#geq-recent-clear').click();
  await page.getByText('Recent equations cleared.').waitFor();
  await tab('latex');
  assert.equal(await input.inputValue(), raw.trim());
  await ready();
  await page.keyboard.press('Escape');
  console.log('PASS Immediate history reload and clearing Recent preserve the current equation');

  // The compose editor may normalize an empty line and label a clipboard
  // upload "image.png" even though the original File is named equation.png.
  await page.reload();
  await page.evaluate(() => {
    const draft = document.querySelector('#draft');
    draft.innerHTML = '<div><br></div><div class="gmail_signature">Test signature</div>';
    draft.focus();
    getSelection().collapse(draft.firstChild, 0);
    window.pastes = 0;
    draft.onpaste = event => {
      event.preventDefault();
      window.pastes++;
      const img = new Image();
      img.alt = 'image.png';
      const url = URL.createObjectURL(event.clipboardData.files[0]);
      img.onload = () => URL.revokeObjectURL(url);
      draft.firstChild.replaceChildren('\u200b', img, document.createElement('br'));
      img.src = url;
    };
  });
  await open();
  await tab('latex');
  await input.fill('2%2');
  await ready();
  await page.locator('#geq-size').fill('40');
  await page.locator('#geq-insert').click();
  await page.locator('#draft img').waitFor();
  await page.locator('#geq-overlay').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.pastes), 1);
  assert.equal(await page.locator('#draft img').count(), 1);
  assert.equal(await page.locator('#draft img').evaluate(img => img.style.height), '40px');
  assert.equal(await page.locator('#draft .gmail_signature').textContent(), 'Test signature');
  await open();
  await tab('recent');
  await items.first().waitFor();
  assert.equal(await items.count(), 1);
  assert.equal(await items.first().getAttribute('data-latex'), '2%2');
  await page.keyboard.press('Escape');
  console.log('PASS Renamed clipboard PNG closes the editor once and preserves the signature and 40px height');
};
