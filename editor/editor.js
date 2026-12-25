import { STRUCTURES, SYMBOL_GROUPS } from '../scripts/data.js';
import { MAX_INPUT_LENGTH, renderPng } from '../scripts/renderer.js';

const byId = id => document.getElementById(id);

// Transfer equation text only over the modal's dedicated port.
window.addEventListener('message', function connect(event) {
  if (event.source !== parent || event.origin !== 'https://mail.google.com' ||
      event.data !== 'geq-connect' || !event.ports[0]) return;
  window.removeEventListener('message', connect);
  const port = event.ports[0];
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      port.postMessage({ type: 'escape' });
    }
  }, true);
  start(port).catch(() => port.postMessage({ type: 'error' }));
});

async function start(port) {
  const { MathfieldElement, convertLatexToMarkup, validateLatex } = await import('../vendor/mathlive/mathlive.min.mjs');
  MathfieldElement.soundsDirectory = null;
  const field = new MathfieldElement();
  field.mathVirtualKeyboardPolicy = 'manual';
  field.setAttribute('aria-label', 'Edit equation');
  field.setAttribute('aria-describedby', 'help');
  byId('mount').append(field);

  let revision = 0;
  function refresh() {
    const latex = field.getValue('latex');
    byId('source').textContent = latex;
    byId('hint').hidden = !!latex;
    byId('geq-visual-clear').disabled = !latex;
    byId('geq-visual-undo').disabled = !field.canUndo();
    return latex;
  }
  function changed() {
    port.postMessage({ type: 'change', revision, latex: refresh() });
  }
  // Serialize rasterization so opening Recent cannot allocate ten large
  // canvases at once. Editing messages never wait behind a thumbnail.
  let renders = Promise.resolve();
  port.onmessage = ({ data }) => {
    if (data.type === 'sync') {
      port.postMessage({ type: 'synced', id: data.id, revision });
      return;
    }
    if (data.type === 'render') {
      const { id, latex } = data;
      renders = renders.then(async () => {
        try {
          port.postMessage({ type: 'png', id, blob: await renderPng(latex) });
        } catch (error) {
          port.postMessage({ type: 'png', id, error: error.message });
        }
      });
      return;
    }
    if (data.type !== 'set') return;
    try {
      const source = data.latex.trim();
      if (source.length > MAX_INPUT_LENGTH || (source && validateLatex(source).length)) {
        port.postMessage({ type: 'invalid', revision: data.revision });
        return;
      }
      field.setValue(source, { silenceNotifications: true });
      revision = data.revision;
      refresh();
      port.postMessage({ type: 'loaded', revision });
    } catch {
      // A bad import must not take down the renderer or erase the raw source.
      port.postMessage({ type: 'invalid', revision: data.revision });
    }
  };
  field.addEventListener('input', changed);
  field.addEventListener('undo-state-change', refresh);
  byId('workspace').addEventListener('click', () => field.focus());

  // Keep the current selection on mouse down. Keyboard activation also
  // returns focus to the math field before changing the expression.
  function bind(button, action) {
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => {
      field.focus();
      action();
      refresh();
    });
  }
  const insert = latex => field.executeCommand(['insert', latex, { format: 'latex', mode: 'math' }]);
  for (const { id, label, latex, template } of STRUCTURES) {
    const button = document.createElement('button');
    button.id = id;
    button.className = 'geq-struct-btn';
    const preview = document.createElement('span');
    preview.className = 'structure-preview';
    preview.setAttribute('aria-hidden', 'true');
    // Only the bundled examples are converted to markup here.
    preview.innerHTML = convertLatexToMarkup(latex);
    const caption = document.createElement('span');
    caption.className = 'geq-struct-label';
    caption.textContent = label;
    button.append(preview, caption);
    bind(button, () => {
      // MathLive expands #@ inline. Group a selected expression so that
      // applying a script to x+y produces (x+y)^2 instead of x+y^2.
      const [from, to] = field.selection.ranges[0];
      const groupBase = template.startsWith('#@') && Math.abs(to - from) > 1;
      insert(groupBase ? template.replace('#@', '\\left(#0\\right)') : template);
    });
    byId('geq-structures').append(button);
  }
  setupPalette(byId('geq-structures'), byId('structures'));
  setupSymbols((button, latex) => bind(button, () => insert(latex)));
  bind(byId('geq-visual-undo'), () => field.executeCommand('undo'));
  bind(byId('geq-visual-clear'), () => field.executeCommand('deleteAll'));
  document.querySelector('main').inert = false;
  port.postMessage({ type: 'ready' });
}

// Give each palette one Tab stop, even when all 33 Greek letters are visible.
function setupPalette(grid, heading) {
  const updateHint = () => {
    heading.classList.toggle('scrollable', grid.scrollHeight > grid.clientHeight);
  };
  new ResizeObserver(updateHint).observe(grid);
  grid.addEventListener('keydown', event => {
    const current = event.target;
    const next = {
      ArrowRight: current.nextElementSibling,
      ArrowLeft: current.previousElementSibling,
      Home: grid.firstElementChild,
      End: grid.lastElementChild,
    }[event.key];
    if (!next) return;
    event.preventDefault();
    current.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
  function reset() {
    for (const button of grid.children) button.tabIndex = button === grid.firstElementChild ? 0 : -1;
    grid.scrollTop = 0;
    updateHint();
  }
  reset();
  return reset;
}

function setupSymbols(bindSymbol) {
  const tabs = byId('geq-sym-tabs');
  const grid = byId('geq-sym-grid');
  const reset = setupPalette(grid, byId('symbols'));
  function select(group) {
    for (const tab of tabs.children) {
      tab.setAttribute('aria-pressed', String(tab.dataset.group === group.id));
    }
    grid.replaceChildren();
    grid.setAttribute('aria-label', group.label + ' symbols');
    for (const { d, l } of group.symbols) {
      const button = document.createElement('button');
      button.className = 'geq-sym';
      button.title = l;
      button.textContent = d;
      button.setAttribute('aria-label', d + ' ' + l);
      bindSymbol(button, l);
      grid.append(button);
    }
    reset();
  }
  for (const group of SYMBOL_GROUPS) {
    const tab = document.createElement('button');
    tab.className = 'geq-sym-tab';
    tab.dataset.group = group.id;
    tab.setAttribute('aria-controls', grid.id);
    const icon = document.createElement('span');
    icon.className = 'geq-sym-tab-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = group.icon;
    tab.append(icon, group.label);
    tab.addEventListener('mousedown', event => event.preventDefault());
    tab.addEventListener('click', () => select(group));
    tabs.append(tab);
  }
  select(SYMBOL_GROUPS[0]);
}
