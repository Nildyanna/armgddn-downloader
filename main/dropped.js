'use strict';
// A connection that is cut half way through an answer ends the response with 'close' but never with 'end', and Node tells the request nothing.
// Code that only waited for 'end' waited for ever: a download stayed on "getting a fresh link", an update check never came back (Dec 27 2026).
// Every https.request that reads a body calls this; fail is called at most once by the caller's own promise.
function whenDropped(res, fail) {
  res.on('close', () => { if (!res.complete) fail(Object.assign(new Error('The connection dropped before the answer was complete.'), { code: 'ECONNRESET' })); });
}
// Gives up on a request that gets no data for ms.
function giveUpAfter(req, ms) {
  req.setTimeout(ms, () => { try { req.destroy(Object.assign(new Error('The site took too long to answer (timed out).'), { code: 'ETIMEDOUT' })); } catch (e) { } });
}
module.exports = { whenDropped, giveUpAfter };
