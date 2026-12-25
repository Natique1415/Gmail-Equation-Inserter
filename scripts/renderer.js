// Runs in the extension frame, where MathLive and its fonts are available.
import { convertLatexToMarkup, validateLatex } from '../vendor/mathlive/mathlive.min.mjs';

const stylesheet = new URL('../vendor/mathlive/mathlive-static.css', import.meta.url);
const SCALE = 2;
export const MAX_INPUT_LENGTH = 8192;
const MAX_SIDE = 8192;
const MAX_PIXELS = 8_000_000;
let styles;

// Field errors need an edit. Other rendering failures can be retried.
export class InvalidEquation extends Error {}

async function readAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Missing bundled rendering asset.');
  return response;
}

// An SVG loaded as an image cannot fetch fonts. Embed the packaged faces
// once per editor session so measurement and rasterization use the same glyphs.
async function embeddedStyles() {
  const css = await (await readAsset(stylesheet)).text();
  const fontUrl = /url\((fonts\/[\w-]+\.woff2)\)/g;
  const fonts = [...css.matchAll(fontUrl)];
  if (!fonts.length) throw new Error('Missing MathLive font declarations.');
  const urls = await Promise.all(fonts.map(async ([, path]) => {
    const bytes = await (await readAsset(new URL(path, stylesheet))).arrayBuffer();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([bytes], { type: 'font/woff2' }));
    });
  }));
  let index = 0;
  return css.replace(fontUrl, () => 'url(' + urls[index++] + ')');
}

function typeset(latex) {
  if (typeof latex !== 'string' || !latex.trim() || latex.length > MAX_INPUT_LENGTH) {
    throw new InvalidEquation('Enter an equation of up to 8,192 characters.');
  }
  if (/\\placeholder\b/.test(latex) || validateLatex(latex).length) {
    throw new InvalidEquation('Incomplete or unsupported LaTeX. Check the commands and arguments.');
  }
  // Inspect generated markup in an inert template before attaching it.
  const template = document.createElement('template');
  template.innerHTML = convertLatexToMarkup(latex);
  for (const node of template.content.querySelectorAll('*')) {
    if (!['span', 'svg', 'path', 'line', 'rect'].includes(node.localName) ||
        [...node.attributes].some(a => /^(on|href|src|xlink:)/i.test(a.name) || /url\s*\(/i.test(a.value))) {
      throw new InvalidEquation('Unsupported markup in this equation.');
    }
  }
  const math = document.createElement('div');
  math.style.cssText = 'display:inline-block;white-space:nowrap;padding:5px;font:32px serif;color:black';
  math.append(template.content);
  return math;
}

async function measure(math) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;width:max-content';
  host.append(math);
  document.body.append(host);
  try {
    math.getBoundingClientRect(); // Trigger font loading before waiting.
    await document.fonts.ready;
    const box = math.getBoundingClientRect();
    return [Math.ceil(box.width), Math.ceil(box.height)];
  } finally {
    host.remove();
  }
}

export async function renderPng(latex) {
  const math = typeset(latex);
  const [width, height] = await measure(math);
  // Bound the output before allocating the canvas or decoding the SVG.
  if (!width || !height || Math.max(width, height) * SCALE > MAX_SIDE ||
      width * height * SCALE ** 2 > MAX_PIXELS) {
    throw new InvalidEquation('Equation does not fit the image. Try a shorter expression.');
  }
  const style = document.createElement('style');
  styles ??= embeddedStyles().catch(() => {
    styles = null;
    throw new Error('Could not load bundled math fonts. Reload Gmail and retry.');
  });
  style.textContent = await styles;
  math.prepend(style);
  const markup = new XMLSerializer().serializeToString(math);
  const canvas = document.createElement('canvas');
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + canvas.width +
    '" height="' + canvas.height + '" viewBox="0 0 ' + width + ' ' + height + '">' +
    '<foreignObject width="100%" height="100%">' + markup + '</foreignObject></svg>';
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  try {
    await image.decode();
  } catch {
    throw new Error('Could not draw this equation. Check the LaTeX and try again.');
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image rendering is unavailable. Reload Gmail to retry.');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  if (!pixels.some(channel => channel < 250)) throw new InvalidEquation('The equation has no visible content.');
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
