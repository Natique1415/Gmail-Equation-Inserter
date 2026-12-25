// Exercise the production module in the packaged editor with real local fonts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function testRenderer(page, frame) {
  const samples = {
    fraction: '\\frac{\\sqrt{x^2+1}}{y-3}',
    quadratic: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
    integral: '\\int_0^1 x^2\\,dx',
    cases: 'f(x)=\\begin{cases}x&x\\ge0\\\\-x&x<0\\end{cases}',
    sum: '\\sum_{i=1}^{n} i=\\frac{n(n+1)}{2}',
    matrix: '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',
  };
  const network = [];
  const track = req => { if (/^https?:/.test(req.url())) network.push(req.url()); };
  page.on('request', track);
  const results = await frame.locator('#source').evaluate(async (_, samples) => {
    const { renderPng } = await import(new URL('../scripts/renderer.js', location.href).href);
    const { STRUCTURES, SYMBOL_GROUPS } = await import(new URL('../scripts/data.js', location.href).href);
    for (const { latex } of STRUCTURES) {
      const png = await renderPng(latex);
      if (!png?.size) throw new Error('Missing structure PNG for ' + latex);
    }
    for (const group of SYMBOL_GROUPS) {
      const png = await renderPng(group.symbols.map(s => s.l).join(' '));
      if (!png?.size) throw new Error('Missing symbol PNG for ' + group.label);
    }
    const results = [];
    for (const [name, latex] of Object.entries(samples)) {
      const blob = await renderPng(latex);
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let ink = 0;
      let margin = Infinity;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 180) continue;
        const x = i / 4 % canvas.width;
        const y = Math.floor(i / 4 / canvas.width);
        margin = Math.min(margin, x, y, canvas.width - x - 1, canvas.height - y - 1);
        ink++;
      }
      results.push({ name, ink, margin, width: canvas.width, height: canvas.height,
        bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) });
    }
    for (const invalid of ['\\notARealCommand{x}', '\\placeholder{}', 'x'.repeat(9000), 'w'.repeat(500), '\\quad']) {
      let rejected = false;
      try { await renderPng(invalid); } catch { rejected = true; }
      if (!rejected) throw new Error('Invalid or invisible equation was exported');
    }
    return results;
  }, samples);
  page.off('request', track);
  assert.deepEqual(network, []);
  console.log('PASS Offline rendering of all structures and symbol groups, invalid input rejected');
  for (const { name, width, height, bytes, ink, margin } of results) {
    const png = Buffer.from(bytes);
    if (process.env.GEQ_PREVIEW) fs.writeFileSync(path.join(process.env.GEQ_PREVIEW, name + '.png'), png);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
    assert(ink > 200 && margin > 0, name + ' blank or clipped');
    console.log('PASS Local PNG', name, width + 'x' + height, png.length, 'bytes');
  }
};
