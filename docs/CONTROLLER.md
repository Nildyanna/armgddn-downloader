# Controller

`renderer/native/gamepad.mjs` (the screen), `gamepadNav.mjs` (the rules, no screen, tested), `native/padLook.js` (presses inside a look).

- Works with any controller Windows or Steam shows as a standard one. Off: Settings > "Use a controller".
- It moves between whatever buttons, cards and boxes are on the page, so a new page needs nothing. Two things to keep: something clickable must be a `button` or have `tabindex="0"` and answer Enter, and a new full-window layer must be added to `LAYERS`.
- It listens only while the App is in front. Holding A is one press.
- A look is a closed frame. The left stick moves a pointer, and the main process runs the press in the look's frame as a member's action. The page can send only what `clean()` lets through, and only a frame at `armgddn-look:` is touched. A look needs nothing for it.
- Not covered: the sign-in window, YouTube trailers (B closes them), Windows' own folder and save windows, and installers.

## Opening a game's page from another program

`armgddn://game?name=<title>` opens that game's page with Download selected. The member presses Download themselves: no link starts a download without the site's own one-time token. An unknown name opens a search for it.
