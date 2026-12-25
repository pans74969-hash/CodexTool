@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "engine=..\engine\local\4.5-stable\Godot_v4.5-stable_win64.exe"
if not exist "%engine%" goto prepare
if not exist "project\.godot\imported\GemStudioSC.ttf-*.fontdata" goto prepare
goto play
:prepare
call ..\engine\launch.cmd check || exit /b 1
:play
start "" "%engine%" --path project res://shop/sightline.tscn -- --cellar
popd
