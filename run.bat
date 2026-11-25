@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ========================================================
echo               FluidX3D Launch System
echo ========================================================
echo.

:: Ensure MinGW64 runtime libraries are in PATH
set "PATH=C:\Users\rishi\AppData\Local\Microsoft\WinGet\Packages\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\mingw64\bin;%PATH%"

:: 1. If binary already exists, launch directly!
if exist "bin\FluidX3D.exe" (
    echo [INFO] Found existing bin\FluidX3D.exe.
    echo [INFO] Launching FluidX3D...
    echo.
    bin\FluidX3D.exe %*
    echo.
    echo FluidX3D session finished.
    pause
    exit /b 0
)

:: 2. If binary does not exist, compile using MinGW64 GCC
echo [INFO] bin\FluidX3D.exe not found. Attempting build with MinGW64 GCC...
where g++ >nul 2>&1
if %ERRORLEVEL% equ 0 (
    call build_fluidx3d.bat
    if %ERRORLEVEL% equ 0 (
        echo.
        echo [INFO] Launching compiled bin\FluidX3D.exe...
        bin\FluidX3D.exe %*
        pause
        exit /b 0
    )
)

:: 3. Fallback to MSBuild if Visual Studio is installed
echo [INFO] Checking for Visual Studio MSBuild...
set "MSBUILD_EXE="
if exist "%ProgramFiles(x86)%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe" (
    set "MSBUILD_EXE=%ProgramFiles(x86)%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe"
) else if exist "%ProgramFiles%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe" (
    set "MSBUILD_EXE=%ProgramFiles%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe"
)

if not defined MSBUILD_EXE (
    if exist "%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" (
        for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -prerelease -requires Microsoft.Component.MSBuild -find MSBuild\**\Bin\amd64\MSBuild.exe 2^>nul`) do (
            if exist "%%i" set "MSBUILD_EXE=%%i"
        )
    )
)

if not defined MSBUILD_EXE (
    where msbuild.exe >nul 2>nul
    if !errorlevel! equ 0 set "MSBUILD_EXE=msbuild.exe"
)

if defined MSBUILD_EXE (
    echo Compiling FluidX3D with MSBuild: "%MSBUILD_EXE%"
    "%MSBUILD_EXE%" FluidX3D.sln /p:Configuration=Release /p:Platform=x64 /nologo /m
    if !ERRORLEVEL! equ 0 (
        bin\FluidX3D.exe %*
        pause
        exit /b 0
    )
)

echo [NOTE] Neither pre-built binary nor a compiler was found.
echo To run the AutoTune-FX web application, please run: launch.bat
pause
exit /b 1

