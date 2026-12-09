@echo off
setlocal EnableExtensions EnableDelayedExpansion
title UniS Mobile Launcher (HTTPS + LAN)
color 0B
cls

set "ROOT_DIR=%~dp0"
cd /d "%ROOT_DIR%"

echo ======================================================================
echo            UniS - MOBILE LAUNCHER (HTTPS for Camera + GPS)
echo             Every Presence Verified. Every Campus Smarter.
echo ======================================================================
echo.

:: 1. Verify Node.js and npm
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js was not found on your system PATH.
    pause
    exit /b 1
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] npm was not found on your system PATH.
    pause
    exit /b 1
)

:: 2. Bootstrap .env files if missing
if not exist "%ROOT_DIR%backend\.env" (
    if exist "%ROOT_DIR%backend\.env.example" copy /y "%ROOT_DIR%backend\.env.example" "%ROOT_DIR%backend\.env" >nul
)
if not exist "%ROOT_DIR%frontend\.env" (
    if exist "%ROOT_DIR%frontend\.env.example" copy /y "%ROOT_DIR%frontend\.env.example" "%ROOT_DIR%frontend\.env" >nul
)

:: 3. Ensure local HTTPS dev certificate covers current Wi-Fi/Hotspot IP
echo [1/3] Generating/verifying local HTTPS certificate for your LAN IP...
pushd "%ROOT_DIR%frontend"
call node scripts\ensure-mobile-cert.mjs --ensure-only
if errorlevel 1 (
    popd
    echo [ERROR] Failed to prepare mobile HTTPS certificate.
    pause
    exit /b 1
)
for /f "delims=" %%U in ('node scripts\ensure-mobile-cert.mjs --print-urls') do set "MOBILE_URL=%%U"
popd

:: 4. Ensure Backend is running on port 4000
node -e "require('http').get('http://127.0.0.1:4000/health', function(r){ process.exit(r.statusCode === 200 ? 0 : 1); }).on('error', function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% neq 0 (
    echo [2/3] Starting UniS Backend API on http://localhost:4000 ...
    start "UniS Backend API" /D "%ROOT_DIR%backend" /min cmd /c npm run dev
) else (
    echo [2/3] UniS Backend API is already running on http://localhost:4000.
)

:: 5. Restart Frontend on port 5173 in Mobile HTTPS + LAN mode
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do (
    echo [3/3] Stopping previous Frontend instance on port 5173 ^(PID %%P^) so Mobile HTTPS can bind...
    taskkill /PID %%P /T /F >nul 2>nul
)
echo [3/3] Starting UniS Mobile HTTPS Frontend on 0.0.0.0:5173 ...
start "UniS Mobile Frontend" /D "%ROOT_DIR%frontend" /min cmd /c npm run dev:mobile

:: 6. Wait for both servers
echo.
echo Waiting for Backend and Mobile HTTPS Frontend to respond...
set /a TRIES=0
:WAIT_LOOP
set /a TRIES+=1
set "BE_OK=0"
set "FE_OK=0"

node -e "require('http').get('http://127.0.0.1:4000/health', function(r){ process.exit(r.statusCode === 200 ? 0 : 1); }).on('error', function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% equ 0 set "BE_OK=1"

node -e "require('https').get('https://127.0.0.1:5173', {rejectUnauthorized:false}, function(r){ process.exit(r.statusCode < 500 ? 0 : 1); }).on('error', function(){ process.exit(1); });" >nul 2>nul
if %errorlevel% equ 0 set "FE_OK=1"

if "%BE_OK%"=="1" if "%FE_OK%"=="1" goto READY
if %TRIES% GEQ 45 goto READY_TIMEOUT

<nul set /p =.
ping -n 2 127.0.0.1 >nul
goto WAIT_LOOP

:READY_TIMEOUT
echo.
echo [WARN] Startup took longer than 45s (BE_OK=%BE_OK%, FE_OK=%FE_OK%).

:READY
cls
echo ======================================================================
echo                   UNIS MOBILE HTTPS SERVER IS READY
echo ======================================================================
echo.
if defined MOBILE_URL (
    echo   * Open on Your Phone ^(same Wi-Fi / Hotspot^):
    echo       !MOBILE_URL!
) else (
    echo   * Connect Wi-Fi or Phone Hotspot, then open https://^<LAPTOP-IP^>:5173
)
echo   * Open on Laptop:
echo       https://localhost:5173
echo.
echo   IMPORTANT ^(First Time Only on Phone Browser^):
echo   1. Chrome/Safari will warn "Your connection is not private" because
echo      this uses a local self-signed dev certificate.
echo   2. Tap  Advanced  -^>  Proceed to ^<IP^> ^(unsafe^)
echo      ^(iOS Safari: Show Details -^> visit this website^)
echo   3. Camera QR scanning + Phone GPS will now work wirelessly!
echo.
echo   Note: Google Sign-In rejects local LAN IPs by Google OAuth policy;
echo         use Email/ERP ID + Password on phone, or USB adb reverse for Google.
echo.

:MENU
echo   [O] Open https://localhost:5173 on Laptop
echo   [S] Stop Backend and Frontend servers and exit
echo.
choice /c OS /n /m "Select action [O/S]: "
if errorlevel 2 goto STOP_ALL
if errorlevel 1 (
    start "" "https://localhost:5173"
    goto MENU
)

:STOP_ALL
echo.
echo Stopping UniS servers...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /PID %%P /T /F >nul 2>nul
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do taskkill /PID %%P /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq UniS Backend API*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq UniS Mobile Frontend*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq UniS Frontend*" /T /F >nul 2>nul
echo Stopped cleanly. Goodbye.
ping -n 2 127.0.0.1 >nul
exit /b 0
