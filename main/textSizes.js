'use strict';
// The text sizes there are, in percent (main/viewSize.js applies them, main/settings.js keeps them).
const SIZES = [80, 90, 100, 110, 125, 150, 175];
const normalize = (v) => (SIZES.includes(Number(v)) ? Number(v) : 100);
const step = (v, dir) => SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(normalize(v)) + dir))];
module.exports = { SIZES, normalize, step };
