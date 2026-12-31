# Design

- **Reading the controller:** the browser's Gamepad API in the App window, only while the App is in front, so it never reacts during a game. Polling stops when no controller is connected.
- **Pressing:** on the App's own pages, the same click or Enter a member makes. In a look, `sendInputEvent` never reaches the frame (tried), so the main process runs the press in that frame as a member's action; the page may ask only for a fixed list of keys and pointer moves.
- **Moving:** nearest visible item in the direction pressed, kept inside an open dialog. A pure function, so it is tested without a window.
- **Looks:** they run in a closed frame the App cannot see into, so they get a pointer instead of item-by-item movement. No look has to be published again.
- **Safety:** holding A never repeats, so one press can never start two downloads. Buttons held when the App comes to the front are ignored until released.

## Risks
- Steam Input may send mouse and keyboard as well as the controller, giving double presses. The Settings switch turns ours off; hints explain it.
- Only a real controller can prove the feel. Automated tests use a simulated one.
