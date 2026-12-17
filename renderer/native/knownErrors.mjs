// Known install/launch errors with their fixes: the same list Tulip answers from (MTBot support_plus.KNOWN_ERRORS), so the App can name the real
// problem instead of the general tips (George, Dec 16 2026). The site keeps Tulip's current list (GET /api/known-errors, pushed by Tulip every
// six hours); BUILT_IN is the copy from this release, used when the site cannot be reached. Pure: test/knownErrors.test.js.
// Patterns were written for Python; the site drops any that JavaScript cannot compile, and matchKnownError skips any that still fail.

export const BUILT_IN = [
  {
    "key": "dll-126",
    "pattern": "\\bonlinefix(?:64)?\\.dll\\b|\\berror\\s*(?:code)?\\s*:?\\s*126\\b|\\b126\\s+error\\b",
    "flags": "i",
    "answer": "Error 126 means Windows couldn't load a DLL the game needs. Usually your antivirus removed it (often OnlineFix64.dll). Don't turn the antivirus off: restore the file from Windows Security > Virus & threat protection > Protection history (or your antivirus quarantine), then add the game's folder as an exclusion. If it can't be restored, add the exclusion first and extract the archive again with 7-Zip 'Extract Here'. If the file is there and 126 stays, type /redists for our all-in-one installer, run it and restart your PC.",
    "action": ""
  },
  {
    "key": "unarc",
    "pattern": "\\b(?:unarc(?:\\.dll)?|isdone(?:\\.dll)?|isarc(?:\\.dll)?)\\b|archive header is corrupt|\\bdecomp\\w*\\W+(?:\\w+\\W+)?(?:fail|error)|\\b(?:error|fail\\w*)\\b.{0,40}?\\bdecomp\\w*",
    "flags": "is",
    "answer": "Your download is fine; the installer failed because Data.bin in the game folder was only partly unpacked. Update the ARMGDDN App to 7.27.5 or newer (Settings > Updates > Check for updates). Then open the game folder, delete Data.bin only (keep the .7z files), and press Try extracting again on the game's card. Leave the App open and the PC awake until it finishes, then run the setup. If it still fails, make sure C: has plenty of free space, and add the game's folder to your antivirus exclusions.",
    "action": "extract-again"
  },
  {
    "key": "data-bin",
    "pattern": "data\\.bin\\W.{0,60}?(?:isn'?t (?:an )?archive|is not (?:an )?archive|signature not found|archive is corrupt)",
    "flags": "is",
    "answer": "Your download is fine; the installer failed because Data.bin in the game folder was only partly unpacked. Update the ARMGDDN App to 7.27.5 or newer (Settings > Updates > Check for updates). Then open the game folder, delete Data.bin only (keep the .7z files), and press Try extracting again on the game's card. Leave the App open and the PC awake until it finishes, then run the setup. If it still fails, make sure C: has plenty of free space, and add the game's folder to your antivirus exclusions.",
    "action": "extract-again"
  },
  {
    "key": "0xc000007b",
    "pattern": "\\b0x[cC]000007[bB]\\b",
    "flags": "",
    "answer": "Error 0xc000007b means a Visual C++ or DirectX runtime is missing or broken. Type /redists for our all-in-one installer, run it, restart your PC and try again.",
    "action": ""
  },
  {
    "key": "vc-dll",
    "pattern": "\\b(?:vcruntime\\d+(?:_\\d)?|msvcp\\d+(?:_\\w+)?|msvcr\\d+|vcomp\\d+|concrt\\d+)\\.dll\\b",
    "flags": "i",
    "answer": "That DLL is part of the Microsoft Visual C++ runtimes. Type /redists for our all-in-one installer, run it, restart your PC and try again.",
    "action": ""
  },
  {
    "key": "dx-dll",
    "pattern": "\\b(?:d3dx9_\\d+|d3dx10_\\d+|d3dx11_\\d+|d3dcompiler_\\d+|xinput1_\\d|x3daudio1_\\d|xaudio2_\\d|xapofx1_\\d)\\.dll\\b",
    "flags": "i",
    "answer": "That DLL is part of DirectX. Type /redists for our all-in-one installer (it includes DirectX), run it, restart your PC and try again.",
    "action": ""
  },
  {
    "key": "gpu-removed",
    "pattern": "-?\\b2005270(?:523|522|521)\\b|\\b(?:0x)?887a000[567]\\b|DXGI_ERROR_DEVICE_(?:REMOVED|HUNG|RESET)|\\bgpu device (?:was )?removed\\b",
    "flags": "i",
    "answer": "That code means your graphics driver crashed while the game was loading (Windows calls it \"GPU device removed\"). It's usually not the game files. Update your graphics driver to the newest one from NVIDIA or AMD. If your graphics card is overclocked (MSI Afterburner etc.), set it back to default. Close overlays before launching: Discord, Steam overlay, Afterburner/RivaTuner. For GTA VI on an AMD card, start it with Play GTA6 (AMD).cmd in the Larp folder. If it still crashes, say which graphics card you have and how much RAM: heavy games often crash at loading on cards with less than 8 GB of video memory, and Intel graphics can't run GTA VI.",
    "action": ""
  },
  {
    "key": "disk-full",
    "pattern": "\\bENOSPC\\b|no space left on (?:the )?device|\\b(?:you'?re|i'?m|it'?s|ran|run(?:ning)?)\\s+out of (?:disk |drive )?space|not enough (?:disk |drive )?space (?:on|left)\\b|\\bdisk (?:is )?full\\b",
    "flags": "i",
    "answer": "The drive you're downloading to ran out of space. Free up space on that drive, or choose a drive with more free space as the download folder in Settings, then press Retry on the download. What you've already downloaded is kept. Keep some free space on C: too, because the game's setup unpacks its temporary files there.",
    "action": ""
  }
];

// The list to use: the site's when it gave a usable one, else BUILT_IN.
export function knownErrorList(fromSite) {
  const l = fromSite && Array.isArray(fromSite.errors) ? fromSite.errors : null;
  return l && l.length ? l : BUILT_IN;
}

// The first entry whose pattern matches what the member wrote, or null (the same order Tulip uses). Short texts never match: "no" or "error"
// alone says nothing.
export function matchKnownError(text, list) {
  const t = String(text || '').trim();
  if (t.length < 3) return null;
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || !e.pattern || !e.answer) continue;
    try { if (new RegExp(e.pattern, String(e.flags || 'i').replace(/[^is]/g, '')).test(t)) return e; } catch (err) { /* skipped */ }
  }
  return null;
}
