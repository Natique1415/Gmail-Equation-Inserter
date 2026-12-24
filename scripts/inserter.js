/* ============================================================
   Gmail Equation Inserter — inserter.js
   Handles equation rendering + Gmail insertion
   ============================================================ */

(function () {
    "use strict";

    window.GEQ = window.GEQ || {};

    const CODECOGS_SVG = "https://latex.codecogs.com/svg.image?";
    const CODECOGS_PNG = "https://latex.codecogs.com/png.image?";

    // Map iteration follows insertion order. The first key is least recently used.
    const BLOB_CACHE_LIMIT = 32;
    const blobCache = new Map();

    /* ------------------------------------------------------------
       SVG URL (used for previews in modal)
       ------------------------------------------------------------ */
    GEQ.buildSvgUrl = function (latex) {
        return (
            CODECOGS_SVG +
            encodeURIComponent("\\bg{white}\\color{black}" + latex)
        );
    };

    /* ------------------------------------------------------------
       PNG URL (used for insertion)
       ------------------------------------------------------------ */
    function buildPngUrl(latex) {
        return (
            CODECOGS_PNG +
            encodeURIComponent("\\dpi{150}\\bg{white}\\color{black}" + latex)
        );
    }

    /* ------------------------------------------------------------
       Render LaTeX → Blob  (cached + timeout)
       ------------------------------------------------------------ */
    async function renderPng(latex) {
        if (blobCache.has(latex)) {
            const cached = blobCache.get(latex);
            blobCache.delete(latex);
            blobCache.set(latex, cached);
            return cached;
        }

        const url = buildPngUrl(latex);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10_000);

        let resp, blob;
        try {
            resp = await fetch(url, { signal: controller.signal });
            if (resp.ok) blob = await resp.blob();
        } catch (err) {
            if (err.name === "AbortError") {
                throw new Error("Render timed out — CodeCogs is slow. Try again in a moment.");
            }
            throw new Error("Network error — check your connection and try again.");
        } finally {
            clearTimeout(timeoutId);
        }

        if (!resp.ok) {
            throw new Error(`CodeCogs returned ${resp.status}. Check your LaTeX syntax.`);
        }

        // An HTTP success can still contain an error page or a broken image.
        if (!blob.size || blob.type !== "image/png") {
            throw new Error("CodeCogs did not return a PNG. Check the equation and try again.");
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

    GEQ.copyPng = async function (latex) {
        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
            throw new Error("PNG copying is unavailable. Open Gmail in Chrome and try again.");
        }
        // Start the write within the click. Chrome can await the image while
        // rendering finishes, even if the user activation expires meanwhile.
        const png = renderPng(latex).then(rendered => rendered.blob);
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

    GEQ.saveToHistory = function (latex) {
        if (!latex || !latex.trim()) return;
        if (!storageAvailable()) {
            console.warn("[GEQ] chrome.storage unavailable — add \"storage\" permission to manifest.json, or reload the Gmail tab after updating the extension.");
            return;
        }
        try {
            chrome.storage.local.get({ [HISTORY_KEY]: [] }, (data) => {
                if (chrome.runtime.lastError) {
                    console.warn("[GEQ] saveToHistory error:", chrome.runtime.lastError.message);
                    return;
                }
                const history = data[HISTORY_KEY].filter((item) => item !== latex);
                history.unshift(latex);
                chrome.storage.local.set({ [HISTORY_KEY]: history.slice(0, HISTORY_MAX) });
            });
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

    function nearInsertion(img, body, anchor) {
        if (!body.contains(img) || img.closest('.gmail_signature, .gmail_quote, [data-smartmail="gmail_signature"]')) {
            return false;
        }
        // A live, collapsed range stays before inserted content even when a
        // text node is split. Treat adjacent images as competing candidates.
        if (anchor.comparePoint(img, 0) !== 1) return false;
        const gap = anchor.cloneRange();
        gap.setEndBefore(img);
        return !gap.toString() && !gap.cloneContents().querySelector("br, hr");
    }

    function findPastedImage(added, existing, body, anchor, rendered) {
        const nearby = Array.from(added).filter(img =>
            !existing.has(img) && nearInsertion(img, body, anchor)
        );
        const named = nearby.filter(img => img.alt === "equation.png" || img.title === "equation.png");
        if (named.length === 1) return named[0];

        // Gmail may omit the filename during upload. Only accept a single
        // inline upload whose original dimensions match our decoded PNG.
        if (nearby.length !== 1) return null;
        const [img] = nearby;
        if (img.alt || img.title || img.naturalWidth !== rendered.width ||
            img.naturalHeight !== rendered.height) return null;
        return /^(?:blob:|data:image\/png[;,]|cid:|https:\/\/mail\.google\.com\/mail\/.*[?&]view=att(?:&|$))/i.test(img.src) ? img : null;
    }

    const UNCONFIRMED = "Could not confirm the paste. Check your draft and retry only if the equation is missing.";

    async function simulatePasteImage(body, event, range, size, rendered) {
        const existing = new Set(body.querySelectorAll("img"));
        const anchor = range.cloneRange();
        anchor.collapse(true);
        const added = new Set();
        let observer, timer, onLoad;
        try {
            await new Promise((resolve, reject) => {
                function confirm(records) {
                    try {
                        checkTarget(body, anchor);
                        for (const record of records) {
                            for (const node of record.addedNodes) {
                                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                                if (node.matches("img")) added.add(node);
                                node.querySelectorAll("img").forEach(img => added.add(img));
                            }
                        }
                        const img = findPastedImage(added, existing, body, anchor, rendered);
                        if (!img) return;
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
                    childList: true, subtree: true, attributeFilter: ["src", "alt", "title"],
                });
                timer = setTimeout(() => reject(new Error(UNCONFIRMED)), 3000);
                try {
                    body.dispatchEvent(event);
                } catch {
                    reject(new Error(UNCONFIRMED));
                }
            });
        } finally {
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
        const rendered = await renderPng(latex);
        checkTarget(composeBody, savedRange);

        const event = preparePaste(rendered.blob);
        if (event) {
            const range = restoreCursor(composeBody, savedRange);
            await simulatePasteImage(composeBody, event, range, size, rendered);
        } else {
            await fallbackInsert(composeBody, savedRange, rendered.blob, size);
        }

        composeBody.dispatchEvent(new Event("input", { bubbles: true }));
        GEQ.saveToHistory(latex);
    };
})();
