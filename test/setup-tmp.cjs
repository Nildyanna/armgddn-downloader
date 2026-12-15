// Every test run gets its own scratch folder, removed when the run ends (2026-12-15: tests that never cleaned up left
// 13,000 folders, 7 GB, in the site server's 16 GB RAM-backed /tmp, and the nightly site backup failed for lack of room).
// Loaded with node --require (see "test" in package.json); os.tmpdir() reads TMPDIR, so mkdtemp(os.tmpdir()) lands here.
const fs = require('fs');
const os = require('os');
const path = require('path');
if (!process.env.ARMGDDN_TEST_TMP_OWNER) {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'armgddn-app-tests-'));
    process.env.TMPDIR = base;
    process.env.ARMGDDN_TEST_TMP_OWNER = String(process.pid);
    process.on('exit', () => { try { fs.rmSync(base, { recursive: true, force: true }); } catch (e) { /* best effort */ } });
}
