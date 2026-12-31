# Looks

A look is a whole new design for the App. It comes from the site, so adding or changing one needs no App update.

## How it is kept safe
- **Closed frame.** A look runs in `<iframe sandbox="allow-scripts allow-pointer-lock">` at `armgddn-look://<id>/`, with a policy that blocks every address. It has no `nativeAPI`, storage, files or internet (`native/looks.js` FRAME_CSP). It may lock the mouse after a click (Breaker's paddle); Esc always frees it.
- **One message line.** `renderer/native/lookFrame.mjs` hands it a MessagePort. Every request goes through `parseRequest` in `lookHost.mjs`; anything else is dropped. Requests that change something (download, My List, pause, cancel, leaving the look) count only straight after a click or key press.
- **The App does the work** with the same functions its own buttons use, so notices, limits and permissions are the same. A look names a title by a short key and is never given an address or a path.
- **Signed.** The App accepts only packages signed with the looks key, never older than one it has had. The public half is in `native/looks.js`.

## The key
`~/.config/armgddn-looks/key.pem` on the machine that makes looks. It must never go in git or on the website. If it is lost, new looks need an App update with a new public key, so keep a copy somewhere safe.

## Making one
1. `tools/looks/<id>/`: `look.json` (id, name, n, theme), `index.html`, `look.css`, `look.js`. Fonts: `url(font:<file in renderer/native/fonts>)`.
2. Raise `n` for every change; the App ignores an older or equal one.
3. `node tools/looks/make.js <id>` writes `dist-looks/<id>.json`. Put it in the site's `rclone-data/app-looks/`.
4. `rclone-data/app-looks/levels.json`: `{ "<id>": "off" | "owner" | "staff" | "everyone" }`. No restart needed.

## Theme: the App's own pages
Settings, Requests, the Wiki and every other page a look does not draw wear the look's colours and lettering. `theme` in `look.json`: `font` and `head` (family names), `weight`, `headWeight`, `headStretch`, `radius`, `dark` and `light` (bg, panel, fg, dim, line, accent, onAccent as hex colours) and `fonts` (family, file, weight, optional stretch and unicode range). `make.js` puts the font files in; `cleanTheme` in `native/looks.js` lets only plain values through. From App 7.38.6; older Apps ignore it.
The bar above every page is the App's (`LookBar`): the App's pages, the look picker, Logout and "Normal design", and on App pages the look's sections as a second row. A look must offer every section, the filter (`#cat`) and "More options"; the shared code does that.

## Shared parts
`tools/looks/common/` holds what every look needs: the title page, search, list, downloads, translations, keyboard and the message line. A `look.js` that starts with `/*COMMON*/` is only the look's own stage, placed between `head.js` and `tail.js`; `look.css` puts its colours first, then `/*COMMON*/`, then its own rules. A stage provides `STAGE` and the `stage…` functions listed at the end of `endless-wall/look.js`. A change in the shared parts changes every look: raise `n` for each one you publish again.

A look with its own lettering sets `fam` in `look.js` (names on plain cards) and `--fam` in `look.css` (everything else). All shared names live in one block with the look's own, so a name used in `tail.js` cannot be used again.

Never read pixels back from a canvas the graphics card draws (`getImageData`): the page waits for the card. Breaker did, and waited up to half a second per cover.

## What the App sends
`hello` (lang, keep, v: 2 from App 7.38.6, v: 3 from App 7.38.8, v: 4 from the version after it: the mouse may be locked), then `place`, `titles`, `found`, `filters` (`{ all, list: [{ id, name, ks | rows }] }`: a section's categories as keys, or Home's trending, Game Radar and Hidden Gems as rows of their own; v 2 only), `downloads`, `anim`, `covered`, each as `{ t, v }` when it changes; `cover { k, bmp }`, `facts { k, v }`, `shown { v }`, and `slow` when the look runs under 20 frames a second for 5 seconds (it should switch to something plainer).

From App 7.41.0 a look can also ask for `copylink { k }` (offered when the facts say `link`: PC and PCVR games only), `downloadall` (My List; opens the App's own picker) and `speed { n }` (MB/s, 0 = no limit); all three need a click. `place` then carries `all` (titles in My List not downloaded yet) and `limit` (the speed limit, on Downloads only), Home's filter starts with `recent`, and a download has `again` (when it tries again by itself). There is no new `v`: a look shows each one only when its value is there, so it still works in an older App.

## What a look may ask
See `CHECK` in `lookHost.mjs`. It must send `ready` within 10 seconds and `beat` at least every 12, or the App goes back to the normal design.
From v 2 also `mode { light }` (the App's pages follow the look's light or dark) and `page` with home, library, mylist or downloads (the App's own version of that page, with batch, export and the rest).

## Rules
Dark by default: `:root{color-scheme:dark}`, with light as the member's own choice (saved with `keep`). Text never stretches to the window's width; a wider window shows more. Check 1280, 1920, 3440 and 5120 pixels wide. Everything must also work with animations off, without 3D and from the keyboard.
