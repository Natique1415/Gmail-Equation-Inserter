// Browser fixture only. Keep native Selection, Range, MutationObserver and paste events.
(async () => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const output = $('#results');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const [first, second] = document.querySelectorAll('[contenteditable]');
  const [one, two, empty] = document.querySelectorAll('.geq-toolbar-btn');
  const history = [];
  const saveToHistory = GEQ.saveToHistory;
  GEQ.saveToHistory = latex => history.push(latex);
  const png = document.createElement('canvas').toDataURL();
  const blob = await (await fetch(png)).blob();
  let requests = 0;
  GEQ.requestPng = async () => {
    requests++;
    return blob;
  };
  const render = GEQ.requestPng;
  let failures = 0;
  async function test(name, run) {
    try {
      await run();
      output.textContent += 'PASS ' + name + '\n';
    } catch (error) {
      failures++;
      output.textContent += 'FAIL ' + name + ' — ' + error.message + '\n' + error.stack + '\n';
    } finally {
      GEQ.requestPng = render;
      $('#geq-cancel')?.click();
      history.length = 0;
    }
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }
  async function rejects(promise, pattern) {
    try {
      await promise;
    } catch (error) {
      assert(pattern.test(error.message), error.message);
      return;
    }
    throw new Error('Expected rejection');
  }
  function caret(node, offset = 0) {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    return range;
  }
  function draft(html = '') {
    const body = document.createElement('div');
    body.contentEditable = 'true';
    body.innerHTML = html;
    $('#fixture').append(body);
    return body;
  }
  function pasteImage(event) {
    event.preventDefault();
    const img = new Image();
    img.alt = event.clipboardData.files[0].name;
    img.src = png;
    getSelection().getRangeAt(0).insertNode(img);
  }

  await test('Toolbar scopes the editor and cursor, and rejects ambiguous drafts', () => {
    const open = GEQ.openModal;
    let target;
    GEQ.openModal = (body, range) => { target = { body, range }; };
    try {
      getSelection().collapse(first.firstChild, 1);
      one.click();
      assert(target.body === first && target.range.startOffset === 1, 'Lost local cursor');
      two.click();
      assert(target.body === second && !target.range, 'Used another draft’s range');
      target = null;
      empty.click();
      assert(!target && empty.nextElementSibling?.role === 'alert', 'Missing target warning');
      const extra = second.cloneNode(true);
      second.after(extra);
      two.click();
      assert(!target && two.nextElementSibling?.role === 'alert', 'Guessed a draft');
      getSelection().collapse(extra.firstChild, 2);
      two.click();
      assert(target.body === extra && target.range.startOffset === 2, 'Retry failed');
      extra.remove();
    } finally {
      GEQ.openModal = open;
    }
  });

  await test('Synchronous paste in mid-text, nested image, unrelated and moved images', async () => {
    const body = draft('beforeafter<img alt="equation.png">');
    const existing = body.lastChild;
    const other = new Image();
    other.src = png;
    let equation;
    body.onpaste = event => {
      event.preventDefault();
      const wrap = document.createElement('span');
      equation = new Image();
      equation.alt = event.clipboardData.files[0].name;
      wrap.append(equation);
      getSelection().getRangeAt(0).insertNode(wrap);
      body.append(existing, other);
    };
    await GEQ.doInsert('x', body, caret(body.firstChild, 6), 24);
    assert(equation.style.height === '24px' && history.join() === 'x', 'Missed the paste');
    assert(!existing.style.height && !other.style.height, 'Resized a different image');
  });

  await test('Wait for delayed source before recording history or input', async () => {
    const body = draft();
    let inputs = 0;
    body.oninput = () => inputs++;
    let confirmedEarly;
    body.onpaste = event => {
      event.preventDefault();
      const img = new Image();
      body.append(img);
      setTimeout(() => {
        confirmedEarly = history.length || inputs;
        img.src = png;
      }, 30);
    };
    await GEQ.doInsert('x', body, null, 28);
    assert(confirmedEarly === 0 && inputs === 1 && history.length === 1, 'Incorrect success timing');
    assert(body.firstChild.style.height === '28px', 'Wrong size');
  });

  await test('Generic Gmail image labels do not hide an exact PNG match', async () => {
    const body = draft();
    body.onpaste = event => {
      event.preventDefault();
      const img = new Image();
      img.alt = 'image.png';
      img.src = png;
      body.append(img);
    };
    await GEQ.doInsert('x', body, null, 40);
    assert(body.firstChild.style.height === '40px' && history.length === 1, 'Missed renamed upload');
  });

  await test('A rebuilt line preserves the original text position', async () => {
    const body = draft('<div>beforeafter</div>');
    body.onpaste = event => {
      event.preventDefault();
      body.innerHTML = '<div>before<span><img alt="equation.png"></span>after<img alt="equation.png"></div>';
    };
    await GEQ.doInsert('x', body, caret(body.firstChild.firstChild, 6), 24);
    const [equation, other] = body.querySelectorAll('img');
    assert(equation.style.height === '24px' && !other.style.height, 'Lost insertion point');
  });

  await test('Slow inline attachment replaces a blank draft placeholder', async () => {
    const body = draft('<div><br></div>');
    const img = new Image();
    img.alt = 'image.png';
    // Simulate a decoded attachment without contacting Gmail.
    Object.defineProperties(img, {
      currentSrc: { value: 'https://mail.google.com/mail/u/0?ui=2&view=fimg&disp=emb' },
      naturalWidth: { get: () => loaded ? 300 : 0 },
      naturalHeight: { get: () => loaded ? 150 : 0 },
    });
    let loaded = false;
    body.onpaste = event => {
      event.preventDefault();
      body.firstChild.replaceChildren(img);
      setTimeout(() => {
        loaded = true;
        img.dispatchEvent(new Event('load'));
      }, 3100);
    };
    await GEQ.doInsert('x', body, null, 37);
    assert(loaded && img.style.height === '37px' && history.length === 1, 'Did not wait for inline image');
  });

  await test('A same-size unrelated PNG is ignored until the real upload replaces it', async () => {
    const body = draft();
    const canvas = document.createElement('canvas');
    canvas.getContext('2d').fillRect(0, 0, 1, 1);
    const unrelated = new Image();
    unrelated.alt = 'image.png';
    unrelated.src = canvas.toDataURL();
    await unrelated.decode();
    const equation = new Image();
    equation.src = png;
    body.onpaste = event => {
      event.preventDefault();
      body.append(unrelated);
      setTimeout(() => unrelated.replaceWith(equation), 60);
    };
    await GEQ.doInsert('x', body, null, 25);
    assert(!unrelated.style.height && equation.style.height === '25px', 'Accepted different pixels');
  });

  await test('Adjacent uploads must be distinguishable before resizing', async () => {
    const body = draft();
    const firstUpload = new Image();
    const equation = new Image();
    firstUpload.src = equation.src = png;
    let premature;
    body.onpaste = event => {
      event.preventDefault();
      body.append(firstUpload, equation);
      setTimeout(() => {
        premature = history.length || firstUpload.style.height || equation.style.height;
        equation.alt = 'equation.png';
      }, 30);
    };
    await GEQ.doInsert('x', body, null, 20);
    assert(!premature && !firstUpload.style.height && equation.style.height === '20px', 'Guessed between adjacent images');
  });

  await test('An anonymous PNG with different dimensions is ignored', async () => {
    const body = draft();
    const canvas = document.createElement('canvas');
    canvas.width = 12;
    const icon = new Image();
    icon.src = canvas.toDataURL();
    await icon.decode();
    body.onpaste = event => {
      event.preventDefault();
      body.append(icon);
      setTimeout(() => {
        const equation = new Image();
        equation.src = png;
        icon.replaceWith(equation);
      }, 30);
    };
    await GEQ.doInsert('x', body, null, 21);
    assert(!icon.style.height && body.firstChild.style.height === '21px', 'Mistook a small icon for the equation');
  });

  await test('Another draft and a new unrelated image cannot confirm paste', async () => {
    const body = draft('leftright');
    const otherDraft = draft();
    body.onpaste = event => {
      event.preventDefault();
      otherDraft.insertAdjacentHTML('beforeend', '<img alt="equation.png">');
      body.insertAdjacentHTML('beforeend', '<img alt="equation.png">');
      const logo = new Image();
      logo.alt = 'logo.png';
      logo.src = png;
      getSelection().getRangeAt(0).insertNode(logo);
      setTimeout(() => {
        const equation = new Image();
        equation.alt = 'equation.png';
        logo.before(equation);
      }, 25);
    };
    await GEQ.doInsert('x', body, caret(body.firstChild, 4), 22);
    const images = body.querySelectorAll('img');
    assert(images.length === 3 && images[0].style.height === '22px', 'Did not wait for equation');
    assert(!images[1].style.height && !images[2].style.height && !otherDraft.firstChild.style.height, 'Resized a bystander');
  });

  await test('No automatic second copy after timeout, no stale observer', async () => {
    const body = draft('<img alt="equation.png">');
    let pastes = 0;
    body.onpaste = event => {
      event.preventDefault();
      pastes++;
      body.append(body.firstChild);
      body.insertAdjacentHTML('beforeend', '<div class="gmail_signature"><img alt="equation.png"></div>');
    };
    await rejects(GEQ.doInsert('x', body, caret(body), 33), /check your draft.*retry/i);
    assert(pastes === 1 && !history.length && body.querySelectorAll('img').length === 2, 'Repeated paste or saved history');
    body.insertAdjacentHTML('afterbegin', '<img alt="equation.png">');
    await wait(0);
    assert(!body.querySelector('img[style]'), 'Resized after timeout');
  });

  await test('Dispatch exception never invokes fallback', async () => {
    const body = draft();
    body.dispatchEvent = () => { throw new Error('dispatch failed'); };
    await rejects(GEQ.doInsert('x', body, null, 22), /check your draft/i);
    assert(!history.length && !body.firstChild, 'Inserted after dispatch failed');
  });

  await test('Detached draft after rendering cannot receive a paste', async () => {
    const body = draft();
    let pasted = false;
    body.onpaste = () => { pasted = true; };
    GEQ.requestPng = async () => {
      body.remove();
      return render();
    };
    await rejects(GEQ.doInsert('detached', body, null, 22), /draft/i);
    assert(!pasted && !history.length, 'Pasted into detached draft');
  });

  await test('Unsupported paste awaits FileReader and uses the original draft', async () => {
    const body = draft('ab');
    const Clipboard = window.ClipboardEvent;
    const Reader = window.FileReader;
    try {
      window.ClipboardEvent = undefined;
      let reader;
      window.FileReader = class { readAsDataURL() { reader = this; } };
      const pending = GEQ.doInsert('x', body, caret(body.firstChild, 1), 18);
      await wait(0);
      assert(!history.length && !body.querySelector('img'), 'Reported success before read');
      getSelection().collapse(second.firstChild, 1);
      reader.result = png;
      reader.onload();
      await pending;
      assert(body.childNodes[1].style.height === '18px' && history.length === 1, 'Wrong fallback target');
      const failed = GEQ.doInsert('x', body, null, 22);
      await wait(0);
      reader.onerror();
      await rejects(failed, /read/i);
      assert(history.length === 1 && body.querySelectorAll('img').length === 1, 'Recorded failed read');
    } finally {
      window.ClipboardEvent = Clipboard;
      window.FileReader = Reader;
    }
  });

  await test('Failed local render and invalid image are never cached', async () => {
    const body = draft();
    body.onpaste = pasteImage;
    const insert = () => GEQ.doInsert('failed', body, null, 22);
    GEQ.requestPng = async () => { throw new Error('Render failed'); };
    await rejects(insert(), /Render failed/);
    GEQ.requestPng = async () => new Blob(['bad'], { type: 'image/png' });
    await rejects(insert(), /read/i);
    GEQ.requestPng = render;
    await insert();
    assert(history.length === 1, 'Failed render reached history');
  });

  await test('Concurrent requests share one render and one result', async () => {
    const start = requests;
    const images = await Promise.all([1, 2, 3].map(() => GEQ.renderPng('shared')));
    assert(requests === start + 1 && images.every(img => img === images[0]), 'Repeated rendering');
  });

  await test('History failure after paste cannot turn success into an insertion retry', async () => {
    const original = window.chrome;
    const stub = GEQ.saveToHistory;
    const body = draft();
    body.onpaste = pasteImage;
    let writes = 0;
    try {
      window.chrome = { runtime: { id: 'test' }, storage: { local: {
        async get() { return { geq_history: [] }; },
        async set() { writes++; throw new Error('storage unavailable'); },
      } } };
      GEQ.saveToHistory = saveToHistory;
      await GEQ.doInsert('confirmed', body, null, 22);
      assert(writes === 1 && body.querySelectorAll('img').length === 1, 'Unexpected save or paste count');
    } finally {
      GEQ.saveToHistory = stub;
      window.chrome = original;
    }
  });

  await test('32-entry cache refreshes hits and evicts the oldest', async () => {
    const body = draft();
    body.onpaste = pasteImage;
    const insert = n => GEQ.doInsert('cache' + n, body, null, 20);
    for (let i = 0; i < 32; i++) await insert(i);
    const start = requests;
    await insert(0);
    await insert(32);
    await insert(0);
    assert(requests === start + 1, 'Recent entry evicted');
    await insert(1);
    assert(requests === start + 2, 'Oldest entry retained');
  });

  await test('Stale preview callbacks, duplicate clicks, failure and manual retry', async () => {
    GEQ.openModal(first, null);
    $('[data-tab="latex"]').click();
    const input = $('#geq-latex-input');
    const button = $('#geq-insert');
    const type = text => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    let oldLoad, oldError;
    GEQ.requestPng = () => new Promise(resolve => { oldLoad = resolve; });
    type('old');
    await wait(700);
    GEQ.requestPng = () => new Promise((_, reject) => { oldError = reject; });
    type('older');
    oldLoad(blob);
    await wait(100);
    assert(button.disabled, 'Old load enabled insert during debounce');
    await wait(600);
    GEQ.requestPng = render;
    type('new');
    await wait(700);
    oldError(new Error('Stale render'));
    await wait(0);
    assert(!button.disabled, 'Old error disabled latest preview');
    const insert = GEQ.doInsert;
    let attempts = 0;
    let fail;
    try {
      GEQ.doInsert = () => {
        attempts++;
        return new Promise((_, reject) => { fail = reject; });
      };
      button.click();
      button.dispatchEvent(new Event('click'));
      $('#geq-cancel').click();
      await wait(0);
      assert(attempts === 1 && input.isConnected, 'Double insert or premature close');
      fail(new Error('Check your draft'));
      await wait(0);
      assert(input.value === 'new' && !button.disabled && $('#geq-insert-error').textContent.includes('Check your draft'), 'Input or error lost');
      GEQ.doInsert = async () => { attempts++; };
      button.click();
      await wait(0);
      assert(attempts === 2 && !input.isConnected, 'Manual retry failed');
    } finally {
      GEQ.doInsert = insert;
    }
  });

  await test('Closing cancels pending preview work', async () => {
    GEQ.openModal(second, null);
    $('[data-tab="latex"]').click();
    $('#geq-latex-input').value = 'closed';
    $('#geq-latex-input').dispatchEvent(new Event('input'));
    const before = requests;
    $('#geq-close').click();
    await wait(700);
    assert(requests === before && !$('#geq-overlay'), 'Work ran after close');
  });

  await test('Unavailable history storage leaves the editor usable', async () => {
    GEQ.openModal(first, null);
    $('[data-tab="recent"]').click();
    assert($('#geq-recent-status').textContent.includes('unavailable'), 'Missing storage warning');
    await rejects(GEQ.clearHistory(), /unavailable/i);
    $('[data-tab="visual"]').click();
    assert($('#geq-panel-visual').textContent.includes('LaTeX'), 'Missing frame fallback');
    $('[data-tab="latex"]').click();
    $('#geq-latex-input').value = 'x';
    $('#geq-latex-input').dispatchEvent(new Event('input'));
    await wait(700);
    assert(!$('#geq-insert').disabled && !$('#geq-copy').disabled, 'Storage failure blocked the editor');
  });

  await test('Failed clear keeps entries and retry removes only geq_history', async () => {
    const original = window.chrome;
    const storage = { geq_history: ['x'], geq_modal_size: { width: 810 }, other: 42 };
    let deny = true;
    try {
      window.chrome = { runtime: { id: 'test' }, storage: { local: {
        get(defaults, callback) { callback({ ...defaults, ...storage }); },
        set(prefs) { Object.assign(storage, prefs); },
        async remove(key) {
          if (deny) throw new Error('storage unavailable');
          delete storage[key];
        },
      } } };
      GEQ.openModal(first, null);
      $('[data-tab="recent"]').click();
      $('#geq-recent-clear').click();
      await wait(0);
      assert($('#geq-recent-status').textContent.includes('Could not clear'), 'Missing removal error');
      assert($('.geq-recent-item') && !$('#geq-recent-clear').disabled, 'Cannot retry');
      deny = false;
      $('#geq-recent-clear').click();
      await wait(0);
      assert(!$('.geq-recent-item') && !('geq_history' in storage), 'History still present');
      assert(storage.geq_modal_size.width === 810 && storage.other === 42, 'Preferences changed');
    } finally {
      window.chrome = original;
    }
  });

  output.textContent += failures ? failures + ' failure(s)' : 'All tests passed';
})().catch(error => { document.querySelector('#results').textContent += error.stack; });
