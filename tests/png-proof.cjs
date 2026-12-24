// Test-only experiment. No clipboard, draft or production renderer changes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function provePng(page, frame) {
  const dir = path.join(__dirname, '../vendor/mathlive');
  // SVG images cannot load external fonts. Package the same local faces
  // used to measure the equation into the image itself.
  const css = fs.readFileSync(path.join(dir, 'mathlive-static.css'), 'utf8')
    .replace(/url\((fonts\/[\w-]+\.woff2)\)/g, (_, file) =>
      'url(data:font/woff2;base64,' + fs.readFileSync(path.join(dir, file)).toString('base64') + ')');
  const samples = {
    fraction: '\\frac{\\sqrt{x^2+1}}{y-3}',
    quadratic: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
    sum: '\\sum_{i=1}^{n} i=\\frac{n(n+1)}{2}',
    matrix: '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',
  };
  const network = [];
  const track = req => { if (/^https?:/.test(req.url())) network.push(req.url()); };
  page.on('request', track);
  const results = await frame.locator('#source').evaluate(async (_, { css, samples }) => {
    const vendor = new URL('../vendor/mathlive/', location.href);
    const { convertLatexToMarkup } = await import(new URL('mathlive.min.mjs', vendor).href);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('mathlive-static.css', vendor).href;
    await new Promise((resolve, reject) => {
      link.onload = resolve;
      link.onerror = () => reject(new Error('Missing local MathLive styles'));
      document.head.append(link);
    });
    const results = [];
    for (const [name, latex] of Object.entries(samples)) {
      const math = document.createElement('div');
      math.style.cssText = 'display:inline-block;white-space:nowrap;padding:8px;font:32px serif;color:black';
      // Only synthetic constants from this test are converted.
      math.innerHTML = convertLatexToMarkup(latex);
      document.body.append(math);
      math.getBoundingClientRect();
      await document.fonts.ready;
      const box = math.getBoundingClientRect();
      math.remove();
      const width = Math.ceil(box.width);
      const height = Math.ceil(box.height);
      const style = document.createElement('style');
      style.textContent = css;
      math.prepend(style);
      const markup = new XMLSerializer().serializeToString(math);
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width * 2 +
        '" height="' + height * 2 + '" viewBox="0 0 ' + width + ' ' + height + '">' +
        '<foreignObject width="100%" height="100%">' + markup + '</foreignObject></svg>';
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const bitmap = await createImageBitmap(blob);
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
    link.remove();
    return results;
  }, { css, samples });
  page.off('request', track);
  assert.deepEqual(network, []);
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
