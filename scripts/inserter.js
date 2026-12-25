/* ============================================================
   Gmail Equation Inserter — inserter.js
   Handles equation rendering + Gmail insertion
   ============================================================ */

(function () {
    "use strict";

    window.GEQ = window.GEQ || {};

    // Share completed PNGs across dialogs on this Gmail page. Refresh hits
    // in insertion order and never retain failed or undecodable results.
    const BLOB_CACHE_LIMIT = 32;
    const blobCache = new Map();
    const rendering = new Map();

    GEQ.renderPng = async function (latex) {
        if (blobCache.has(latex)) {
            const cached = blobCache.get(latex);
            blobCache.delete(latex);
            blobCache.set(latex, cached);
            return cached;
        }

        // A thumbnail, preview and action can all request the same formula
        // before it reaches the cache. Only share work from the same dialog.
        const request = GEQ.requestPng;
        if (!request) throw new Error("Local rendering unavailable. Reopen the editor or reload Gmail.");
        const current = rendering.get(latex);
        if (current?.request === request) return current.promise;
        const job = { request, promise: renderAndCache(latex, request) };
        rendering.set(latex, job);
        try {
            return await job.promise;
        } finally {
            if (rendering.get(latex) === job) rendering.delete(latex);
        }
    };

    async function renderAndCache(latex, request) {
        const blob = await request(latex);
        if (!blob?.size || blob.type !== "image/png") {
            throw new Error("Could not generate a PNG. Check your equation and try again.");
        }
        let rendered;
        try {
            const bitmap = await createImageBitmap(blob);
            rendered = { blob, width: bitmap.width, height: bitmap.height };
            bitmap.close();
        } catch {
            throw new Error("Could not read the rendered equation. Please try again.");
        }
        blobCache.set(latex, rendered);
        if (blobCache.size > BLOB_CACHE_LIMIT) {
            blobCache.delete(blobCache.keys().next().value);
        }
        return rendered;
    }

    GEQ.copyPng = async function (source) {
        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
            // Observe any outstanding frame reply before reporting the failure.
            await source;
            throw new Error("PNG copying is unavailable. Open Gmail in Chrome and try again.");
        }
        // Start the write within the click. Chrome can await the image while
        // rendering finishes, even if the user activation expires meanwhile.
        const png = Promise.resolve(source).then(GEQ.renderPng).then(rendered => rendered.blob);
        let renderError;
        // A denied write can settle before the browser consumes the PNG.
        png.catch(error => { renderError = error; });
        try {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        } catch (error) {
            if (renderError) throw renderError;
            if (error.name === "NotAllowedError") {
                throw new Error("Chrome blocked copying. Allow clipboard access for Gmail and try again.");
            }
            throw new Error("Could not copy the PNG. Keep this tab in focus and try again.");
        }
    };

    /* ------------------------------------------------------------
       Equation history  (persisted via chrome.storage.local)
       Requires  "storage"  permission in manifest.json.
       ------------------------------------------------------------ */
    const HISTORY_KEY = "geq_history";
    const HISTORY_MAX = 10;

    // Returns false if the extension context has been invalidated (e.g. after
    // a reload in dev mode) or if the storage permission is missing.
    // Calling any chrome API after context invalidation throws synchronously,
    // so we must guard every entry point.
    function storageAvailable() {
        try {
            return (
                typeof chrome !== "undefined" &&
                !!chrome.storage?.local &&
                !!chrome.runtime.id  // becomes undefined when context is invalidated
            );
        } catch (_) {
            return false;
        }
    }

    GEQ.saveToHistory = async function (latex) {
        if (!latex || !latex.trim()) return;
        if (!storageAvailable()) {
            console.warn("[GEQ] chrome.storage unavailable — add \"storage\" permission to manifest.json, or reload the Gmail tab after updating the extension.");
            return;
        }
        try {
            const data = await chrome.storage.local.get({ [HISTORY_KEY]: [] });
            const history = data[HISTORY_KEY].filter(item => item !== latex);
            history.unshift(latex);
            await chrome.storage.local.set({ [HISTORY_KEY]: history.slice(0, HISTORY_MAX) });
        } catch (err) {
            console.warn("[GEQ] saveToHistory threw — extension context likely invalidated. Reload the Gmail tab.", err.message);
        }
    };

    GEQ.clearHistory = async function () {
        if (!storageAvailable()) throw new Error("History storage is unavailable. Reload Gmail and try again.");
        try {
            await chrome.storage.local.remove(HISTORY_KEY);
        } catch {
            throw new Error("Could not clear recent equations. Reload Gmail and try again.");
        }
    };

    // callback receives ({ ok: bool, history: string[] })
    // ok=false means storage is unavailable (missing permission or invalidated context)
    GEQ.loadHistory = function (callback) {
        if (!storageAvailable()) {
            console.warn("[GEQ] chrome.storage unavailable — add \"storage\" permission to manifest.json, or reload the Gmail tab after updating the extension.");
            callback({ ok: false, history: [] });
            return;
        }
        try {
            chrome.storage.local.get({ [HISTORY_KEY]: [] }, (data) => {
                if (chrome.runtime.lastError) {
                    console.warn("[GEQ] loadHistory error:", chrome.runtime.lastError.message);
                    callback({ ok: false, history: [] });
                    return;
                }
                callback({ ok: true, history: data[HISTORY_KEY] || [] });
            });
        } catch (err) {
            console.warn("[GEQ] loadHistory threw — extension context likely invalidated. Reload the Gmail tab.", err.message);
            callback({ ok: false, history: [] });
        }
    };

    function checkTarget(body, range) {
        if (!body?.isConnected || !body.isContentEditable ||
            (range && !body.contains(range.commonAncestorContainer))) {
            throw new Error("The draft or cursor changed. Copy your equation, then reopen the editor in the intended draft.");
        }
    }

    function restoreCursor(body, savedRange) {
        body.focus();
        checkTarget(body, savedRange);
        const range = savedRange ? savedRange.cloneRange() : document.createRange();
        if (!savedRange) {
            range.selectNodeContents(body);
            range.collapse(false);
        }
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        return range;
    }

    function sizeImage(img, size) {
        img.style.height = size + "px";
        img.style.width = "auto";
        img.style.verticalAlign = "middle";
    }

    // Only preparation can safely fall back. Even a cancelled paste event may
    // mean that Gmail handled the file and will insert it asynchronously.
    function preparePaste(blob) {
        try {
            const dt = new DataTransfer();
            dt.items.add(new File([blob], "equation.png", { type: "image/png" }));
            const event = new ClipboardEvent("paste", {
                clipboardData: dt, bubbles: true, cancelable: true,
            });
            return event.clipboardData?.files.length === 1 ? event : null;
        } catch {
            return null;
        }
    }

    // A live Range can collapse to the start of a line when Gmail replaces
    // its wrapper. Snapshot the logical position before dispatch instead.
    function position(body, node, offset) {
        const prefix = document.createRange();
        prefix.setStart(body, 0);
        prefix.setEnd(node, offset);
        const text = prefix.toString().replace(/[\u200b\ufeff]/g, "").replace(/\u00a0/g, " ");
        let breaks = 0;
        for (const separator of body.querySelectorAll("br, hr")) {
            if (!prefix.intersectsNode(separator)) break;
            breaks++;
        }
        return { text, breaks };
    }

    function nearInsertion(img, body, anchor) {
        if (!body.contains(img) || img.closest('.gmail_signature, .gmail_quote, [data-smartmail="gmail_signature"]')) {
            return false;
        }
        const at = position(body, img, 0);
        if (at.text !== anchor.text) return false;
        return at.breaks === anchor.breaks ||
            (anchor.placeholder && !body.contains(anchor.placeholder) && at.breaks === 0);
    }

    function namedEquation(img) {
        return img.alt === "equation.png" || img.title === "equation.png";
    }

    function genericLabel(label) {
        return !label || /^(?:inline |pasted )?image(?:[ -]?\d+| \(\d+\))?(?:\.png)?$/i.test(label.trim());
    }

    // Compare only already-loaded local images. Never fetch a draft image
    // or trust an arbitrary upload just because it has the same dimensions.
    function samePixels(img, original) {
        const canvas = document.createElement("canvas");
        canvas.width = original.naturalWidth;
        canvas.height = original.naturalHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return false;
        const pixels = source => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(source, 0, 0);
            return new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
        };
        try {
            const expected = pixels(original);
            const actual = pixels(img);
            for (let i = 0; i < expected.length; i++) {
                if (expected[i] !== actual[i]) return false;
            }
            return true;
        } catch {
            return false;
        } finally {
            canvas.width = 0;
        }
    }

    const UNCONFIRMED = "Could not confirm the paste. Check your draft and retry only if the equation is missing.";

    async function simulatePasteImage(body, event, range, size, rendered) {
        const existing = new Set(body.querySelectorAll("img"));
        const anchor = position(body, range.startContainer, range.startOffset);
        // With no saved caret, the end of an empty editor can sit after its
        // only <br>. Gmail may consume that placeholder during paste.
        if (!anchor.text && anchor.breaks === 1 && !existing.size && !body.textContent.trim() &&
            body.querySelectorAll("br, hr").length === 1) {
            anchor.placeholder = body.querySelector("br");
        }
        const added = new Set();
        const original = new Image();
        let observer, timer, onLoad, loading;
        try {
            await new Promise((resolve, reject) => {
                function matchesUpload(img) {
                    if (img.naturalWidth !== rendered.width || img.naturalHeight !== rendered.height) return false;
                    const src = img.currentSrc || img.src;
                    if (/^(?:blob:|data:image\/png[;,])/i.test(src)) {
                        // Decode lazily. The load callback rechecks the live
                        // candidate set in case Gmail replaced the upload.
                        if (!original.src) {
                            original.onload = () => confirm([]);
                            original.src = URL.createObjectURL(rendered.blob);
                        }
                        return original.naturalWidth > 0 && samePixels(img, original);
                    }
                    // Uploaded Gmail attachments may be cross-origin. Require
                    // an inline attachment URL and no conflicting filename.
                    return /^(?:cid:|https:\/\/mail\.google\.com\/mail\/.*[?&]view=(?:att|fimg)(?:&|$))/i.test(src);
                }

                function confirm(records) {
                    try {
                        checkTarget(body);
                        for (const record of records) {
                            for (const node of record.addedNodes) {
                                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                                if (node.matches("img")) added.add(node);
                                node.querySelectorAll("img").forEach(img => added.add(img));
                            }
                        }
                        const nearby = Array.from(added).filter(img =>
                            !existing.has(img) && nearInsertion(img, body, anchor)
                        );
                        const named = nearby.filter(namedEquation);
                        loading = null;
                        let img = named.length === 1 ? named[0] : null;
                        if (!img) {
                            if (nearby.length !== 1) return;
                            img = nearby[0];
                            if (!genericLabel(img.alt) || !genericLabel(img.title)) return;
                            if (!img.naturalWidth) loading = img;
                            if (!matchesUpload(img)) return;
                        }
                        sizeImage(img, size);
                        resolve();
                    } catch {
                        reject(new Error(UNCONFIRMED));
                    }
                }
                observer = new MutationObserver(confirm);
                onLoad = e => { if (added.has(e.target)) confirm([]); };
                body.addEventListener("load", onLoad, true);
                // Some uploads set the image source after inserting a wrapper.
                observer.observe(body, {
                    childList: true, subtree: true, characterData: true, attributeFilter: ["src", "alt", "title"],
                });
                const expire = () => reject(new Error(UNCONFIRMED));
                timer = setTimeout(() => {
                    // Allow one bounded grace period only for an actual
                    // pending upload at the cursor. Never dispatch again.
                    if (loading && body.contains(loading)) timer = setTimeout(expire, 5000);
                    else expire();
                }, 3000);
                try {
                    body.dispatchEvent(event);
                } catch {
                    reject(new Error(UNCONFIRMED));
                }
            });
        } finally {
            original.onload = null;
            if (original.src) URL.revokeObjectURL(original.src);
            observer?.disconnect();
            body.removeEventListener("load", onLoad, true);
            clearTimeout(timer);
        }
    }

    async function fallbackInsert(body, savedRange, blob, size) {
        const src = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reader.onabort = () => reject(new Error("Could not read the equation image. Please retry."));
            reader.readAsDataURL(blob);
        });

        // Selection may have moved to another draft during the asynchronous read.
        const range = restoreCursor(body, savedRange);
        const img = document.createElement("img");
        img.src = src;
        img.alt = "equation.png";
        sizeImage(img, size);
        range.deleteContents();
        range.insertNode(img);
        range.setStartAfter(img);
        range.collapse(true);
    }

    GEQ.doInsert = async function (latex, composeBody, savedRange, size) {
        checkTarget(composeBody, savedRange);
        const rendered = await GEQ.renderPng(latex);
        checkTarget(composeBody, savedRange);

        const event = preparePaste(rendered.blob);
        if (event) {
            const range = restoreCursor(composeBody, savedRange);
            await simulatePasteImage(composeBody, event, range, size, rendered);
        } else {
            await fallbackInsert(composeBody, savedRange, rendered.blob, size);
        }

        composeBody.dispatchEvent(new Event("input", { bubbles: true }));
        // Finish the best-effort write before a newly opened dialog reads Recent.
        await GEQ.saveToHistory(latex);
    };
})();
