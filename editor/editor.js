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
  const { MathfieldElement } = await import('../vendor/mathlive/mathlive.min.mjs');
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
  port.onmessage = ({ data }) => {
    if (data.type !== 'set') return;
    revision = data.revision;
    try {
      field.setValue(data.latex, { silenceNotifications: true });
      refresh();
      port.postMessage({ type: 'loaded', revision });
    } catch {
      port.postMessage({ type: 'error' });
    }
  };
  field.addEventListener('input', changed);
  field.addEventListener('undo-state-change', refresh);
  byId('workspace').addEventListener('click', () => field.focus());

  // Preserve the math selection when clicking a template. MathLive replaces
  // #0 with the selection and #? with an editable placeholder.
  function bind(id, action) {
    const button = byId(id);
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => {
      field.focus();
      action();
      refresh();
    });
  }
  const slot = () => field.selectionIsCollapsed ? '#?' : '#0';
  const insert = template => field.executeCommand(['insert', template]);
  bind('fraction', () => insert('\\frac{' + slot() + '}{#?}'));
  bind('root', () => insert('\\sqrt{' + slot() + '}'));
  bind('power', () => insert('#@^{#?}'));
  bind('geq-visual-undo', () => field.executeCommand('undo'));
  bind('geq-visual-clear', () => field.executeCommand('deleteAll'));
  document.querySelector('main').inert = false;
  port.postMessage({ type: 'ready' });
}
