@echo off
setlocal enabledelayedexpansion

title AutoTune-FX: Automated GPU Performance Optimization System

echo ===============================================================================
echo   AutoTune-FX: Automated GPU Performance Optimization ^& Analysis System
echo   Parallel ^& GPU Programming (PAGP) Capstone Project
echo ===============================================================================
echo.

:: Ensure MinGW64 is in PATH for any native compilation
set "PATH=C:\Users\rishi\AppData\Local\Microsoft\WinGet\Packages\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\mingw64\bin;%PATH%"

:: 1. Verify Python installation
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python was not found in PATH.
    echo Please install Python 3.10 or newer from https://www.python.org/
    echo Make sure to check "Add Python to PATH" during installation.
    echo.
    pause
    exit /b 1
)

:: 2. Check and install Python dependencies
echo [1/3] Verifying Python backend dependencies...
python -c "import fastapi, uvicorn, pydantic" >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Installing required dependencies...
    python -m pip install -q -r "%~dp0harness\backend\requirements.txt"
) else (
    echo [INFO] Python dependencies verified.
)

:: 3. Check if frontend production bundle exists
echo [2/3] Checking frontend UI bundle...
if not exist "%~dp0harness\frontend\dist\index.html" (
    echo [INFO] Frontend production build not found. Building with npm...
    where npm >nul 2>&1
    if %errorlevel% equ 0 (
        cd /d "%~dp0harness\frontend"
        call npm install
        call npm run build
        cd /d "%~dp0"
    ) else (
        echo [WARNING] npm was not found. Frontend may need to be built manually.
    )
) else (
    echo [INFO] Frontend production bundle ready.
)

:: 4. Launch web server and browser
echo [3/3] Starting web server on http://localhost:8000 ...
echo.
echo ===============================================================================
echo   AUTOTUNE-FX READY AT: http://localhost:8000
echo   Press Ctrl+C in this terminal window to stop the server.
echo ===============================================================================
echo.

:: Automatically open browser after 2 seconds
start "" cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:8000"

:: Start Uvicorn ASGI server with harness/backend as app directory
python -m uvicorn main:app --app-dir "%~dp0harness\backend" --host 127.0.0.1 --port 8000

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Server exited with an error code.
    pause
)
