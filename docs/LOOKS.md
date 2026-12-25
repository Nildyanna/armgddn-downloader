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

## Shared parts
`tools/looks/common/` holds what every look needs: the title page, search, list, downloads, translations, keyboard and the message line. A `look.js` that starts with `/*COMMON*/` is only the look's own stage, placed between `head.js` and `tail.js`; `look.css` puts its colours first, then `/*COMMON*/`, then its own rules. A stage provides `STAGE` and the `stage…` functions listed at the end of `endless-wall/look.js`. A change in the shared parts changes every look: raise `n` for each one you publish again.

A look with its own lettering sets `fam` in `look.js` (names on plain cards) and `--fam` in `look.css` (everything else). All shared names live in one block with the look's own, so a name used in `tail.js` cannot be used again.

Never read pixels back from a canvas the graphics card draws (`getImageData`): the page waits for the card. Breaker did, and waited up to half a second per cover.

## What the App sends
`hello` (lang, keep), then `place`, `titles`, `found`, `downloads`, `anim`, `covered`, each as `{ t, v }` when it changes; `cover { k, bmp }`, `facts { k, v }`, `shown { v }`, and `slow` when the look runs under 20 frames a second for 5 seconds (it should switch to something plainer).

## What a look may ask
See `CHECK` in `lookHost.mjs`. It must send `ready` within 10 seconds and `beat` at least every 12, or the App goes back to the normal design.

## Rules
Dark by default: `:root{color-scheme:dark}`, with light as the member's own choice (saved with `keep`). Text never stretches to the window's width; a wider window shows more. Check 1280, 1920, 3440 and 5120 pixels wide. Everything must also work with animations off, without 3D and from the keyboard.
