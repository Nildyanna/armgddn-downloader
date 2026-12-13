; ARMGDDN App installer additions (electron-builder picks up build/installer.nsh by itself).
;
; 7.0.0: the app was renamed from "ARMGDDN Companion" to "ARMGDDN App", install folder included (George, 2026-11-28).
; On an update electron-builder reuses the folder recorded by the previous install. When that folder is named
; "ARMGDDN Companion", install into "ARMGDDN App" beside it instead (same parent, so a custom location is kept).
; The previous version's uninstaller, which every update runs, then removes the old folder as usual.
; Members' settings are not in the install folder (they live in %APPDATA%\armgddn-downloader), so nothing else moves.
!include FileFunc.nsh
!include LogicLib.nsh

!macro customInit
  ${GetFileName} "$INSTDIR" $R8
  ${If} $R8 == "ARMGDDN Companion"
    ${GetParent} "$INSTDIR" $R9
    StrCpy $INSTDIR "$R9\ARMGDDN App"
  ${EndIf}
!macroend

; Sentry ARMGDDN-COMPANION-2X (2026-11-28 and earlier): on some PCs the install folder's permissions name a single
; AppContainer app but not "ALL APPLICATION PACKAGES", so Electron's sandbox cannot read it and the App closes at
; start-up ("Sandboxed processes cannot read ..."). Program Files has this entry by default; custom folders
; like D:\Progi may not. Grant read+run to ALL APPLICATION PACKAGES (S-1-15-2-1) on the install folder, inherited
; by everything in it. Harmless when it is already there.
; 2026-12-13: it still happened once on 7.27.0 (Q:\VR-Tools\ARMGDDN App): the grant can fail when the member may write
; files in a folder but not change its permissions (e.g. a folder an administrator made), and the result was ignored.
; Now the installer checks the folder afterwards (by SID, so it works in every Windows language). If the entry is still
; missing it asks Windows once to grant it as administrator (UAC), checks again, and if that fails too it says so before
; the member ever starts a copy that cannot open. Silent installs (auto-updates) never prompt.
!include StdUtils.nsh

!macro agSandboxCanRead result
  System::Call 'Kernel32::SetEnvironmentVariable(t "AG_INSTDIR", t "$INSTDIR")'
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "try { $$r = (Get-Acl -LiteralPath $$env:AG_INSTDIR).GetAccessRules($$true, $$true, [Security.Principal.SecurityIdentifier]) | Where-Object { $$_.IdentityReference.Value -eq 'S-1-15-2-1' -and $$_.AccessControlType -eq 'Allow' }; if ($$r) { exit 0 } else { exit 1 } } catch { exit 2 }"`
  Pop ${result}
!macroend

!macro customInstall
  nsExec::Exec '"$SYSDIR\icacls.exe" "$INSTDIR" /grant *S-1-15-2-1:(OI)(CI)(RX) /Q'
  Pop $0
  !insertmacro agSandboxCanRead $1
  ${If} $1 == "1"
  ${AndIfNot} ${Silent}
    ${StdUtils.ExecShellWaitEx} $2 $3 "$SYSDIR\icacls.exe" "runas" '"$INSTDIR" /grant *S-1-15-2-1:(OI)(CI)(RX) /Q'
    ${If} $2 == "ok"
      ${StdUtils.WaitForProcEx} $4 $3
    ${EndIf}
    !insertmacro agSandboxCanRead $1
    ${If} $1 == "1"
      MessageBox MB_ICONEXCLAMATION|MB_OK "Windows does not let the ARMGDDN App read this folder:$\r$\n$INSTDIR$\r$\n$\r$\nThe App would close as soon as it starts. Please run this installer again and choose another folder, for example the one it suggests."
    ${EndIf}
  ${EndIf}
!macroend
