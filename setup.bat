@echo off
chcp 65001 > nul
cd /d "%~dp0"

echo === Jarvis setup ===

where py > nul 2>&1
if %errorlevel%==0 (
    set PY=py -3
) else (
    set PY=python
)

%PY% --version > nul 2>&1
if not %errorlevel%==0 (
    echo [ERROR] Python が見つかりません。Python をインストールしてから、もう一度実行してください。
    pause
    exit /b 1
)

if not exist ".venv" (
    echo Python の作業用フォルダ .venv を作っています...
    %PY% -m venv .venv
)

echo 必要な部品をインストールしています（数分かかります）...
".venv\Scripts\python.exe" -m pip install --upgrade pip > nul
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if not %errorlevel%==0 (
    echo [ERROR] インストールに失敗しました。上のメッセージを確認してください。
    pause
    exit /b 1
)

if not exist "config.json" (
    copy config.example.json config.json > nul
    echo config.json を作りました。メモ帳が開くので、APIキーと名前を書いて保存してください。
    notepad config.json
)

echo.
echo === 準備完了！ start.bat をダブルクリックして起動してください ===
pause
