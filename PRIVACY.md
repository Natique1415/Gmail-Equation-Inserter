# Privacy

Gmail Equation Inserter runs on Gmail pages. It looks for compose controls and uses the cursor position in the selected draft to insert the equation.

## Rendering

The extension uses bundled MathLive code and fonts to render **Visual**, **LaTeX** previews, **Recent** thumbnails and PNGs for **Copy PNG** and **Insert Equation** on your device. It does not send formulas to an external rendering service. If rendering fails, the editor displays an error and keeps your input.

Gmail handles the draft and any images you insert. The popup's LaTeX Guide opens an external site when you click it. The extension does not attach your formula to that link.

## Local data

- Chrome extension storage holds up to ten distinct recently inserted LaTeX expressions under `geq_history` and the editor dimensions under `geq_modal_size`. The list is shared across Gmail accounts in the same Chrome profile.
- **Recent → Clear recent equations** removes only `geq_history`. It leaves editor preferences, the current equation, existing emails, drafts and the clipboard unchanged.
- Each open Gmail page can cache up to 32 rendered PNGs in memory, including previews of equations you have not inserted. Clearing Recent leaves this cache in place. Reloading or closing the page drops it.

## Clipboard

**Copy PNG** writes the rendered image to your clipboard when you activate the button. It replaces the previous clipboard contents. The extension does not read the clipboard or add copied equations to Recent. Inserting an equation uses a simulated paste event with the rendered file and does not require clipboard access.
