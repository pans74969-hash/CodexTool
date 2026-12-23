@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "runtime=..\engine\local\4.5-stable"
set "editor=%runtime%\Godot_v4.5-stable_win64_console.exe"
if not exist "%editor%" call "..\engine\launch.cmd" check
if not exist "%editor%" goto fail
set "webtemplate=%runtime%\editor_data\export_templates\4.5.stable\web_nothreads_release.zip"
if not exist "%webtemplate%" (
    echo Install Godot 4.5 stable Web export templates. See README.md.
    goto fail
)
if not exist build mkdir build
"%editor%" --headless --path project --import || goto fail
"%editor%" --headless --path project --export-pack Web "%CD%\build\index.pck" || goto fail
python web\package_web.py "%webtemplate%" || goto fail
popd
exit /b 0
:fail
popd
exit /b 1
