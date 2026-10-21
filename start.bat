@echo off
chcp 65001 > nul
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo 先に setup.bat を実行してください。
    pause
    exit /b 1
)

rem 2秒後に Chrome で画面を開く（Chrome が無ければ普段のブラウザ）
start "" cmd /c "timeout /t 2 > nul & (start chrome http://localhost:8340 || start http://localhost:8340)"

".venv\Scripts\python.exe" -m jarvis.server
pause
