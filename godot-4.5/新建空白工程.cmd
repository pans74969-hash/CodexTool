@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set /a number=1
:next
set "name=Project-%number%"
if not exist "%name%" goto create
set /a number+=1
goto next

:create
mkdir "%name%" || goto fail
mkdir "%name%\project" || goto fail
copy /b "模板\*.cmd" "%name%\" >nul || goto fail
copy /b "模板\project\icon.svg" "%name%\project\" >nul || goto fail
copy /b "模板\project\icon.svg.import" "%name%\project\" >nul || goto fail
powershell.exe -NoProfile -NonInteractive -Command ^
    "$ErrorActionPreference='Stop';" ^
    "$config=[IO.File]::ReadAllText('模板\project\project.godot').Replace('Paper Tide',$env:name);" ^
    "[IO.File]::WriteAllText([IO.Path]::Combine($env:name,'project','project.godot'),$config)"
if errorlevel 1 goto fail
(
    echo [gd_scene format=3]
    echo.
    echo [node name="Main" type="Node2D"]
) > "%name%\project\main.tscn"
if errorlevel 1 goto fail
echo 已创建 %name%，可以重命名文件夹，并在项目设置中修改名称。
pushd "%name%" || goto fail
if /i "%~1"=="check" (
    call ..\engine\launch.cmd check
) else (
    call ..\engine\launch.cmd editor
)
set "result=%errorlevel%"
popd
popd
if not "%result%"=="0" pause
exit /b %result%

:fail
echo 未能创建空白工程，请检查文件夹是否完整、可写。
popd
pause
exit /b 1
