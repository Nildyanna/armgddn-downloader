// Self-help instead of "Send this problem to staff" (DMP via George, Dec 6 2026: a report button tells the member our side is broken, when it is
// almost always something they can fix themselves). Each problem gets a short list of what to try; the report to staff stays only as a small
// last-resort link under the list ("I tried all of these"). Report #5 (Dec 5) found a real App bug, so the way to staff is not removed.
// Pure, so test/selfHelp.test.js checks the wording rules: never "re-download", never "run as administrator".

// The download stopped because the connection dropped (sleep, Wi-Fi, router): the App's own error text for it (downloadControl.js).
const STALLED_RE = /stalled|stopped answering|could not be resumed|no data from the server|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|network/i;

export const SELF_HELP = {
  // Some parts failed the App's check, so it did not extract them. The App has already repaired what it could by itself (pieceRepairRun.js runs
  // at the end of every download); what is left is most often the PC changing files after saving them (report #4).
  damaged: {
    title: 'Some parts did not pass the check, even after the App repaired them. Try these first:',
    tips: [
      'Press Check files to check them again. If they pass now, press Try extracting again.',
      'Make sure the drive has enough free space for the extracted game.',
      'Parts that keep failing usually mean this PC\'s memory or drive is changing files after saving them. Close other heavy programs and try again.',
    ],
  },
  // 7-Zip started but did not finish.
  extractFailed: {
    title: 'Extracting did not finish. Try these first:',
    tips: [
      'Make sure the drive has enough free space for the extracted game, then press Try extracting again.',
      'Extracting by hand? Use 7-Zip: right-click the first part, choose Extract Here, and use a short folder such as D:\\Games.',
    ],
  },
  // The member answered No to "Did it install OK?".
  notInstalled: {
    title: 'Most install problems are fixed by one of these:',
    tips: [
      'Free up space on C:. Setup unpacks temporary files there even when you install the game on another drive.',
      'Install the redistributables: type /redists in the ARMGDDN chat.',
      'If setup offers to verify the files, skip it.',
      'Install to a short folder such as D:\\Games.',
    ],
  },
  // The download itself stopped because the connection dropped.
  stalled: {
    title: 'Your connection dropped. This is almost always fixed by:',
    tips: [
      'Press Retry. The App carries on where it stopped.',
      'Downloading overnight? Stop the PC from going to sleep (Windows Settings > System > Power).',
    ],
  },
  // Any other failed download.
  failed: {
    title: 'Try these first:',
    tips: [
      'Press Retry. The App carries on where it stopped.',
      'Make sure the download drive has enough free space.',
    ],
  },
};

export const LAST_RESORT = 'I tried all of these. Send it to staff';

// Which list a failed (not finished) download gets.
export function failedHelpKind(d) {
  return STALLED_RE.test(String((d && d.error) || '')) ? 'stalled' : 'failed';
}

export function selfHelp(kind) {
  return SELF_HELP[kind] || null;
}
