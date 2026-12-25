# Gmail Equation Inserter

Insert **LaTeX equations directly into Gmail emails** with a visual equation editor.

This Chrome extension adds a compact **∑** button to the Gmail compose action row. Hover over it to see **Insert equation**.

The extension includes an editable MathLive field, LaTeX input with a live preview, and a list of recent equations.

Detailed usage instructions are available inside the extension popup.

---

## Installation (Developer Mode)

1. Download or clone this repository.
2. Open Chrome and go to: ``chrome://extensions``
3. Enable **Developer Mode** (top right).
4. Click **Load unpacked**.
5. Select the extension folder.
6. Open **Gmail** and start composing an email.

---

## Usage

1. Open Gmail and click **Compose** (or reply to an email).
2. Click **∑** near the formatting or attachment controls in the same draft.
3. In **Visual**, type directly or choose a structure such as **Fraction**. Type in the first box, press **Tab** for the next empty box or **Shift+Tab** for the previous one, and use **→** to move out. Choose a symbol to insert it at the cursor. Use **LaTeX** to edit the source.
4. Choose **Insert Equation** to paste the image at the cursor, or **Copy PNG** to put the image on your clipboard and keep the editor open.

Visual and LaTeX edit the same equation. Switching tabs preserves your original LaTeX until you edit it in Visual. If Visual cannot load an expression, the editor returns to LaTeX with your input intact.

The size slider sets the image height in Gmail. Copy PNG uses the full rendered image. Copying leaves the draft and recent history unchanged. If Chrome blocks copying, check clipboard access for Gmail and retry. Insertion is still available.

Use **Tab** and **Shift+Tab** to move between controls and **Enter** or **Space** to activate a button. **Escape** closes the editor.

Inside the structure and symbol palettes, use **←** and **→** to move between buttons, or **Home** and **End** to jump to the first or last one. In smaller windows, scroll within each palette for more choices. Select part of an equation before choosing a structure to wrap it.

### Recent equations

Open **Recent** to reuse up to ten previously inserted equations. Each row shows which editor will open the equation. To load an equation in a particular mode, switch to **Visual** or **LaTeX** before opening **Recent**. Browsing the list keeps the current equation available for Copy PNG and Insert.

Choose **Clear recent equations** to delete the saved list for this Chrome profile. Your current equation, drafts and editor size stay intact. If storage is unavailable, reload Gmail and try again.

---

## How It Works

- **Visual** uses bundled MathLive to typeset the equation and preview all 18 structures locally. The palette contains 97 symbols across Greek, Operations, Relations, Arrows and Misc.
- **LaTeX** previews, **Recent** thumbnails, **Copy PNG** and **Insert Equation** use the same local PNG renderer. It embeds bundled fonts in an SVG, then draws the equation on a canvas at twice the measured size. Each Gmail tab reuses up to 32 PNGs in memory.
- Rendering works offline once the extension is loaded. Gmail still manages draft synchronization, attachments and sending. Unsupported commands, unfinished templates, inputs longer than 8,192 characters and oversized images may require editing before export.
- The extension pastes the image into the selected draft. If it cannot confirm the paste, check the draft before retrying to avoid a duplicate.

See [Privacy](PRIVACY.md) for local storage, rendering and clipboard behavior.

## Tests

Open [tests/phase2.html](tests/phase2.html) in Chrome to run the local regression tests.

For the unpacked extension tests, install `playwright-core` in a separate test directory, set `NODE_PATH` to that directory's `node_modules`, and run `npx playwright-core install chromium --no-shell` there. From this repository run `node tests/phase4.cjs`. The suite uses Chrome for Testing with a temporary profile, serves a synthetic Gmail fixture, blocks external HTTP requests and writes test PNGs to the browser clipboard.

Run `node tests/phase4.cjs --mathlive` for Visual editing, tab switching, layout checks and local PNG export tests. Set `GEQ_PREVIEW` to an existing directory to save the sample PNGs and editor screenshots.



