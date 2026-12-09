@echo off
title UniS Backend API
color 0A
cd /d "%~dp0"
echo ======================================================
echo   Starting UniS Backend Server on http://localhost:4000
echo ======================================================
echo.
call npm run dev
if %errorlevel% neq 0 (
    echo.
    echo Backend server encountered an error.
    pause
)
