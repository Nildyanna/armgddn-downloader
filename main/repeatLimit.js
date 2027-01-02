'use strict';
// A game finished twice in 24 hours is not started a third time, except for staff (Jan 1 2027). The site says who that is; it is asked only
// when a download is about to be stopped. No answer within a few seconds, or any error, leaves the limit in place.
const { getJsonWithBearer } = require('./siteApi');
const { logToFile } = require('./log');

const WAIT_MS = 8000;
async function mayRepeat(token, ask = getJsonWithBearer, waitMs = WAIT_MS) {
  let timer = null;
  try {
    const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('no answer in time')), waitMs); });
    const r = await Promise.race([ask('https://www.armgddnbrowser.com/api/user-prefs', token), late]);
    return !!(r && r.statusCode === 200 && r.json && r.json.noRepeatLimit === true);
  } catch (e) {
    logToFile('[start-download] could not ask whether the repeat limit applies: ' + (e && e.message));
    return false;
  } finally { clearTimeout(timer); }
}
module.exports = { mayRepeat };
