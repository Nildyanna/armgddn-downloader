'use strict';
// Pieces of the in-app updater that can be tested without Electron: the PowerShell runner that installs the update after the
// app exits, the marker that says "an install is running", and the progress numbers for the download window.

const INSTALL_MARKER_MAX_AGE_MS = 5 * 60 * 1000;

function escapePsPath(p) {
  return "'" + String(p).replace(/'/g, "''") + "'";
}

// The script that finishes the update once the app is closed. It never shows a window (George, Dec 29 2026); the member saw "The ARMGDDN App will
// now restart" in the app just before. swap = { appDir, stageDir, oldDir, version }: the new files are already unpacked and checked (updateStage.js),
// so the folders are moved over, which takes a second or two. If a move fails everything goes back and the silent installer runs instead,
// as it does without a swap.
function buildRunner({ pid, filePath, appExe, wrapperLogPath, resultPath, silentArg, shouldRelaunch, shortcut, swap }) {
  const version = swap && /^\d+\.\d+\.\d+$/.test(String(swap.version || '')) ? String(swap.version) : '';
  return [
    '# ARMGDDN App update runner — auto-generated, do not edit',
    `$pid_to_wait = ${pid}`,
    `$installer = ${escapePsPath(filePath)}`,
    `$appExe = ${escapePsPath(appExe)}`,
    `$logPath = ${escapePsPath(wrapperLogPath)}`,
    `$resultPath = ${escapePsPath(resultPath)}`,
    `$silentArg = '${silentArg}'`,
    `$shouldRelaunch = $${shouldRelaunch ? 'true' : 'false'}`,
    `$shortcut = ${escapePsPath(shortcut || '')}`,
    `$appDir = ${escapePsPath((swap && swap.appDir) || '')}`,
    `$stageDir = ${escapePsPath((swap && swap.stageDir) || '')}`,
    `$oldDir = ${escapePsPath((swap && swap.oldDir) || '')}`,
    `$version = '${version}'`,
    '',
    'function Log($text) { Add-Content -LiteralPath $logPath -Value ("[{0}] {1}" -f (Get-Date -Format o), $text) }',
    'function Start-App {',
    '  if ($shortcut -and (Test-Path -LiteralPath $shortcut)) { Start-Process -FilePath $shortcut }',
    "  else { Start-Process -FilePath $appExe -ArgumentList '--updated' }",
    '}',
    'function Move-Entry($from, $to) {',
    '  # a rename on the same drive; tried again for a while because the app or an antivirus may hold a file for a moment',
    '  while ($true) {',
    '    try {',
    '      if ([System.IO.Directory]::Exists($from)) { [System.IO.Directory]::Move($from, $to) } else { [System.IO.File]::Move($from, $to) }',
    '      return',
    '    } catch { if ((Get-Date) -gt $script:giveUp) { throw }; Start-Sleep -Milliseconds 200 }',
    '  }',
    '}',
    'function Swap-Files {',
    '  $done = New-Object System.Collections.ArrayList',
    '  $script:giveUp = (Get-Date).AddSeconds(15)',
    '  try {',
    '    if (Test-Path -LiteralPath $oldDir) { Remove-Item -LiteralPath $oldDir -Recurse -Force -ErrorAction Stop }',
    '    [void][System.IO.Directory]::CreateDirectory($oldDir)',
    '    foreach ($e in @(Get-ChildItem -LiteralPath $stageDir -Force -ErrorAction Stop)) {',
    '      $target = Join-Path $appDir $e.Name',
    '      if (Test-Path -LiteralPath $target) { $kept = Join-Path $oldDir $e.Name; Move-Entry $target $kept; [void]$done.Add(@($kept, $target)) }',
    '      Move-Entry $e.FullName $target; [void]$done.Add(@($target, $e.FullName))',
    '    }',
    '    return $true',
    '  } catch {',
    '    Log "swap failed: $($_.Exception.Message)"',
    '    $script:giveUp = (Get-Date).AddSeconds(15)',
    '    for ($i = $done.Count - 1; $i -ge 0; $i--) { try { Move-Entry $done[$i][0] $done[$i][1] } catch { Log "could not put back $($done[$i][1]): $($_.Exception.Message)" } }',
    '    return $false',
    '  }',
    '}',
    '',
    'Log "runner start pid=$pid_to_wait"',
    'while (Get-Process -Id $pid_to_wait -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 200 }',
    "Log 'parent exited'",
    'Set-Content -LiteralPath $resultPath -Value (\'{"state":"installing"}\')',
    '$swapped = $false',
    'if ($stageDir -and (Test-Path -LiteralPath $stageDir)) { $swapped = Swap-Files }',
    'if ($swapped) {',
    '  Log "swapped in $version"',
    "  # Windows' list of installed programs shows the new version",
    '  try {',
    "    foreach ($k in @(Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall' -ErrorAction Stop)) {",
    "      $u = [string]$k.GetValue('UninstallString')",
    "      if ($version -and $u.StartsWith('\"' + $appDir + '\\', [System.StringComparison]::OrdinalIgnoreCase)) { Set-ItemProperty -LiteralPath $k.PSPath -Name DisplayVersion -Value $version }",
    '    }',
    '  } catch { Log "version not recorded: $($_.Exception.Message)" }',
    '  Set-Content -LiteralPath $resultPath -Value (\'{"state":"success","exitCode":0}\')',
    '  if ($shouldRelaunch) { Start-App }',
    '} else {',
    "  if ($stageDir) { Remove-Item -LiteralPath $stageDir -Recurse -Force -ErrorAction SilentlyContinue }",
    '  $proc = Start-Process -FilePath $installer -ArgumentList $silentArg -WindowStyle Hidden -PassThru',
    '  $handle = $proc.Handle   # without this ExitCode stays empty',
    '  $proc.WaitForExit()',
    '  $rc = $proc.ExitCode',
    '  Log "installer finished rc=$rc"',
    '  # RC=0: success. RC=2: NSIS UAC elevation — treat as success.',
    '  if ($rc -eq 0 -or $rc -eq 2) {',
    '    Set-Content -LiteralPath $resultPath -Value (\'{"state":"success","exitCode":0}\')',
    '    if ($shouldRelaunch) { Start-App }',
    '  } else {',
    '    Set-Content -LiteralPath $resultPath -Value (\'{"state":"failed","exitCode":\' + $rc + \'}\')',
    '    # nothing on the screen says what happened, so open the version that is still there: it shows the failure',
    '    if ($shouldRelaunch -and (Test-Path -LiteralPath $appExe)) { Start-App }',
    '  }',
    '}',
    'if ($oldDir) { Remove-Item -LiteralPath $oldDir, $stageDir -Recurse -Force -ErrorAction SilentlyContinue }',
    'Remove-Item -LiteralPath $installer -Force -ErrorAction SilentlyContinue',
    "Log 'runner done'",
    'Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue',
  ].join('\r\n');
}

// Starts the script with no window at all: cmd gets a hidden console (windowsHide), `start /b` hands that same console to PowerShell, and
// cmd ends. Not detached: Windows PowerShell cannot start without a console, and `start /min` put a button on the taskbar for a moment. PowerShell outlives
// the app because only cmd itself is tied to it. The absolute System32 path, so another powershell.exe on the PATH cannot take its place.
function launchRunner(runnerPath, run = require('child_process').spawn, env = process.env) {
  const psExe = require('path').win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const line = `start "" /b "${psExe}" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "${runnerPath}"`;
  const child = run(env.COMSPEC || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true });
  child.unref();
  return child;
}

// True while an installer started by an earlier run of the app is still working (marker written within the last few minutes).
function installIsRunning(resultText, markerMtimeMs, now = Date.now()) {
  let state = '';
  try { state = String(JSON.parse(resultText).state || '').toLowerCase(); } catch (e) { return false; }
  if (state !== 'installing') return false;
  return Number.isFinite(markerMtimeMs) && now - markerMtimeMs >= 0 && now - markerMtimeMs < INSTALL_MARKER_MAX_AGE_MS;
}

// What the download window gets for each chunk. GitHub's download servers sometimes send no Content-Length; then the
// size from the release listing is used, and with neither the window shows megabytes instead of a bar stuck at 0%.
function progressPayload(received, headerTotal, listedTotal, elapsedSec) {
  const total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : (Number.isFinite(listedTotal) && listedTotal > 0 ? listedTotal : 0);
  const speed = elapsedSec > 0 ? received / elapsedSec : 0;
  const speedStr = speed > 1024 * 1024 ? (speed / (1024 * 1024)).toFixed(1) + ' MB/s' : (speed / 1024).toFixed(1) + ' KB/s';
  const out = { transferred: received, total, speed: speedStr, status: 'Downloading update...' };
  if (total > 0) out.percent = Math.min(100, (received / total) * 100);
  else out.status = `Downloading update... ${(received / (1024 * 1024)).toFixed(1)} MB`;
  return out;
}

module.exports = { buildRunner, launchRunner, installIsRunning, progressPayload, INSTALL_MARKER_MAX_AGE_MS };
