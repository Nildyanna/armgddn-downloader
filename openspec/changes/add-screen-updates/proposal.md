# Change: Screen and text updates from the site, without an App release (Jan 1 2027)

## Why
About half of the App's recent changes touched only its screens and wording, yet they had to wait for a release and an install by every member. Of the last 30 releases, 6 changed nothing else and would not have been needed. The looks already arrive from the site. George asked for the same for the App's own screens.

## What Changes
- The App can take a signed package of changed screen files (`renderer/native`: pages, styles, translations) from the site and show those instead of the built-in ones.
- A package is made for one exact App version. A new App release always starts from its own built-in screens.
- A package that is not signed by us, is older than one already used, or does not start properly is not used; the built-in screens come back by themselves.
- Each package goes to the owner first, then staff, then everyone, and can be switched off at once from the site.
- Downloads, unpacking, sign-in, the updater and everything else outside the screens still need a release. Tulip and Daisy are not part of this.

## Impact
- Specs: update-system
- App: new `native/screens.js`, `native/bridge.js`, `main.js`, `tools/screens.sh`; needs one normal release.
- Site: `GET /api/app-screens`, files in `rclone-data/app-screens/` (live before that release).
- An App without the site part, or offline, works as before.
