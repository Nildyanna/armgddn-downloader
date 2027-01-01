# Screen updates

A change that only touches the App's screens (files in `renderer/native`: pages, texts, colours, translations) can reach members without an App release. The App fetches a signed package from the site in the background and uses it from its next start. Anything else (main process, preload, `index.html`, `native/`, `package.json`) still needs a release.

## Sending one

1. Commit and push the change to main. Every screen change since the last release goes along, so each package is complete by itself.
2. `node tools/screens.js check` says what would go out and runs all tests.
3. `node tools/screens.js send` does the same, then signs and sends it to the **owner** level.
4. Restart the App (it looks 20 seconds after a start and then every hour; the next start uses it). Settings > ARMGDDN App updates shows `v7.43.0, screens 1`.
5. `node tools/screens.js staff`, then `node tools/screens.js everyone`.

`node tools/screens.js off` switches them off for the current version: each App goes back to its built-in screens at the next start after it has looked. A problem is also fixed by sending a newer one. Numbers only go up; an App never takes an older one.

A release contains all the changes itself, and packages are tied to one App version, so nothing needs cleaning up.

## Safety

- Key: `~/.config/armgddn-screens/key.pem` on the machine that sends, made with `--new-key`. Never in git or on the website. It is not the looks key: these files run with the App's own rights. If it is lost, sending needs an App release with a new public key in `native/screens.js`, so keep a copy somewhere safe.
- The App checks the signature, its own version, the number and every file name when a package arrives and again at every start. `index.html` holds the page's security policy and can never be replaced.
- The page has to report that it started, within 15 seconds of loading (25 to load). If it does not, or its process dies, or a page breaks later, the built-in screens come back at once and that number is never used again on that PC. Two starts in a row that end without a report count as well.
- The files are put underneath the same page address, so settings and lists saved in the page stay. The built App's own start-up test (`main/smokeTest.js`, every release, all three systems) checks this, and that sounds and videos still play.
- Log lines start with `[Screens]`. Problem reports and support logs name the number after the system: `win32 10.0 x64, screens 3`.

Site side: `GET /api/app-screens/:version` and `/:version/:n`, files and `levels.json` in `rclone-data/app-screens/`.
