# Privacy in Gmail Equation Inserter

**Equations render on your device.** The extension uses the MathLive code and fonts included in this repository for Visual editing, LaTeX previews, Recent thumbnails and PNG export. It does not send formulas to CodeCogs or another rendering service. The extension has no analytics or developer-operated backend.

## What happens in Gmail

The extension runs on `https://mail.google.com/*`. It looks for compose controls and editable message bodies to place the **∑** button. When you open the editor, it identifies that draft and remembers your cursor position or selection.

- **While editing**, the equation is held in memory. The Visual editor and local renderer run in a bundled extension frame. The LaTeX field, preview and Recent list are part of the Gmail page, so scripts running on that page can access those elements.
- **On Insert Equation**, the extension pastes a PNG into the selected draft. To confirm the paste and resize the correct image, it temporarily compares text and line breaks before the cursor with the positions of new images. It may compare pixels from a local image with the rendered PNG. It does not save draft text or those comparison results to extension storage.
- **After insertion**, Gmail handles the draft, including any autosave, synchronization, image upload and delivery. An inserted PNG becomes part of the draft before you send it. The extension does not send email on your behalf.

## What stays in Chrome

| Data | Location and lifetime | How to clear it |
| --- | --- | --- |
| Up to 10 distinct LaTeX expressions from successful insertions, newest first | `chrome.storage.local` under `geq_history`, shared across Gmail accounts in the same Chrome profile | Open **Recent → Clear recent equations**. |
| Editor width and height | `chrome.storage.local` under `geq_modal_size`, retained between sessions | Resize the editor to replace the saved dimensions. |
| Up to 32 rendered PNGs and their formula keys, including previews you never inserted | In memory on each open Gmail page, reused across editor sessions | Reload or close each Gmail tab. |
| Current equation and editor state | In the open editor | Close the editor to discard the current edit. A rendered preview may remain in the page cache. |

The extension saves these settings locally without using Chrome sync storage. **Clear recent equations** removes only the saved history. It leaves the current edit, editor dimensions, page caches, clipboard, drafts and sent messages intact. If you share a Chrome profile, other people using that profile can open Recent.

## Clipboard and external links

- **Copy PNG** writes an image to the system clipboard when you choose it and Chrome allows the write. It replaces the previous clipboard contents. It does not read the clipboard, insert into Gmail or save a Recent entry.
- **Insert Equation** uses a simulated paste event with the rendered file, or a direct image insertion if the event cannot be prepared. It does not need to read or replace the system clipboard.
- Ordinary copy, cut and paste commands inside an editor operate on your selection or clipboard as requested. Clipboard history and synchronization depend on your device settings.
- The popup’s **LaTeX Guide** opens Overleaf in a new tab when you follow the link. The link contains no formula or draft data.

## Permissions

The [manifest](manifest.json) declares Gmail site access to load the compose integration and `storage` for the history and editor dimensions. It also declares `activeTab`, although the current implementation uses the Gmail content script and makes no calls to `chrome.tabs` or `chrome.scripting`. The extension requests no Gmail API credentials.

[Back to the README](README.md)
