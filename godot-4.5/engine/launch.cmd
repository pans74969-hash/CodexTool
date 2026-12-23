@echo off
setlocal DisableDelayedExpansion
rem Called from a project folder next to engine. No installed Godot is used.
if not exist "project\project.godot" (
    echo Missing project\project.godot. Please keep the project folder next to engine.
    exit /b 1
)
set "archive=..\engine\Godot_v4.5-stable_win64.exe.zip"
set "portable=..\engine\local\4.5-stable"
set "editor=%portable%\Godot_v4.5-stable_win64.exe"
set "console=%portable%\Godot_v4.5-stable_win64_console.exe"
set "digest=303206071cb8be502cfa5b1e2b37b848c280347c03f78dcc2eb8a630857f7d10"

if exist "%editor%" if exist "%console%" if exist "%portable%\_sc_" goto ready
echo Preparing portable Godot 4.5 from the local ZIP. Please wait...
powershell.exe -NoProfile -NonInteractive -Command ^
    "$ErrorActionPreference='Stop';" ^
    "$stream=[IO.File]::OpenRead($env:archive);" ^
    "try { $hash=[Security.Cryptography.SHA256]::Create().ComputeHash($stream) } finally { $stream.Dispose() };" ^
    "if ([BitConverter]::ToString($hash).Replace('-','') -ne $env:digest) { throw 'Godot ZIP checksum mismatch. Restore the original ZIP from Git.' };" ^
    "[void][Reflection.Assembly]::LoadWithPartialName('System.IO.Compression.FileSystem');" ^
    "[void][IO.Directory]::CreateDirectory($env:portable);" ^
    "$zip=[IO.Compression.ZipFile]::OpenRead($env:archive);" ^
    "try { foreach ($file in $zip.Entries) { [IO.Compression.ZipFileExtensions]::ExtractToFile($file,[IO.Path]::Combine($env:portable,$file.Name),$true) } } finally { $zip.Dispose() }"
if errorlevel 1 exit /b 1
if not exist "%editor%" exit /b 1
if not exist "%console%" exit /b 1
type nul > "%portable%\_sc_"
if not exist "%portable%\_sc_" exit /b 1

:ready
if /i "%~1"=="editor" (
    start "" "%editor%" --editor --path project
    exit /b
)
if /i "%~1"=="check" goto import
if /i not "%~1"=="run" exit /b 2

:import
rem A direct run on a fresh checkout needs imported textures and scripts.
"%console%" --headless --path project --import
if errorlevel 1 exit /b 1
set "logfile=%CD%\project\.godot\run.log"
if /i "%~1"=="check" (
    "%console%" --headless --path project --log-file "%logfile%" --quit-after 8
    exit /b
)
start "" "%editor%" --path project --log-file "%logfile%"
exit /b
