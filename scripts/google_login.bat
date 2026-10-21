@echo off
chcp 65001 > nul
cd /d "%~dp0\.."

if not exist ".venv\Scripts\python.exe" (
    echo 先に setup.bat を実行してください。
    pause
    exit /b 1
)

echo ブラウザが開くので、Google アカウントでログインして「許可」を押してください。
".venv\Scripts\python.exe" scripts\google_login.py
pause
