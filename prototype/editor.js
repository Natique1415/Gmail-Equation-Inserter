// MathLive runs only in this extension-owned frame. No equation data is
// exchanged with Gmail, the other editor tabs, storage or a rendering API.
const byId = id => document.getElementById(id);

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    window.parent.postMessage('geq-escape', 'https://mail.google.com');
  }
}, true);

async function start() {
  const { MathfieldElement } = await import('../vendor/mathlive/mathlive.min.mjs');
  MathfieldElement.soundsDirectory = null;
  const field = new MathfieldElement();
  field.mathVirtualKeyboardPolicy = 'manual';
  field.setAttribute('aria-label', 'Edit equation');
  field.setAttribute('aria-describedby', 'help');
  byId('mount').append(field);

  function refresh() {
    const latex = field.getValue('latex');
    byId('source').textContent = latex;
    byId('hint').hidden = !!latex;
    byId('geq-visual-clear').disabled = !latex;
    byId('geq-visual-undo').disabled = !field.canUndo();
  }
  field.addEventListener('input', refresh);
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
  field.focus();
}

start().catch(error => {
  byId('error').hidden = false;
  console.error('MathLive failed to initialize', error);
});
