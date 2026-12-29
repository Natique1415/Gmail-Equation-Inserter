# Gmail Equation Inserter

Build an equation in a Gmail draft and insert it at the cursor as a PNG. Choose a structure and fill in the boxes, or type LaTeX directly. The Chrome extension renders the equation locally with bundled MathLive and fonts.

[Install](#install-in-chrome) · [Try a fraction](#try-a-fraction) · [Troubleshooting](#troubleshooting) · [Privacy](PRIVACY.md) · [Tests](#tests)

## Demo

[Watch the 36-second walkthrough with sound (MP4)](screenshots/insert-fraction.mp4)

Build the golden ratio with **Fraction** and **Square root**, check the LaTeX preview, then insert the PNG above a signature. The full video also shows how to reopen the formula from **Recent** and use **Copy PNG**.

![15-second preview showing the golden ratio built in Visual, previewed at 40 px and inserted above a signature.](screenshots/insert-fraction.gif)

[Visual editor](screenshots/visual.png) · [LaTeX preview](screenshots/latex.png) · [Inserted equation](screenshots/result.png) · [Recent](screenshots/recent.png)

The demo uses the unpacked extension in Chrome with a simulated compose window and a fictional recipient. No email was sent.

## Install in Chrome

1. Download the repository ZIP and extract it, or clone it with `git clone https://github.com/Natique1415/Gmail-Equation-Inserter.git`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains [manifest.json](manifest.json). No build or API key is required.
4. Open Gmail or reload any Gmail tabs that were already open. Start a new message or reply and look for **∑** near the formatting or attachment controls.

After updating the files, click **Reload** on the extension card in `chrome://extensions`, then refresh Gmail. The Chrome toolbar popup contains instructions. The equation editor opens from **∑** in the draft.

## Try a fraction

1. Click in the message body where the equation should appear, for example on a blank line above your signature. Click **∑** in that draft.
2. In **Visual**, choose **Fraction**, type `a+b`, press **Tab** and type `2`. Press **→** to continue outside the fraction.
3. Expand **Generated LaTeX** to inspect the source, or open **LaTeX** to edit it and see the PNG preview. You can also enter `\frac{a+b}{2}` directly without dollar signs.
4. Set **Insert height** to **40 px** to match the demo. Choose **Insert Equation** and check the draft before sending.

**Copy PNG** puts the full-resolution image on the clipboard and keeps the editor open. The height slider affects insertion only. Copying leaves the draft and Recent unchanged.

### Editing and reuse

- **Visual** offers 18 structures and 97 symbols. Select part of an expression before choosing a structure to wrap it. Fill every empty box before copying or inserting.
- **LaTeX** edits the same equation. Switching modes preserves your original source until you edit it in Visual. If Visual cannot load an expression, the editor returns to LaTeX with your text intact.
- **Recent** lists up to 10 distinct inserted formulas. Choose a row to reopen it in the last editor you used. Browsing the list leaves the current equation available for Copy PNG and Insert Equation. **Clear recent equations** removes only the saved list.

### Keyboard shortcuts

| Where | Keys | Action |
| --- | --- | --- |
| Mode tabs | ← / →, then Enter or Space | Browse modes, then open one |
| Structures and symbols | Arrow keys, Home, End | Move between choices or jump to either end |
| Palette buttons | Enter or Space | Insert the selected structure or symbol |
| Unfinished structure | Tab / Shift+Tab | Move to the next or previous empty box |
| Math field | → | Move out of a completed structure |
| Editor controls | Tab / Shift+Tab | Move forward or back between controls |
| Editor | Escape | Close and return focus to the draft’s ∑ button |

## Privacy

Previews, thumbnails and exports render on your device. Gmail handles the draft and images you insert. The extension stores the editor dimensions and up to 10 recently inserted formulas locally, **shared across Gmail accounts in the same Chrome profile**. Clearing Recent leaves the page’s in-memory preview cache intact.

Read the [privacy disclosure](PRIVACY.md) for draft access, clipboard use, permissions and how to clear local data.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| The ∑ button is missing or the editor looks outdated | Confirm the extension is enabled, reload it in `chrome://extensions`, then refresh Gmail and open a draft. |
| The editor cannot identify the draft | Click in the intended message body and use that draft’s ∑ button. |
| Copy PNG or Insert Equation is disabled | Fill empty boxes and check the LaTeX for unmatched braces or unsupported commands. If offered, choose **Retry preview** to keep your input. |
| The preview stops at a percent sign | In LaTeX, `%` begins a comment. Type `2\%2` to display a literal percent sign. |
| Chrome blocks copying | Check Gmail’s clipboard permission and keep the tab in focus. Insert Equation works independently of clipboard permission. |
| The editor cannot confirm a paste | **Check the draft before retrying.** If the PNG is already present, close the editor. Retry only if the image is missing. |
| Recent or local rendering is unavailable | Save any source you need, then reload the extension and the Gmail tab. |

## Limitations

- The output is a raster image. To revise an inserted equation, reopen its formula from Recent or re-enter it, then replace the old image. Include a text explanation if readers need an accessible alternative.
- MathLive supports a subset of LaTeX. PNG export accepts up to 8,192 source characters, 8,192 pixels per side and 8 million pixels total. Split large expressions if they exceed these limits.
- This extension targets desktop Gmail in Chrome. Changes to Gmail’s compose markup can affect button placement or paste detection. Local rendering works offline once loaded. Draft synchronization, image handling and delivery depend on Gmail and the recipient’s mail client.

## Architecture

| Component | Responsibility |
| --- | --- |
| [Manifest](manifest.json) and [content script](scripts/content.js) | Load on Gmail, attach the ∑ button to a compose row and capture the matching draft and selection. |
| [Modal](scripts/modal.js) and [validator](scripts/validator.js) | Keep one formula across modes, reject stale preview results and manage validation, controls and saved dimensions. |
| [Visual editor](editor/editor.js) and [palette data](scripts/data.js) | Run MathLive in an extension frame and pass edits and render requests through a dedicated message channel. |
| [Renderer](scripts/renderer.js) | Typeset with bundled fonts, embed the result in SVG and rasterize it on a canvas at twice the measured size. |
| [Inserter](scripts/inserter.js) | Reuse up to 32 rendered PNGs per page, copy or paste the image, confirm insertion and update Recent. An uncertain paste never triggers an automatic second insertion. |

## Tests

Open [tests/phase2.html](tests/phase2.html) in Chrome for local draft targeting, paste, cache and error recovery checks.

The unpacked extension tests require Node.js, `playwright-core` and Chrome for Testing. They launch a temporary profile, intercept the Gmail URL with synthetic content and block external HTTP requests during the tests. **The default suite writes test PNGs to the system clipboard.** Save any clipboard contents you need first.

From the repository root in PowerShell, install the test tools outside the extension folder.

```powershell
$tools = Join-Path $env:TEMP "geq-tests"
npm install --prefix $tools playwright-core
$env:NODE_PATH = Join-Path $tools "node_modules"
& "$env:NODE_PATH\.bin\playwright-core.cmd" install chromium --no-shell
```

Run the suites in the same PowerShell session.

```powershell
node tests/phase4.cjs
node tests/phase4.cjs --mathlive
node tests/phase4.cjs --accessibility
```

The default suite covers copy, insertion, history and the local regression checks. `--mathlive` exercises the structures, symbols, source round trips and PNG output. `--accessibility` checks keyboard navigation, focus, compact layouts, the popup and preview recovery. Set `GEQ_PREVIEW` to an existing directory to save sample images and screenshots.

## License

[MIT](LICENSE). The bundled [MathLive code](vendor/mathlive/LICENSE.txt) and [math fonts](vendor/mathlive/fonts/OFL.txt) include their own license notices.



