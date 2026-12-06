// "How the App works": an App-only Wiki page that answers the questions members ask Tulip most about the App itself
// (is it a torrent, do I share anything, do I need a VPN, why it no longer uses rclone). It is not part of the site's Wiki,
// so the Wiki sync (scripts/sync-app-wiki.js in the site repo) never overwrites it. Wording approved by George before release.
export const HOW_ID = 'app-how-it-works';

export const HOW_IT_WORKS = {
  id: HOW_ID,
  title: 'How the App works',
  html: [
    '<h3>Is it a torrent? Do I share anything?</h3>',
    '<p>No. The App downloads each file straight from the ARMGDDN download server over an encrypted connection, like a normal web download. It does not use torrents or peer-to-peer, and it never uploads or shares your files with anyone.</p>',
    '<h3>Do I need a VPN?</h3>',
    '<p>__VPN__</p>',
    '<h3>Why did ARMGDDN move from rclone to its own App?</h3>',
    '<p>The App\'s own downloader is faster and more reliable: it downloads several parts of a file at once, picks up where it stopped after a pause or a dropped connection, checks every file when it finishes and repairs only the damaged parts instead of the whole download.</p>',
    '<h3>Where do my games go?</h3>',
    '<p>Into the download folder you chose in Settings. After a download finishes, the App can extract it for you and shows the install steps on the download card.</p>'
  ].join('')
};

// The App-only page goes second, right after the Wiki's first page (which stays the page the Wiki opens on). Never doubled.
export function withHowItWorks(sections) {
  const list = Array.isArray(sections) ? sections.filter((s) => s && s.id !== HOW_ID) : [];
  return [...list.slice(0, 1), HOW_IT_WORKS, ...list.slice(1)];
}
