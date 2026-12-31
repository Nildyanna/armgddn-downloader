# Change: Add controller support to the ARMGDDN App

## Why
A member building a TV-style gaming hub asked to use the App with only a controller. Today that needs Steam Input acting as a mouse.
Cards can already be focused from the keyboard and Escape closes most windows, but there is no way to move up, down, left or right between things.

## What Changes
- Move around the whole App with the D-pad or left stick, with a clear ring on the selected item.
- A opens or presses, B goes back or closes, X is quick search, Y is My List, LB/RB change section, the right stick scrolls, Menu opens Downloads.
- An on-screen keyboard for text boxes, and controller-friendly handling of drop-down lists and sliders.
- A bar of button hints that shows only while a controller is in use. Moving the mouse or typing hides it.
- In the five looks, the left stick moves a pointer, so each works without being redrawn.
- A Settings switch, "Use a controller", on by default.

- Admin pages work with the controller too.
- `armgddn://game?name=<title>` lets another program open a game's page. The member still presses Download.

Not included: silent installs, installer screens, and other programs starting downloads by themselves.

## Impact
- Affected specs: desktop-ui, deep-link-and-manifest
- Affected code: new `renderer/native/gamepad.mjs`, `gamepadNav.mjs`, `native/padLook.js`; `app.mjs`, `native.css`, `native/bridge.js`, preload, settings, translations
- Needs a new App version
