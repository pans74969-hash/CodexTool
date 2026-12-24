@echo off
setlocal
pushd "%~dp0" || exit /b 1
call ..\engine\launch.cmd check || exit /b 1
start "" "..\engine\local\4.5-stable\Godot_v4.5-stable_win64.exe" --path project res://workshop/alexandrite.tscn
popd
