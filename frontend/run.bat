@echo off
title UniS Frontend Web App
color 0B
cd /d "%~dp0"
echo ======================================================
echo   Starting UniS Frontend on http://localhost:5173
echo ======================================================
echo.
call npm run dev
if %errorlevel% neq 0 (
    echo.
    echo Frontend server encountered an error.
    pause
)
