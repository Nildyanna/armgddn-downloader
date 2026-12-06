'use strict';
// My Games "Update available" after an update patch (Dec 6 2026): the update check only knows the folder the game was first downloaded
// as ("Game v100 -ARMGDDN"), so after a member downloaded "Game v100-200_Update_Patch" it still said Update available. An update whose
// installed version and newest version are exactly what a finished patch download goes from and to is dropped.

const PATCH_RE = /^(.*?)[\s_]+v?(\d[\d.]*(?:\([^)]*\))?)\s*-\s*v?(\d[\d.]*(?:\([^)]*\))?)[\s_]+Update[\s_]+Patch\b/i;

function patchFrom(name) {
  const m = String(name || '').match(PATCH_RE);
  return m ? { title: norm(m[1]), from: ver(m[2]), to: ver(m[3]) } : null;
}

// The version in a folder name: the Steam build ("v19260982") or a dotted one ("v1.2.6"); '' when there is none.
function folderVersion(name) {
  const s = String(name || '').replace(/_/g, ' ');
  const b = s.match(/\bv(\d{4,})\b/i);
  if (b) return b[1];
  const d = s.match(/\sv(?:er\.?\s*)?(\d+(?:\.\d+){1,4}(?:\([^)]*\))?)(?=\s|-|\+|$)/i);
  return d ? ver(d[1]) : '';
}

function ver(v) { return String(v || '').toLowerCase().replace(/^v/, '').replace(/\s+/g, ''); }
function norm(t) { return String(t || '').toLowerCase().replace(/[_\s]+/g, ' ').trim(); }
function titleOf(name) { return norm(String(name || '').replace(/_/g, ' ').replace(/\s+v(?:er\.?\s*)?\d.*$/i, '')); }

// updates: the site's answer ({ name, latestFolder, ... }); downloaded: the names of finished downloads on this PC.
function dropPatched(updates, downloaded) {
  const patches = (Array.isArray(downloaded) ? downloaded : []).map(patchFrom).filter(Boolean);
  if (!patches.length) return Array.isArray(updates) ? updates : [];
  return (Array.isArray(updates) ? updates : []).filter((u) => {
    const have = folderVersion(u && u.name);
    const newest = folderVersion(u && u.latestFolder);
    const title = titleOf(u && u.name);
    return !patches.some((p) => p.from === have && p.to === newest && (!p.title || !title || p.title === title));
  });
}

module.exports = { dropPatched, patchFrom, folderVersion };
