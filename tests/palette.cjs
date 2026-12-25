const assert = require('node:assert/strict');

module.exports = async function testPalette(page, frame) {
  const field = frame.locator('math-field');
  const results = await field.evaluate(mf => {
    const structures = {};
    const symbols = [];
    const clear = () => document.querySelector('#geq-visual-clear').click();
    for (const btn of document.querySelectorAll('.geq-struct-btn')) {
      clear();
      btn.click();
      structures[btn.id] = mf.value;
    }
    for (const tab of document.querySelectorAll('.geq-sym-tab')) {
      tab.click();
      for (const btn of document.querySelectorAll('.geq-sym')) {
        clear();
        btn.click();
        symbols.push([btn.title, mf.value, mf.errors.length, btn.getAttribute('aria-label')]);
      }
    }
    clear();
    return { structures, symbols };
  });
  const expected = {
    fraction: '\\frac{?}{?}', root: '\\sqrt{?}', 'nth-root': '\\sqrt[?]{?}',
    power: '?^{?}', subscript: '?_{?}', scripts: '?_{?}^{?}',
    sum: '\\sum_{?}^{?}?', product: '\\prod_{?}^{?}?', integral: '\\int_{?}^{?}?',
    'double-integral': '\\iint?', contour: '\\oint?', limit: '\\lim_{?}?',
    matrix: '\\begin{pmatrix}?&?\\\\?&?\\end{pmatrix}',
    absolute: '\\left|?\\right|', overline: '\\overline{?}', hat: '\\hat{?}', vector: '\\vec{?}',
    cases: '?=\\begin{cases}?&?\\\\?&?\\end{cases}',
  };
  const normalize = s => s.replace(/\s/g, '').replaceAll('\\placeholder{}', '?');
  for (const id in results.structures) results.structures[id] = normalize(results.structures[id]);
  assert.deepEqual(results.structures, expected);
  assert.equal(results.symbols.length, 97);
  assert.equal(new Set(results.symbols.map(([name]) => name)).size, 97);
  assert.equal(new Set(results.symbols.map(([, , , label]) => label)).size, 97);
  for (const [name, value, errors, label] of results.symbols) {
    assert.match(label, /^[a-z ]+$/i, name);
    assert.equal(value, name);
    assert.equal(errors, 0, name);
  }
  console.log('PASS 18 template definitions and 97 distinct symbol commands');

  const click = id => frame.locator('#' + id).click();
  const clear = () => click('geq-visual-clear');
  const type = text => page.keyboard.type(text);
  const key = k => page.keyboard.press(k);
  const read = async () => normalize(await field.evaluate(mf => mf.value));
  for (const [id, template] of Object.entries(expected)) {
    await click(id);
    await frame.locator('math-field:focus-within').waitFor();
    const count = template.split('?').length - 1;
    for (let i = 0; i < count; i++) {
      if (i) await key('Tab');
      await type('abcde'[i]);
    }
    let index = 0;
    assert.equal(await read(), template.replaceAll('?', () => 'abcde'[index++]), id);
    await clear();
  }
  console.log('PASS Typed into each box in order across all 18 structures');
  await click('fraction');
  await key('Tab');
  await key('Shift+Tab');
  await frame.locator('[data-group="greek"]').click();
  await frame.getByTitle('\\alpha', { exact: true }).click();
  await key('Tab');
  await frame.locator('[data-group="misc"]').click();
  await frame.locator('.geq-sym').first().click();
  assert.equal(await read(), '\\frac{\\alpha}{\\infty}');
  await clear();
  await type('x+y');
  await key('Control+a');
  await click('root');
  assert.equal(await read(), '\\sqrt{x+y}');
  await clear();
  await type('x+y');
  await key('Control+a');
  await click('power');
  await type('2');
  assert.match(await read(), /^(\\left)?\(x\+y(\\right)?\)\^(2|\{2\})$/);
  await clear();
  await type('ab');
  await key('ArrowLeft');
  await frame.locator('[data-group="ops"]').click();
  await frame.locator('.geq-sym').first().click();
  assert.equal(await read(), 'a\\timesb');
  await clear();
  await frame.locator('#fraction').focus();
  await key('ArrowRight');
  await key('Enter');
  await frame.locator('[data-group="greek"]').press('Space');
  await frame.locator('[data-group="misc"]').focus();
  await key('Tab');
  await key('End');
  assert.equal(await frame.locator('.geq-sym:focus').textContent(), 'Ω');
  await key('Enter');
  assert.equal(await read(), '\\sqrt{\\Omega}');
  console.log('PASS Backward navigation, wrapping a selection and inserting symbols at the caret');
};
