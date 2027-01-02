// Nothing in the App is meant to be dragged out of it, but pictures, links and selected text can be by default, and starting that drag crashed
// the whole App inside Electron (Sentry COMPANION-6V, 2027-01-01, StartDragging). So a drag never starts.
export const stopDrag = (e) => e.preventDefault();

export function installNoDrag(win) {
  win.addEventListener('dragstart', stopDrag, true);
}
