@echo off
chcp 65001 > nul
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo 先に setup.bat を実行してください。
    pause
    exit /b 1
)

rem サーバーを別の窓で起動し、この窓で拍手を待つ
start "Jarvis server" ".venv\Scripts\python.exe" -m jarvis.server
timeout /t 3 > nul
".venv\Scripts\python.exe" scripts\clap_trigger.py
pause
