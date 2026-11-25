@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ===============================================================================
echo   AutoTune-FX: Automated GPU Performance Optimization ^& Analysis System
echo   Launching Web Interface for College Project Evaluation...
echo ===============================================================================
echo.

call "%~dp0launch.bat" %*


