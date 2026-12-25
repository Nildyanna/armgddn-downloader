# Looks

A look is a whole new design for the App. It comes from the site, so adding or changing one needs no App update.

## How it is kept safe
- **Closed frame.** A look runs in `<iframe sandbox="allow-scripts">` at `armgddn-look://<id>/`, with a policy that blocks every address. It has no `nativeAPI`, storage, files or internet (`native/looks.js` FRAME_CSP).
- **One message line.** `renderer/native/lookFrame.mjs` hands it a MessagePort. Every request goes through `parseRequest` in `lookHost.mjs`; anything else is dropped. Requests that change something (download, My List, pause, cancel, leaving the look) count only straight after a click or key press.
- **The App does the work** with the same functions its own buttons use, so notices, limits and permissions are the same. A look names a title by a short key and is never given an address or a path.
- **Signed.** The App accepts only packages signed with the looks key, never older than one it has had. The public half is in `native/looks.js`.

## The key
`~/.config/armgddn-looks/key.pem` on the machine that makes looks. It must never go in git or on the website. If it is lost, new looks need an App update with a new public key, so keep a copy somewhere safe.

## Making one
1. `tools/looks/<id>/`: `look.json` (id, name, n), `index.html`, `look.css`, `look.js`. Fonts: `url(font:<file in renderer/native/fonts>)`.
2. Raise `n` for every change; the App ignores an older or equal one.
3. `node tools/looks/make.js <id>` writes `dist-looks/<id>.json`. Put it in the site's `rclone-data/app-looks/`.
4. `rclone-data/app-looks/levels.json`: `{ "<id>": "off" | "owner" | "staff" | "everyone" }`. No restart needed.

## What the App sends
`hello` (lang, keep), then `place`, `titles`, `found`, `downloads`, `anim`, `covered`, each as `{ t, v }` when it changes; `cover { k, bmp }`, `facts { k, v }`, `shown { v }`, and `slow` when the look runs under 20 frames a second for 5 seconds (it should switch to something plainer).

## What a look may ask
See `CHECK` in `lookHost.mjs`. It must send `ready` within 10 seconds and `beat` at least every 12, or the App goes back to the normal design.

## Rules
Dark by default: `:root{color-scheme:dark}`, with light as the member's own choice (saved with `keep`). Text never stretches to the window's width; a wider window shows more. Check 1280, 1920, 3440 and 5120 pixels wide. Everything must also work with animations off, without 3D and from the keyboard.
