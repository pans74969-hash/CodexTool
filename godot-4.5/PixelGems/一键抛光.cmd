@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "engine=..\engine\local\4.5-stable\Godot_v4.5-stable_win64.exe"
if not exist "%engine%" (
    call "..\engine\launch.cmd" check
    if errorlevel 1 (
        popd
        pause
        exit /b 1
    )
)
start "" "%engine%" --path project res://workshop/grind.tscn -- --polish
popd
