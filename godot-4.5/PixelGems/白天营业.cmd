@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "engine=..\engine\local\4.5-stable\Godot_v4.5-stable_win64.exe"
if not exist "%engine%" goto prepare
if not exist "project\shop\shop_street.png.import" goto prepare
if not exist "project\.godot\imported\shop_street.png-*.ctex" goto prepare
if not exist "project\.godot\imported\shop_tools.png-*.ctex" goto prepare
goto play
:prepare
call ..\engine\launch.cmd check || exit /b 1
:play
start "" "%engine%" --path project res://shop/shopfront.tscn
popd
