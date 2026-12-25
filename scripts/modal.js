/* modules/modal.js — Equation editor modal UI
 * Depends on: validator.js, inserter.js (loaded before this) */
window.GEQ = window.GEQ || {};

GEQ.openModal = function (composeBody, savedRange, opener) {
  if (document.getElementById('geq-overlay')) return;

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
      </div>

      <div id="geq-panel-visual"></div>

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
  let lastEditor = 'visual';
  // Preserve exact source (including whitespace) until a genuine edit.
  // All previews and actions read this value, regardless of the open tab.
  let equation = '';
  let currentSize = 22;
  let previewTimer = null;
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
  const validationEl = $('#geq-validation-msg');
  const insertError = $('#geq-insert-error');
  const recentContent = $('#geq-recent-content');
  const previewSection = $('#geq-preview-section');
  const modal = $('#geq-modal');
  const visual = $('#geq-panel-visual');
  let port;
  let editorTimeout;
  let visualReady = false;
  let revision = 0;
  let importedRevision = 0;
  let nextRequestId = 0;
  const pending = new Map();

  const requestPng = latex => requestEditor('render', latex);

  function requestEditor(type, latex) {
    const id = ++nextRequestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Local rendering timed out. Try a shorter equation.')), 15000);
      pending.set(id, { resolve, reject, timer });
      port.postMessage({ type, id, latex });
    }).finally(() => {
      clearTimeout(pending.get(id).timer);
      pending.delete(id);
    });
  }

  function disconnectEditor() {
    clearTimeout(editorTimeout);
    if (GEQ.requestPng === requestPng) delete GEQ.requestPng;
    for (const job of pending.values()) job.reject(new Error('Local renderer closed. Reopen the editor.'));
    port?.close();
    port = null;
  }

  function visualUnavailable() {
    disconnectEditor();
    visualReady = false;
    visual.shadowRoot?.replaceChildren(document.createElement('slot'));
    visual.classList.add('geq-panel');
    visual.setAttribute('role', 'alert');
    visual.textContent = 'Local rendering is unavailable. You can still edit LaTeX. Reload Gmail to retry.';
    if (activeTab === 'visual') updateActions(false);
  }

  function mountEditor() {
    const frame = document.createElement('iframe');
    frame.title = 'Visual equation editor';
    try {
      frame.src = chrome.runtime.getURL('editor/editor.html');
    } catch {
      // The extension may have been reloaded while Gmail stayed open.
      return visualUnavailable();
    }
    frame.style.cssText = 'display:block;width:100%;height:100%;border:0';
    // Create the channel before load so early previews queue while the frame starts.
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = handleEditorMessage;
    GEQ.requestPng = requestPng;
    editorTimeout = setTimeout(visualUnavailable, 10000);
    frame.addEventListener('load', () => {
      if (!overlay.isConnected || !frame.isConnected) return;
      frame.contentWindow.postMessage('geq-connect', new URL(frame.src).origin, [channel.port2]);
    }, { once: true });
    // Gmail rewrites document-level iframes with srcdoc="", overriding src.
    visual.attachShadow({ mode: 'open' }).append(frame);
  }

  function handleEditorMessage({ data }) {
    if (!overlay.isConnected) return;
    // Messages on this port are ordered. A sync reply follows any edits
    // still in transit when the user clicked Copy or Insert.
    if (data.type === 'synced') {
      const job = pending.get(data.id);
      if (!job) return;
      const latex = equation.trim();
      if (revision !== data.revision || !visualReady || !GEQ.validate(latex).valid) {
        job.reject(new Error('Check the current equation before trying again.'));
      } else job.resolve(latex);
      return;
    }
    if (data.type === 'png') {
      const job = pending.get(data.id);
      if (data.error) job?.reject(new Error(data.error));
      else job?.resolve(data.blob);
      return;
    }
    if (data.type === 'error') return visualUnavailable();
    if (data.type === 'escape' && activeTab === 'visual') return closeModal();
    if (data.type === 'ready') {
      clearTimeout(editorTimeout);
      visualReady = revision === 0;
    } else {
      // Ignore replies for a previous LaTeX import. Loading a value can
      // normalize its spelling, so keep the original until an actual edit.
      if (data.revision !== revision) return;
      if (data.type === 'invalid') {
        importedRevision = -1;
        visualReady = false;
        if (activeTab === 'visual') {
          switchTab('latex');
          showInsertError('Visual could not load this equation. Correct the LaTeX and try again.');
        }
        return;
      }
      if (data.type === 'loaded') visualReady = true;
      else if (data.type === 'change') {
        // A last keystroke may arrive just after leaving Visual. A newer
        // edit in LaTeX or Recent has its own revision and wins instead.
        setEquation(data.latex, 'visual');
        if (!inFlight) schedulePreview();
        return;
      } else return;
    }
    if (activeTab === 'visual') schedulePreview();
  }

  mountEditor();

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
    clearTimeout(resizeSaveTimer);
    document.removeEventListener('keydown', handleKey, true);
    disconnectEditor();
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
  function setEquation(value, origin) {
    if (value === equation) return;
    equation = value;
    if (origin !== 'visual') {
      revision++;
      visualReady = false;
    }
    if (origin !== 'latex' && activeTab !== 'visual') latexInput.value = value;
    if (activeTab === 'latex') showValidation(value.trim());
    clearInsertError();
    copyStatus.textContent = '';
  }

  function switchTab(name) {
    if (name === activeTab || inFlight) return;
    activeTab = name;
    if (name !== 'recent') lastEditor = name;

    $$('.geq-tab').forEach(t => t.classList.toggle('geq-tab-active', t.dataset.tab === name));
    visual.inert = name !== 'visual';
    $('#geq-panel-latex').style.display = name === 'latex' ? '' : 'none';
    $('#geq-panel-recent').style.display = name === 'recent' ? '' : 'none';
    previewSection.style.display = name === 'visual' ? 'none' : '';

    if (name === 'visual' && importedRevision !== revision && port) {
      importedRevision = revision;
      port.postMessage({ type: 'set', revision, latex: equation });
    }
    if (name === 'latex') {
      if (latexInput.value !== equation) latexInput.value = equation;
      showValidation(equation.trim());
      latexInput.focus();
    }
    clearInsertError();
    schedulePreview();
    if (name === 'recent') renderRecentPanel();
  }

  $$('.geq-tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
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
                  <img alt="" />
                </div>
                <code class="geq-recent-code" title="${escapeAttr(latex)}">${escapeHtml(display)}</code>
                <span class="geq-recent-target">${lastEditor === 'visual' ? 'Visual' : 'LaTeX'}</span>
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
        const thumbnail = btn.querySelector('img');
        loadImage(thumbnail, btn.dataset.latex).catch(() => {
          if (thumbnail.isConnected) thumbnail.alt = 'No preview';
        });
        btn.addEventListener('click', () => {
          if (activeTab !== 'recent' || inFlight || version !== recentVersion) return;
          setEquation(btn.dataset.latex, 'recent');
          switchTab(lastEditor);
          if (lastEditor === 'visual') $('[data-tab="visual"]').focus();
        });
      });
    });
  }

  // ── LaTeX input ───────────────────────────────────────────
  latexInput.addEventListener('input', () => {
    setEquation(latexInput.value, 'latex');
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
    let version = previewVersion;
    copying = true;
    updateActions();
    copyStatus.textContent = 'Copying PNG…';
    try {
      const source = actionSource().then(latex => {
        // Account for the last edit forwarded before the frame acknowledged Copy.
        if (latex === equation.trim()) version = previewVersion;
        return latex;
      });
      await GEQ.copyPng(source);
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
    if (!equation.trim()) return;

    inFlight = true;
    modal.inert = true;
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
      const latex = await actionSource();
      await GEQ.doInsert(latex, composeBody, savedRange, currentSize);
      inFlight = false;
      closeModal(true);
    } catch (err) {
      inFlight = false;
      modal.inert = false;
      showInsertError(err.message || 'Insert failed. Check the equation and try again.');
      if (activeTab === 'visual') updateActions(visualReady && GEQ.validate(equation).valid);
      else updateActions();
      insertBtn.textContent = 'Insert Equation';
      insertBtn.focus();
    }
  });

  // ── Helpers ───────────────────────────────────────────────
  async function actionSource() {
    return activeTab === 'visual' ? requestEditor('sync') : equation.trim();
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
  }

  function schedulePreview() {
    cancelPreview();
    copyStatus.textContent = '';
    updateActions(false);
    previewImg.style.display = 'none';
    previewImg.removeAttribute('src');
    previewErr.style.display = 'none';
    const latex = equation.trim();
    hint.style.display = latex ? 'none' : 'block';
    if (!latex || inFlight) return;

    if (activeTab === 'visual') {
      updateActions(visualReady && GEQ.validate(latex).valid);
      return;
    }
    if (!GEQ.validate(latex).valid) return;
    const version = previewVersion;
    previewTimer = setTimeout(() => updatePreview(latex, version), 600);
  }

  async function loadImage(img, latex) {
    const { blob } = await GEQ.renderPng(latex);
    const url = URL.createObjectURL(blob);
    try {
      img.src = url;
      await img.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function updatePreview(latex, version) {
    const current = () => overlay.isConnected && !inFlight && version === previewVersion;
    if (!current()) return;
    // Decode offscreen. Only the current revision can replace the preview.
    const next = previewImg.cloneNode(false);
    try {
      await loadImage(next, latex);
      if (!current()) return;
      previewImg.replaceWith(next);
      previewImg = next;
      previewImg.style.height = currentSize + 'px';
      previewImg.style.display = 'block';
      previewErr.style.display = 'none';
      updateActions(true);
    } catch (error) {
      if (!current()) return;
      previewImg.style.display = 'none';
      previewErr.style.display = 'block';
      previewErr.textContent = error.message || 'Could not render this equation. Check your LaTeX.';
      updateActions(false);
    }
  }
};
