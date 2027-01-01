## Context
Screens run with the App's own rights (`nativeAPI`), unlike a look, which runs in a closed frame. So a bad or forged package could do more harm than a bad look, and the checks are stricter.

## Decisions
- **Own key.** Ed25519, separate from the looks key, with its own prefix in what is signed. The private half stays on the machine that makes packages, never in git or on the site.
- **Exact version.** The package names the App version it was made for. Screens and the code behind them never mix across versions.
- **Changed files only.** The package lists the files that differ, each with its hash. Only known file types under `renderer/native` are accepted; `index.html` (which holds the page's security policy), the preload and the vendored libraries can never be replaced.
- **Checked at every start**, and served from memory, so editing the saved copy on disk changes nothing.
- **Same page address.** The member's saved settings, My List and theme belong to the page's address. The files are therefore swapped underneath it instead of using a new address. This is proved first, on Windows, before anything else is built.
- **Starts safely.** A new package is marked "trying". If the page does not report ready within 15 seconds, or crashes, the built-in screens load and that package is never tried again on that PC.
- **Never interrupts.** A package is fetched in the background and used at the next start. Downloads are not touched.
- **Visible.** Settings shows "7.43.0, screens 3", and problem reports carry both numbers.

## Alternatives
- Loading the screens straight from the website: no offline use, and a break-in at the site would reach every App.
- Updating the code behind the screens too: much more risk, and a mistake there can break downloads or the updater itself.

## Risks
- Whoever holds the key can change every member's screens: the key is separate, and each package passes owner and staff first.
- A package could hide a fault that only shows later: the off switch takes effect at the next start.
