/* content.js — Keep one equation button in each Gmail compose action row. */
(function () {
  'use strict';

  window.GEQ = window.GEQ || {};

  // ── Shared string utilities (used by modal.js) ───────────
  GEQ.escapeAttr = (s) => s.replace(/"/g, '&quot;');
  GEQ.escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const COMPOSE_ROOT = '[role="dialog"], .T-I-KE, .AD';
  const ACTIONS = [
    '[aria-label^="Attach files" i], [data-tooltip^="Attach files" i]',
    '[aria-label^="Insert link" i], [data-tooltip^="Insert link" i]',
    '[aria-label^="Formatting options" i], [data-tooltip^="Formatting options" i]',
  ];
  const buttons = new WeakMap();

  function findAction(root) {
    // .aDh can wrap the entire footer table. Place the button next to a
    // control inside its action row, never after the table or inside a button.
    const local = selector => Array.from(root.querySelectorAll(selector)).find(el =>
      el.closest(COMPOSE_ROOT) === root &&
      el.getClientRects().length && getComputedStyle(el).visibility === 'visible' &&
      !el.closest('[contenteditable="true"], [hidden], [aria-hidden="true"], .geq-toolbar-btn')
    );
    // Gmail also labels its collapsible toolbar "Formatting options".
    // Only anchor to a control, even while that panel is expanded.
    for (const selector of ACTIONS) {
      const control = local(`:is(${selector}):is(button, [role="button"])`);
      if (control) return control;
    }
    // Non-English Gmail: use the action group rather than tooltip text.
    if (!local('.aDh, .btC') && !root.querySelector('[contenteditable="true"]')) return null;
    return local('.aDh .aA[role="button"], .aDh .aX2 [role="button"]') ||
      local('.btC [role="button"], [role="toolbar"] [role="button"], [role="toolbar"] button');
  }

  function placeButton(anchor, btn) {
    // When each native control has a table cell, adding a sibling inside
    // a narrow cell would stack the two controls vertically.
    const cell = anchor.closest('td, th');
    const oldCell = btn.closest('.geq-toolbar-cell');
    if (cell && cell.parentElement.cells?.length > 1 &&
        cell.querySelectorAll('button:not(.geq-toolbar-btn), [role="button"]').length <= 1) {
      if (oldCell && cell.nextElementSibling === oldCell) return;
      const slot = oldCell || document.createElement('td');
      slot.className = 'geq-toolbar-cell';
      slot.append(btn);
      cell.after(slot);
      return;
    }
    if (cell === anchor) {
      if (btn.parentElement !== cell) cell.append(btn);
    } else if (anchor.nextElementSibling !== btn) {
      anchor.after(btn);
    }
    oldCell?.remove();
  }

  // Gmail sometimes puts extra space after Attach. Keep our hit area and
  // icon together without changing the layout of Gmail's own controls.
  function alignButton(anchor, btn) {
    const slot = btn.closest('.geq-toolbar-cell') || btn;
    const next = slot.nextElementSibling;
    const control = 'button, [role="button"]';
    const neighbor = next?.matches(control) ? next : next?.querySelector(control);
    let shift = '';
    if (neighbor) {
      const a = anchor.getBoundingClientRect();
      const b = neighbor.getBoundingClientRect();
      const box = btn.getBoundingClientRect();
      const centerX = rect => rect.left + rect.width / 2;
      const centerY = rect => rect.top + rect.height / 2;
      const span = Math.abs(centerX(a) - centerX(b));
      // The measured rectangle already includes the previous adjustment.
      const [oldX, oldY] = btn.style.translate.split(' ').map(parseFloat);
      const dx = (centerX(a) + centerX(b)) / 2 - centerX(box) + (oldX || 0);
      const dy = (centerY(a) + centerY(b)) / 2 - centerY(box) + (oldY || 0);
      // Only adjust between nearby icons on the same row, never across
      // a wrap, hidden control or a large gap before the trash button.
      if (a.width && b.width && span >= 60 && span <= 100 &&
          Math.abs(centerY(a) - centerY(b)) <= 3 &&
          Math.abs(dx) <= 6 && Math.abs(dy) <= 4) {
        shift = Math.round(dx) + 'px ' + Math.round(dy) + 'px';
      }
    }
    if (btn.style.translate !== shift) btn.style.translate = shift;
  }

  function injectButtons() {
    document.querySelectorAll(COMPOSE_ROOT).forEach(root => {
      if (root.id === 'geq-overlay') return;
      const anchor = findAction(root);
      if (!anchor) return;
      let btn = buttons.get(root);
      if (!btn) {
        btn = createEquationButton();
        buttons.set(root, btn);
      }
      // Gmail may clone the row on maximize. Clones lose event listeners.
      for (const other of root.querySelectorAll('.geq-toolbar-btn')) {
        if (other !== btn && other.closest(COMPOSE_ROOT) === root) {
          (other.closest('.geq-toolbar-cell') || other).remove();
        }
      }
      placeButton(anchor, btn);
      alignButton(anchor, btn);
    });
  }

  function resolveDraft(toolbar) {
    const root = toolbar.closest(COMPOSE_ROOT);
    if (!root?.isConnected) return null;

    // Ignore nested dialogs and editable descendants such as signature fields.
    const editors = Array.from(root.querySelectorAll('[contenteditable="true"]')).filter(
      el => el.closest(COMPOSE_ROOT) === root &&
        !el.parentElement.closest('[contenteditable="true"]') &&
        !el.closest('[hidden], [aria-hidden="true"], [role="combobox"], .gmail_signature, .gmail_quote')
    );
    const bodies = editors.filter(el => el.matches('.Am.Al.editable, [g_editable="true"]'));
    const candidates = bodies.length ? bodies : editors;
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const selected = range && candidates.find(el => el.contains(range.commonAncestorContainer));
    const body = selected || (candidates.length === 1 && candidates[0]);
    if (!body) return null;
    return { body, range: selected ? range.cloneRange() : null };
  }

  function createEquationButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'geq-toolbar-btn';
    btn.title = 'Insert equation';
    btn.setAttribute('aria-label', 'Insert equation');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = `
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20"
           fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
        <path d="M16 5V3H4l6.5 7L4 17h12v-2"/>
      </svg>`;

    // Keep the editor's selection intact when the mouse presses the button.
    btn.addEventListener('mousedown', e => e.preventDefault());
    const warning = document.createElement('span');
    warning.className = 'geq-toolbar-warning';
    warning.setAttribute('role', 'alert');
    warning.textContent = 'Click inside the message body, then try Insert Equation again.';
    let warningTimer;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();

      clearTimeout(warningTimer);
      warning.remove();
      const draft = resolveDraft(btn);
      if (!draft) {
        btn.after(warning);
        warningTimer = setTimeout(() => warning.remove(), 6000);
        return;
      }
      GEQ.openModal(draft.body, draft.range, btn);
    });

    return btn;
  }

  // Coalesce changes without waiting indefinitely for Gmail to go idle.
  let debounceTimer = null;
  function scheduleInjection() {
    if (debounceTimer !== null) return;
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      injectButtons();
    }, 250);
  }
  const observer = new MutationObserver(scheduleInjection);
  window.addEventListener('resize', scheduleInjection);

  observer.observe(document.body, { childList: true, subtree: true });
  injectButtons(); // run once immediately on load

})();
