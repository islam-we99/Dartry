@echo off
setlocal
title Daftarak - Allow phone access (TCP 3000)

rem --- Self-elevate to Administrator ---
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Requesting administrator permission...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo.
echo Adding Windows Firewall inbound rule for TCP port 3000...
netsh advfirewall firewall add rule name="Daftarak Dev Server (TCP 3000)" dir=in action=allow protocol=TCP localport=3000 profile=private,domain

echo.
echo ============================================================
echo  Done. Make sure your phone is on the SAME Wi-Fi, then open:
echo.
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /C:"IPv4"') do echo      http://%%a:3000/
echo.
echo  (This PC current address:  http://192.168.1.13:3000/ )
echo ============================================================
echo.
pause
