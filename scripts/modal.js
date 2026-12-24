/* modules/modal.js — Equation editor modal UI
 * Depends on: data.js, validator.js, inserter.js (loaded before this) */
window.GEQ = window.GEQ || {};

GEQ.openModal = function (composeBody, savedRange, opener) {
  if (document.getElementById('geq-overlay')) return;

  const { SYMBOL_GROUPS, STRUCTURES } = GEQ;
  const { escapeAttr, escapeHtml } = GEQ;

  const overlay = document.createElement('div');
  overlay.id = 'geq-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'geq-title');

  overlay.innerHTML = `
    <div id="geq-modal">
      <div id="geq-header">
        <div id="geq-title"><span id="geq-title-icon">∑</span> Equation Editor</div>
        <button id="geq-close" aria-label="Close">&times;</button>
      </div>

      <div id="geq-tabs">
        <button class="geq-tab geq-tab-active" data-tab="visual">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
            <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
          </svg>
          Visual
        </button>
        <button class="geq-tab" data-tab="latex">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>
          </svg>
          LaTeX
        </button>
        <button class="geq-tab" data-tab="recent">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
          Recent
        </button>
        <button class="geq-tab" data-tab="prototype" title="MathLive prototype">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 13h4l4 8 5-18h7"/>
          </svg>
          MathLive
        </button>
      </div>

      <div id="geq-panel-prototype" hidden></div>

      <!-- VISUAL PANEL -->
      <div id="geq-panel-visual" class="geq-panel">
        <div class="geq-section-label">Structures</div>
        <div id="geq-structures">
          ${STRUCTURES.map((s, i) => `
            <button class="geq-struct-btn" data-idx="${i}" title="${escapeAttr(s.label)}">
              <img class="geq-struct-img" src="${GEQ.buildSvgUrl(s.latex)}" alt="${escapeAttr(s.label)}" loading="lazy" />
              <span class="geq-struct-label">${s.label}</span>
            </button>`).join('')}
        </div>

        <div id="geq-slot-editor" style="display:none">
          <div id="geq-slot-header">
            <span id="geq-slot-title"></span>
            <button id="geq-slot-close" title="Cancel">x</button>
          </div>
          <div id="geq-slot-fields"></div>
          <div id="geq-slot-preview-wrap">
            <img id="geq-slot-preview-img" alt="preview" />
          </div>
          <button id="geq-slot-insert" class="geq-btn-secondary">Add to equation</button>
        </div>

        <div class="geq-section-label" style="margin-top:14px">Symbols</div>
        <div id="geq-sym-tabs">
          ${SYMBOL_GROUPS.map((g, i) => `
            <button class="geq-sym-tab ${i === 0 ? 'geq-sym-tab-active' : ''}" data-group="${g.id}">
              <span class="geq-sym-tab-icon">${g.icon}</span>${g.label}
            </button>`).join('')}
        </div>
        <div id="geq-sym-grid">
          ${SYMBOL_GROUPS.map((g, i) => `
            <div class="geq-sym-panel ${i === 0 ? 'geq-sym-panel-active' : ''}" data-group="${g.id}">
              ${g.symbols.map(s => `
                <button class="geq-sym" data-latex="${escapeAttr(s.l)}" title="${escapeAttr(s.l)}">${s.d}</button>`
  ).join('')}
            </div>`).join('')}
        </div>

        <div class="geq-section-label" style="margin-top:14px">Your equation</div>
        <div id="geq-visual-eq-wrap">
          <div id="geq-visual-eq-display">
            <span class="geq-eq-placeholder">Click structures &amp; symbols above to build your equation...</span>
          </div>
          <div id="geq-visual-eq-actions">
            <button id="geq-visual-undo" title="Undo last piece" disabled>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <path d="M3 7v6h6"/><path d="M3 13C5.5 7 11 4 17 6s9 8 7 14"/>
              </svg>
              Undo
            </button>
            <button id="geq-visual-clear" title="Clear all" disabled>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>
              </svg>
              Clear
            </button>
          </div>
        </div>
      </div>

      <!-- LATEX PANEL -->
      <div id="geq-panel-latex" class="geq-panel" style="display:none">
        <label class="geq-section-label" for="geq-latex-input">LaTeX source</label>
        <div id="geq-input-wrap">
          <textarea id="geq-latex-input" spellcheck="false" autocorrect="off" autocapitalize="off"
            placeholder="e.g. \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}"></textarea>
        </div>
        <div id="geq-validation-msg" style="display:none"></div>
      </div>

      <!-- RECENT PANEL -->
      <div id="geq-panel-recent" class="geq-panel" style="display:none">
        <div id="geq-recent-status" role="status" aria-atomic="true"></div>
        <div id="geq-recent-content"></div>
      </div>

      <!-- PREVIEW — shown on LaTeX + Recent tabs only -->
      <div id="geq-preview-section">
        <div class="geq-section-label">Preview</div>
        <div id="geq-preview">
          <div id="geq-preview-inner">
            <span id="geq-preview-hint">Build or type an equation above...</span>
            <img id="geq-preview-img" alt="equation preview" style="display:none" />
            <div id="geq-preview-error" style="display:none"></div>
          </div>
        </div>
      </div>

      <div id="geq-insert-error" style="display:none" role="alert"></div>
      <div id="geq-copy-status" role="status" aria-atomic="true"></div>

      <div id="geq-bottom-row">
        <div id="geq-prototype-note">Local prototype. Closing clears this equation. Use the regular tabs to copy or insert.</div>
        <div id="geq-size-row">
          <label for="geq-size">Size</label>
          <input type="range" id="geq-size" min="14" max="40" value="22" step="1" />
          <span id="geq-size-val">22px</span>
        </div>
        <div id="geq-actions">
          <button id="geq-copy" class="geq-btn-ghost" disabled>Copy PNG</button>
          <button id="geq-insert" class="geq-btn-primary" disabled>Insert Equation</button>
          <button id="geq-cancel" class="geq-btn-ghost">Cancel</button>
        </div>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  // ── State ────────────────────────────────────────────────
  let activeTab = 'visual';
  let visualLatex = '';
  let visualParts = [];
  let currentSize = 22;
  let previewTimer = null;
  let slotDebounce = null;
  let inFlight = false;
  let copying = false;
  let ready = false;
  let recentVersion = 0;
  let previewVersion = 0;

  const $ = (sel) => overlay.querySelector(sel);
  const $$ = (sel) => overlay.querySelectorAll(sel);

  let previewImg = $('#geq-preview-img');
  const previewErr = $('#geq-preview-error');
  const hint = $('#geq-preview-hint');
  const insertBtn = $('#geq-insert');
  const copyBtn = $('#geq-copy');
  const copyStatus = $('#geq-copy-status');
  const recentStatus = $('#geq-recent-status');
  const latexInput = $('#geq-latex-input');
  const eqDisplay = $('#geq-visual-eq-display');
  const slotEditor = $('#geq-slot-editor');
  const validationEl = $('#geq-validation-msg');
  const insertError = $('#geq-insert-error');
  const recentContent = $('#geq-recent-content');
  const undoBtn = $('#geq-visual-undo');
  const clearBtn = $('#geq-visual-clear');
  const previewSection = $('#geq-preview-section');
  const modal = $('#geq-modal');
  const prototype = $('#geq-panel-prototype');
  let editorFrame;

  // Mount the extension page on first use. The field keeps its own state
  // across tab switches and never shares its contents with the draft.
  function showPrototype(visible) {
    prototype.hidden = !visible;
    modal.classList.toggle('geq-prototyping', visible);
    $('#geq-cancel').textContent = visible ? 'Close' : 'Cancel';
    if (!visible) return;
    if (!editorFrame) {
      editorFrame = document.createElement('iframe');
      editorFrame.title = 'MathLive equation prototype';
      editorFrame.src = chrome.runtime.getURL('prototype/editor.html');
      // A document-wide iframe rewrite in live Gmail added srcdoc="",
      // which takes precedence over src. Scope the frame to our own DOM.
      editorFrame.style.cssText = 'display:block;width:100%;height:100%;border:0';
      prototype.attachShadow({ mode: 'open' }).append(editorFrame);
    }
    editorFrame.focus();
  }

  function handlePrototypeKey(event) {
    if (activeTab === 'prototype' && editorFrame && event.source === editorFrame.contentWindow &&
        event.origin === new URL(editorFrame.src).origin && event.data === 'geq-escape') {
      closeModal();
    }
  }
  window.addEventListener('message', handlePrototypeKey);

  // Visual tab is default — preview section not needed here
  previewSection.style.display = 'none';

  // ── Storage helper ────────────────────────────────────────
  // Mirrors the one in inserter.js — needed here for size persistence
  function storageAvailable() {
    try {
      return typeof chrome !== 'undefined' && !!chrome.storage?.local && !!chrome.runtime.id;
    } catch (_) { return false; }
  }

  // ── Persist modal size across opens ──────────────────────
  const MODAL_SIZE_KEY = 'geq_modal_size';

  // Restore saved dimensions immediately on open
  if (storageAvailable()) {
    chrome.storage.local.get({ [MODAL_SIZE_KEY]: null }, (data) => {
      if (chrome.runtime.lastError || !data[MODAL_SIZE_KEY]) return;
      const { width, height } = data[MODAL_SIZE_KEY];
      if (width) modal.style.width = width + 'px';
      if (height) modal.style.height = height + 'px';
    });
  }

  // Watch for user resize and save debounced
  let resizeSaveTimer = null;
  const resizeObserver = new ResizeObserver(() => {
    clearTimeout(resizeSaveTimer);
    resizeSaveTimer = setTimeout(() => {
      if (!storageAvailable()) return;
      chrome.storage.local.set({
        [MODAL_SIZE_KEY]: {
          width: Math.round(modal.offsetWidth),
          height: Math.round(modal.offsetHeight),
        }
      });
    }, 400);
  });
  resizeObserver.observe(modal);

  // ── Close ────────────────────────────────────────────────
  function closeModal(inserted = false) {
    if (inFlight) return;
    cancelPreview();
    clearTimeout(slotDebounce);
    clearTimeout(resizeSaveTimer);
    document.removeEventListener('keydown', handleKey, true);
    window.removeEventListener('message', handlePrototypeKey);
    resizeObserver.disconnect();
    overlay.remove();
    if (!inserted) opener?.focus({ preventScroll: true });
  }
  function handleKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeModal();
    } else if (e.key === 'Tab') {
      const first = $('#geq-close');
      const last = $('#geq-cancel');
      if (!overlay.contains(document.activeElement) ||
          document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
  }
  document.addEventListener('keydown', handleKey, true);
  $('#geq-close').onclick = $('#geq-cancel').onclick = () => closeModal();
  $('.geq-tab-active').focus();
  let mousedownOnOverlay = false;
  overlay.addEventListener('mousedown', (e) => { mousedownOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', (e) => { if (e.target === overlay && mousedownOnOverlay) closeModal(); });

  // ── Mode tabs ────────────────────────────────────────────
  $$('.geq-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const name = tab.dataset.tab;
      if (name === activeTab || inFlight) return;
      if (activeTab === 'visual') latexInput.value = visualLatex;
      activeTab = name;

      $$('.geq-tab').forEach(t => t.classList.toggle('geq-tab-active', t.dataset.tab === name));
      $('#geq-panel-visual').style.display = name === 'visual' ? '' : 'none';
      $('#geq-panel-latex').style.display = name === 'latex' ? '' : 'none';
      $('#geq-panel-recent').style.display = name === 'recent' ? '' : 'none';

      // Preview only needed on LaTeX and Recent tabs
      previewSection.style.display = name === 'visual' || name === 'prototype' ? 'none' : '';
      showPrototype(name === 'prototype');
      if (name === 'prototype') {
        cancelPreview();
        clearTimeout(slotDebounce);
        updateActions(false);
        clearInsertError();
        copyStatus.textContent = '';
        return;
      }

      // Sync latex <-> visual on switch
      if (name === 'latex') showValidation(latexInput.value.trim());
      if (name === 'visual') {
        const incoming = latexInput.value.trim();
        if (incoming !== visualLatex) {
          visualParts = incoming ? [incoming] : [];
          visualLatex = incoming;
          renderEqDisplay();
          updateUndoButtons();
        }
      }

      clearInsertError();
      schedulePreview();
      if (name === 'recent') renderRecentPanel();
      if (name === 'latex') latexInput.focus();
    });
  });

  // ── Recent panel ─────────────────────────────────────────
  function showEmptyHistory() {
    recentContent.innerHTML = `
      <div class="geq-recent-empty">
        <p>No recent equations yet.</p>
        <p>Equations you insert will appear here.</p>
      </div>`;
  }

  function renderRecentPanel() {
    const version = ++recentVersion;
    recentStatus.textContent = '';
    recentContent.replaceChildren();
    GEQ.loadHistory(({ ok, history }) => {
      if (!overlay.isConnected || activeTab !== 'recent' || version !== recentVersion) return;
      if (!ok) {
        recentStatus.textContent = 'History storage is unavailable. Reload Gmail and try again.';
        return;
      }
      if (!history.length) return showEmptyHistory();

      recentContent.innerHTML = `
        <div class="geq-recent-header">
          <span class="geq-section-label" style="margin:0">Last ${history.length} equation${history.length > 1 ? 's' : ''}</span>
          <button id="geq-recent-clear">Clear recent equations</button>
        </div>
        <div class="geq-recent-list">
          ${history.map((latex, i) => {
        const display = latex.length > 52 ? latex.slice(0, 52) + '...' : latex;
        return `
              <button class="geq-recent-item" data-latex="${escapeAttr(latex)}" data-idx="${i}">
                <div class="geq-recent-preview">
                  <img src="${GEQ.buildSvgUrl(latex)}" alt="equation" loading="lazy" />
                </div>
                <code class="geq-recent-code" title="${escapeAttr(latex)}">${escapeHtml(display)}</code>
                <svg class="geq-recent-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </button>`;
      }).join('')}
        </div>`;

      const clear = $('#geq-recent-clear');
      clear.addEventListener('click', async () => {
        clear.disabled = true;
        recentStatus.textContent = 'Clearing recent equations…';
        try {
          await GEQ.clearHistory();
          if (!clear.isConnected || version !== recentVersion) return;
          showEmptyHistory();
          recentStatus.textContent = 'Recent equations cleared.';
          if (activeTab === 'recent') $('[data-tab="recent"]').focus();
        } catch (error) {
          if (!clear.isConnected || version !== recentVersion) return;
          recentStatus.textContent = error.message;
          clear.disabled = false;
          if (activeTab === 'recent') clear.focus();
        }
      });

      recentContent.querySelectorAll('.geq-recent-item').forEach(btn => {
        btn.addEventListener('click', () => {
          const latex = btn.dataset.latex;
          activeTab = 'latex';
          $$('.geq-tab').forEach(t => t.classList.toggle('geq-tab-active', t.dataset.tab === 'latex'));
          $('#geq-panel-visual').style.display = 'none';
          $('#geq-panel-latex').style.display = '';
          $('#geq-panel-recent').style.display = 'none';
          previewSection.style.display = '';
          latexInput.value = latex;
          showValidation(latex);
          clearInsertError();
          schedulePreview();
          latexInput.focus();
        });
      });
    });
  }

  // ── Structure clicks -> slot editor ──────────────────────
  $$('.geq-struct-btn').forEach(btn => {
    btn.addEventListener('click', () => openSlotEditor(STRUCTURES[parseInt(btn.dataset.idx, 10)]));
  });

  function openSlotEditor(struct) {
    clearTimeout(slotDebounce);
    slotEditor.style.display = 'block';
    $('#geq-slot-title').textContent = struct.label;

    const fields = $('#geq-slot-fields');
    fields.innerHTML = struct.slots.map((slot, i) => `
      <div class="geq-slot-field">
        <label class="geq-slot-label" for="geq-slot-${i}">${slot.label}</label>
        <input class="geq-slot-input" id="geq-slot-${i}" type="text"
          placeholder="${escapeAttr(slot.placeholder)}" autocomplete="off" spellcheck="false" />
      </div>`).join('');

    const slotPreviewImg = $('#geq-slot-preview-img');
    const getValues = () => struct.slots.map((_, i) => ($(`#geq-slot-${i}`)?.value.trim() || ''));

    function updateSlotPreview() {
      slotPreviewImg.src = GEQ.buildSvgUrl(struct.build(getValues()));
    }

    const allInputs = Array.from(fields.querySelectorAll('.geq-slot-input'));

    allInputs.forEach((inp, idx) => {
      inp.addEventListener('input', () => {
        clearTimeout(slotDebounce);
        slotDebounce = setTimeout(updateSlotPreview, 300);
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Tab' && !e.shiftKey) {
          e.preventDefault();
          const next = allInputs[idx + 1];
          if (next) next.focus(); else $('#geq-slot-insert').focus();
        }
        if (e.key === 'Tab' && e.shiftKey && idx > 0) {
          e.preventDefault();
          const prev = allInputs[idx - 1];
          if (prev) prev.focus();
        }
        if (e.key === 'Enter') { e.preventDefault(); $('#geq-slot-insert').click(); }
      });
    });

    updateSlotPreview();
    allInputs[0]?.focus();

    $('#geq-slot-insert').onclick = () => {
      addVisualPart(struct.build(getValues()));
      closeSlotEditor();
    };
  }

  function closeSlotEditor() {
    clearTimeout(slotDebounce);
    $('#geq-slot-preview-img').removeAttribute('src');
    slotEditor.style.display = 'none';
    $('#geq-slot-fields').innerHTML = '';
  }
  $('#geq-slot-close').addEventListener('click', closeSlotEditor);

  // ── Symbol group tabs ────────────────────────────────────
  $$('.geq-sym-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const gid = tab.dataset.group;
      $$('.geq-sym-tab').forEach(t => t.classList.toggle('geq-sym-tab-active', t.dataset.group === gid));
      $$('.geq-sym-panel').forEach(p => p.classList.toggle('geq-sym-panel-active', p.dataset.group === gid));
    });
  });

  // ── Symbol clicks ────────────────────────────────────────
  $$('.geq-sym').forEach(btn => {
    btn.addEventListener('click', () => addVisualPart(btn.dataset.latex));
  });

  // ── Add a piece to the visual equation ───────────────────
  function addVisualPart(latex) {
    visualParts.push(latex);
    visualLatex = visualParts.join(' ');
    renderEqDisplay();
    schedulePreview();
    updateUndoButtons();
  }

  // ── Undo last piece ───────────────────────────────────────
  undoBtn.addEventListener('click', () => {
    if (!visualParts.length) return;
    visualParts.pop();
    visualLatex = visualParts.join(' ');
    renderEqDisplay();
    schedulePreview();
    updateUndoButtons();
  });

  // ── Clear all ─────────────────────────────────────────────
  clearBtn.addEventListener('click', () => {
    visualParts = [];
    visualLatex = '';
    renderEqDisplay();
    schedulePreview();
    updateUndoButtons();
  });

  function updateUndoButtons() {
    const hasContent = visualParts.length > 0;
    undoBtn.disabled = !hasContent;
    clearBtn.disabled = !hasContent;
  }

  // ── LaTeX input ───────────────────────────────────────────
  latexInput.addEventListener('input', () => {
    clearInsertError();
    showValidation(latexInput.value.trim());
    schedulePreview();
  });

  // ── Size slider ───────────────────────────────────────────
  $('#geq-size').addEventListener('input', (e) => {
    currentSize = parseInt(e.target.value, 10);
    $('#geq-size-val').textContent = currentSize + 'px';
    if (previewImg.style.display !== 'none') previewImg.style.height = currentSize + 'px';
  });

  function updateActions(canUse = ready) {
    ready = canUse;
    copyBtn.disabled = insertBtn.disabled = !ready || copying || inFlight;
  }

  copyBtn.addEventListener('click', async () => {
    if (copyBtn.disabled || !overlay.isConnected) return;
    const version = previewVersion;
    copying = true;
    updateActions();
    copyStatus.textContent = 'Copying PNG…';
    try {
      await GEQ.copyPng(getLatex());
      if (overlay.isConnected && version === previewVersion) {
        copyStatus.textContent = 'PNG copied to clipboard.';
      }
    } catch (error) {
      if (overlay.isConnected && version === previewVersion) {
        copyStatus.textContent = error.message;
      }
    } finally {
      copying = false;
      updateActions();
      if (overlay.isConnected && document.activeElement === document.body) copyBtn.focus();
    }
  });

  // ── Insert ────────────────────────────────────────────────
  insertBtn.addEventListener('click', async () => {
    if (inFlight || insertBtn.disabled || !overlay.isConnected) return;
    const latex = getLatex();
    if (!latex) return;

    inFlight = true;
    modal.inert = true;
    clearTimeout(slotDebounce);
    cancelPreview();
    clearInsertError();
    copyStatus.textContent = '';
    updateActions();
    insertBtn.innerHTML = `
      <svg style="animation:geq-spin 0.7s linear infinite;vertical-align:middle;margin-right:5px"
           width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
      </svg>Inserting...`;

    try {
      await GEQ.doInsert(latex, composeBody, savedRange, currentSize);
      inFlight = false;
      closeModal(true);
    } catch (err) {
      inFlight = false;
      modal.inert = false;
      showInsertError(err.message || 'Insert failed — check your connection and try again.');
      updateActions();
      insertBtn.textContent = 'Insert Equation';
      insertBtn.focus();
    }
  });

  // ── Helpers ───────────────────────────────────────────────
  function getLatex() {
    return activeTab === 'visual' ? visualLatex.trim() : latexInput.value.trim();
  }

  function renderEqDisplay() {
    if (!visualLatex.trim()) {
      eqDisplay.innerHTML = `<span class="geq-eq-placeholder">Click structures &amp; symbols above to build your equation...</span>`;
      return;
    }
    // Show rendered image — user never sees raw LaTeX
    eqDisplay.innerHTML = `<img class="geq-visual-eq-img" src="${GEQ.buildSvgUrl(visualLatex)}" alt="equation" />`;
  }

  function showInsertError(msg) {
    insertError.textContent = 'Warning: ' + msg;
    insertError.style.display = 'block';
    insertError.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function clearInsertError() {
    insertError.style.display = 'none';
    insertError.textContent = '';
  }

  function showValidation(latex) {
    if (!latex) { validationEl.style.display = 'none'; return; }
    const result = GEQ.validate(latex);
    if (!result.valid) {
      validationEl.className = 'geq-validation-error';
      validationEl.textContent = 'Warning: ' + result.error;
      validationEl.style.display = 'block';
    } else if (result.warnings.length > 0) {
      validationEl.className = 'geq-validation-warning';
      validationEl.textContent = 'Note: ' + result.warnings[0];
      validationEl.style.display = 'block';
    } else {
      validationEl.style.display = 'none';
    }
  }

  function cancelPreview() {
    clearTimeout(previewTimer);
    previewVersion++;
    previewImg.onload = previewImg.onerror = null;
  }

  function schedulePreview() {
    cancelPreview();
    copyStatus.textContent = '';
    updateActions(false);
    previewImg.style.display = 'none';
    previewImg.removeAttribute('src');
    previewErr.style.display = 'none';
    const latex = getLatex();
    hint.style.display = latex ? 'none' : 'block';
    if (!latex || inFlight) return;

    if (activeTab === 'visual') {
      updateActions(true);
      return;
    }
    if (!GEQ.validate(latex).valid) return;
    const version = previewVersion;
    previewTimer = setTimeout(() => updatePreview(latex, version), 600);
  }

  function updatePreview(latex, version) {
    const current = () => overlay.isConnected && !inFlight && version === previewVersion;
    if (!current()) return;
    // Give each request its own event target. A late event from the old
    // image must never run the new image's handlers.
    const next = previewImg.cloneNode(false);
    previewImg.replaceWith(next);
    previewImg = next;
    previewImg.onload = () => {
      if (!current()) return;
      previewImg.style.height = currentSize + 'px';
      previewImg.style.display = 'block';
      previewErr.style.display = 'none';
      updateActions(true);
    };
    previewImg.onerror = () => {
      if (!current()) return;
      previewImg.style.display = 'none';
      previewErr.style.display = 'block';
      previewErr.textContent = 'Warning: Could not render — check your LaTeX syntax.';
      updateActions(false);
    };
    previewImg.src = GEQ.buildSvgUrl(latex);
  }
};
