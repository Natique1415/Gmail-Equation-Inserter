import { STRUCTURES, SYMBOL_GROUPS } from '../scripts/data.js';
import { MAX_INPUT_LENGTH, InvalidEquation, renderPng } from '../scripts/renderer.js';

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
  field.setAttribute('aria-describedby', 'help field-status');
  byId('mount').append(field);

  let revision = 0;
  function refresh() {
    const latex = field.getValue('latex');
    byId('source').textContent = latex;
    byId('hint').hidden = !!latex;
    const boxes = latex.match(/\\placeholder\b/g)?.length || 0;
    const status = boxes ? (boxes === 1 ? '1 empty box' : boxes + ' empty boxes') : '';
    if (byId('field-status').textContent !== status) byId('field-status').textContent = status;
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
    if (data.type === 'focus') {
      field.focus();
      return;
    }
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
          port.postMessage({ type: 'png', id, error: error.message, invalid: error instanceof InvalidEquation });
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
  // MathLive's default Tab selects a completed fraction again. Let the
  // browser advance to the next control once all the boxes are filled.
  field.addEventListener('keydown', event => {
    if (event.key === 'Tab' && !event.isComposing && !/\\placeholder\b/.test(field.value)) {
      event.stopPropagation();
    }
  }, true);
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
    const fullName = {
      scripts: 'Subscript and superscript', absolute: 'Absolute value',
      'double-integral': 'Double integral', contour: 'Contour integral',
    }[id] || label;
    button.title = fullName;
    button.setAttribute('aria-label', fullName);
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
  byId('generated').addEventListener('toggle', event => {
    if (event.target.open) byId('source').scrollIntoView({ block: 'nearest' });
  });
  bind(byId('geq-visual-undo'), () => field.executeCommand('undo'));
  bind(byId('geq-visual-clear'), () => field.executeCommand('deleteAll'));
  document.querySelector('main').inert = false;
  port.postMessage({ type: 'ready' });
}

// Give each palette one Tab stop, even when all 33 Greek letters are visible.
function setupPalette(grid, heading) {
  const pager = document.createElement('div');
  pager.className = 'pager';
  const label = heading.textContent.toLowerCase();
  function focusChoice(button) {
    grid.querySelector('[tabindex="0"]').tabIndex = -1;
    button.tabIndex = 0;
    button.focus();
  }
  const rowButton = (direction, text) => {
    const button = document.createElement('button');
    button.textContent = direction < 0 ? '↑' : '↓';
    button.title = text + ' ' + label;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-controls', grid.id);
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', event => {
      grid.scrollBy({ top: direction * (grid.clientHeight - 8) });
      // Keyboard activation should land in the new row, even if the
      // paging button becomes disabled at the end of the grid.
      if (event.detail === 0) {
        const top = grid.getBoundingClientRect().top;
        const first = Array.from(grid.children).find(el => el.getBoundingClientRect().top >= top);
        if (first) focusChoice(first);
      }
    });
    return button;
  };
  const previous = rowButton(-1, 'Previous');
  const next = rowButton(1, 'More');
  pager.append(previous, next);
  heading.parentElement.append(pager);
  function updatePager() {
    const end = grid.scrollHeight - grid.clientHeight;
    pager.hidden = end <= 1;
    previous.disabled = grid.scrollTop <= 1;
    next.disabled = grid.scrollTop >= end - 1;
  }
  new ResizeObserver(updatePager).observe(grid);
  grid.addEventListener('scroll', updatePager);

  grid.addEventListener('keydown', event => {
    const buttons = Array.from(grid.children);
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    // Derive the column count from actual layout, including after resize.
    const columns = buttons.findIndex(btn => btn.offsetTop !== buttons[0].offsetTop);
    const target = {
      ArrowRight: index + 1, ArrowLeft: index - 1,
      ArrowDown: columns > 0 ? index + columns : index,
      ArrowUp: columns > 0 ? index - columns : index,
      Home: 0, End: buttons.length - 1,
    }[event.key];
    if (typeof target !== 'number') return;
    event.preventDefault();
    focusChoice(buttons[Math.max(0, Math.min(target, buttons.length - 1))]);
  });
  function reset() {
    for (const button of grid.children) button.tabIndex = button === grid.firstElementChild ? 0 : -1;
    grid.scrollTop = 0;
    updatePager();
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
      const active = tab.dataset.group === group.id;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-pressed', String(active));
    }
    grid.replaceChildren();
    grid.setAttribute('aria-label', group.label + ' symbols');
    for (const { d, l, label } of group.symbols) {
      const button = document.createElement('button');
      button.className = 'geq-sym';
      button.title = l;
      button.textContent = d;
      button.setAttribute('aria-label', label);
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
  tabs.addEventListener('keydown', event => {
    const index = Array.from(tabs.children).indexOf(event.target);
    const count = SYMBOL_GROUPS.length;
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: count - 1 }[event.key];
    if (typeof target !== 'number' || index < 0) return;
    event.preventDefault();
    const next = (target + count) % count;
    select(SYMBOL_GROUPS[next]);
    tabs.children[next].focus();
  });
  select(SYMBOL_GROUPS[0]);
}
