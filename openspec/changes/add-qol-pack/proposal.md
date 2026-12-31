# Change: Eight conveniences in the App (Dec 31 2026)

## Why
George asked for a round of quality-of-life improvements the App did not have, and approved all eight that were proposed.

## What Changes
- Keep the PC awake while downloads run; any speed limit; text size and full screen.
- My List kept with the member's account, and Download all.
- A Telegram message when a download finishes or fails, off by default.
- Recently viewed, remembered sorting, Copy link.

## Impact
- App: `main/stayAwake.js`, `main/tellMe.js`, `main/viewSize.js`, `main/textSizes.js`, `renderer/native/myListSync.mjs`, `renderer/native/app.mjs`.
- Site (goes live before the App release): `POST /api/my-list/sync`, `POST /api/my/download-notice`, `static/open-game.html`, table `user_my_list`.
- An App without the site part works as before: the list stays on the PC, and the Telegram test says it could not be sent.
