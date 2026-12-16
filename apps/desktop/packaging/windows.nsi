Unicode true
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

Name "Slurm Panel"
Icon "icon.ico"
UninstallIcon "icon.ico"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Slurm Panel"
InstallDirRegKey HKCU "Software\SlurmKit\Slurm Panel" "InstallDir"
RequestExecutionLevel user
VIProductVersion "${VERSION}.0"
VIAddVersionKey "FileDescription" "Slurm Panel Installer"
VIAddVersionKey "ProductName" "Slurm Panel"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "See LICENSE and NOTICE"

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Function .onInit
  ${IfNot} ${AtLeastWin10}
  ${OrIfNot} ${IsNativeAMD64}
    MessageBox MB_ICONSTOP "This installer requires Windows 10 or later on an x64 processor."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Section "Slurm Panel"
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File /oname=WebView2Setup.exe "${WEBVIEW2}"
    ExecWait '"$PLUGINSDIR\WebView2Setup.exe" /silent /install' $1
    ${If} $1 != 0
      MessageBox MB_ICONSTOP "WebView2 installation failed ($1). Install the Microsoft Edge WebView2 Runtime and retry."
      Abort
    ${EndIf}
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /oname=SlurmPanel.exe "${BINARY}"
  File /r "${LEGAL}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Slurm Panel.lnk" "$INSTDIR\SlurmPanel.exe"
  WriteRegStr HKCU "Software\SlurmKit\Slurm Panel" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SlurmPanel" "DisplayIcon" "$INSTDIR\SlurmPanel.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SlurmPanel" "DisplayName" "Slurm Panel"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SlurmPanel" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SlurmPanel" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

Section "Uninstall"
  SetRegView 64
  Delete "$SMPROGRAMS\Slurm Panel.lnk"
  Delete "$INSTDIR\SlurmPanel.exe"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\NOTICE"
  RMDir /r "$INSTDIR\licenses"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\SlurmKit\Slurm Panel"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SlurmPanel"
SectionEnd
