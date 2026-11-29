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
