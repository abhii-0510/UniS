@echo off
setlocal EnableExtensions
title UniS - University Intelligence System
color 0A
cls

set "ROOT_DIR=%~dp0"
cd /d "%ROOT_DIR%"

echo ======================================================================
echo           UniS - UNIVERSITY INTELLIGENCE SYSTEM (Universal)
echo             Every Presence Verified. Every Campus Smarter.
echo ======================================================================
echo.

:: 1. Verify Node.js and npm
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js was not found on your system PATH.
    echo Please install Node.js v18 or higher from https://nodejs.org
    pause
    exit /b 1
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] npm was not found on your system PATH.
    pause
    exit /b 1
)

:: 2. Bootstrap .env files from .env.example if missing
if not exist "%ROOT_DIR%backend\.env" (
    if exist "%ROOT_DIR%backend\.env.example" (
        echo [Setup] Creating backend\.env from backend\.env.example...
        copy /y "%ROOT_DIR%backend\.env.example" "%ROOT_DIR%backend\.env" >nul
    )
)
if not exist "%ROOT_DIR%frontend\.env" (
    if exist "%ROOT_DIR%frontend\.env.example" (
        echo [Setup] Creating frontend\.env from frontend\.env.example...
        copy /y "%ROOT_DIR%frontend\.env.example" "%ROOT_DIR%frontend\.env" >nul
    )
)

:: 3. Install dependencies automatically if node_modules are missing
if not exist "%ROOT_DIR%backend\node_modules" (
    echo [Setup] Installing backend dependencies...
    pushd "%ROOT_DIR%backend"
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Failed to install backend dependencies.
        pause
        exit /b 1
    )
    popd
)

if not exist "%ROOT_DIR%frontend\node_modules" (
    echo [Setup] Installing frontend dependencies...
    pushd "%ROOT_DIR%frontend"
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Failed to install frontend dependencies.
        pause
        exit /b 1
    )
    popd
)

:: 4. Start Backend (Port 4000) and Frontend (Port 5173) if not already listening
node -e "require('http').get('http://127.0.0.1:4000/health', function(r){ process.exit(r.statusCode === 200 ? 0 : 1); }).on('error', function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% neq 0 (
    echo [1/2] Starting UniS Backend API on http://localhost:4000 ...
    start "UniS Backend API" /D "%ROOT_DIR%backend" /min cmd /c npm run dev
) else (
    echo [1/2] UniS Backend API is already running on http://localhost:4000.
)

node -e "fetch('http://localhost:5173').then(function(r){ process.exit(r.ok ? 0 : 1); }).catch(function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% neq 0 (
    echo [2/2] Starting UniS Frontend on http://localhost:5173 ...
    start "UniS Frontend" /D "%ROOT_DIR%frontend" /min cmd /c npm run dev
) else (
    echo [2/2] UniS Frontend is already running on http://localhost:5173.
)

:: 5. Wait cleanly until both servers respond HTTP 200 (up to 45 seconds)
echo.
echo Waiting for Backend and Frontend servers to respond...
set /a TRIES=0
:WAIT_LOOP
set /a TRIES+=1
set "BE_OK=0"
set "FE_OK=0"

node -e "require('http').get('http://127.0.0.1:4000/health', function(r){ process.exit(r.statusCode === 200 ? 0 : 1); }).on('error', function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% equ 0 set "BE_OK=1"

node -e "fetch('http://localhost:5173').then(function(r){ process.exit(r.ok ? 0 : 1); }).catch(function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% equ 0 set "FE_OK=1"

if "%BE_OK%"=="1" if "%FE_OK%"=="1" goto READY
if %TRIES% GEQ 45 goto READY_TIMEOUT

<nul set /p =.
ping -n 2 127.0.0.1 >nul
goto WAIT_LOOP

:READY_TIMEOUT
echo.
echo [WARN] Startup took longer than 45s (BE_OK=%BE_OK%, FE_OK=%FE_OK%). Opening browser anyway...

:READY
echo.
if not defined UNIS_NO_BROWSER (
    start "" "http://localhost:5173"
)

set "LAN_IP="
for /f "delims=" %%I in ('node "%ROOT_DIR%frontend\scripts\ensure-mobile-cert.mjs" --print-lan-ip') do set "LAN_IP=%%I"

cls
echo ======================================================================
echo                          UNIS IS NOW RUNNING
echo ======================================================================
echo.
echo   * Web Portal:       http://localhost:5173
if defined LAN_IP (
    echo   * Phone ^(UI Only^):  http://%LAN_IP%:5173
)
echo   * Phone Camera+GPS: Run start-mobile.bat ^(HTTPS mode^)
echo   * Backend REST API: http://localhost:4000
echo   * Health Endpoint:  http://localhost:4000/health
echo.
echo   Backend and Frontend are running in minimized windows.
echo   Leave this window open while using UniS, or press [S] to stop all.
echo.

if defined UNIS_AUTO_STOP (
    echo [Smoke Check] BE_OK=%BE_OK% FE_OK=%FE_OK% - stopping servers...
    goto STOP_ALL
)

:MENU
echo   [O] Open UniS in browser
echo   [S] Stop Backend and Frontend servers and exit
echo.
choice /c OS /n /m "Select action [O/S]: "
if errorlevel 2 goto STOP_ALL
if errorlevel 1 (
    start "" "http://localhost:5173"
    goto MENU
)

:STOP_ALL
echo.
echo Stopping UniS servers...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /PID %%P /T /F >nul 2>nul
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do taskkill /PID %%P /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq UniS Backend API*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq UniS Frontend*" /T /F >nul 2>nul
echo Stopped cleanly. Goodbye.
ping -n 2 127.0.0.1 >nul
exit /b 0
