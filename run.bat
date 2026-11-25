@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ========================================================
echo               FluidX3D Build ^& Launch
echo ========================================================
echo.

:: 1. Locate MSBuild
set "MSBUILD_EXE="

:: Check known Visual Studio 18 BuildTools location
if exist "%ProgramFiles(x86)%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe" (
    set "MSBUILD_EXE=%ProgramFiles(x86)%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe"
) else if exist "%ProgramFiles%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe" (
    set "MSBUILD_EXE=%ProgramFiles%\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\amd64\MSBuild.exe"
)

:: If not found, query vswhere
if not defined MSBUILD_EXE (
    if exist "%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" (
        for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -prerelease -requires Microsoft.Component.MSBuild -find MSBuild\**\Bin\amd64\MSBuild.exe 2^>nul`) do (
            if exist "%%i" set "MSBUILD_EXE=%%i"
        )
    )
)

:: Fallback to PATH
if not defined MSBUILD_EXE (
    where msbuild.exe >nul 2>nul
    if !errorlevel! equ 0 set "MSBUILD_EXE=msbuild.exe"
)

if not defined MSBUILD_EXE (
    echo [ERROR] MSBuild.exe could not be found.
    echo Please ensure Visual Studio Build Tools or Visual Studio is installed.
    pause
    exit /b 1
)

echo [1/2] Compiling FluidX3D with MSBuild...
echo Path: "%MSBUILD_EXE%"
echo.

"%MSBUILD_EXE%" FluidX3D.sln /p:Configuration=Release /p:Platform=x64 /p:PlatformToolset=v145 /p:WindowsTargetPlatformVersion=10.0.26100.0 /nologo /m

if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Build failed! Check the compiler output above.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [2/2] Build successful!
echo Launching bin\FluidX3D.exe...
echo.

if not exist "bin\FluidX3D.exe" (
    echo [ERROR] bin\FluidX3D.exe was not found.
    pause
    exit /b 1
)

:: Run FluidX3D, passing any optional CLI arguments (e.g. device ID)
bin\FluidX3D.exe %*

echo.
echo FluidX3D session finished.
pause
