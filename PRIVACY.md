# Privacy

Gmail Equation Inserter runs on Gmail pages. It looks for compose controls and uses the cursor position in the selected draft to insert the equation.

## Rendering

Typing and editing in **Visual** uses MathLive and fonts bundled with the extension. This step runs locally.

Switching to **LaTeX** or **Recent** can send the current formula to **latex.codecogs.com** in an image request URL before you click Insert. LaTeX previews update as you type and can include unfinished equations. Recent may also request thumbnails for saved formulas. **Copy PNG** and **Insert Equation** use CodeCogs for PNG rendering on all tabs unless the image is already cached. Avoid entering confidential material you do not want to share with CodeCogs.

The extension does not include your message body, recipients or subject in rendering requests. When you insert an image, Gmail handles the draft and its attachments.

## Local data

- Chrome extension storage holds up to ten distinct recently inserted LaTeX expressions under `geq_history` and the editor dimensions under `geq_modal_size`. The list is shared across Gmail accounts in the same Chrome profile.
- **Recent → Clear recent equations** removes only `geq_history`. It leaves editor preferences, the current equation, existing emails, drafts and the clipboard unchanged.
- Each open Gmail page can cache up to 32 rendered PNGs in memory. Reloading or closing that page drops the in-memory cache. Clearing Recent does not erase prior network requests or browser caches.

## Clipboard

**Copy PNG** writes the rendered image to your clipboard when you activate the button. It replaces the previous clipboard contents. The extension does not read the clipboard or add copied equations to Recent. Inserting an equation uses a simulated paste event with the rendered file and does not require clipboard access.
