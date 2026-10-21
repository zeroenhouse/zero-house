"""PC の操作（アプリを開く・画面を見る）。

開けるのは config.json の "apps" に登録したものだけです。
"""

import base64
import io
import os
import subprocess
import sys
import webbrowser

MAX_SCREENSHOT_SIDE = 1568


def _launch(target: str) -> None:
    if target.startswith(("http://", "https://")):
        webbrowser.open(target)
    elif sys.platform == "win32":
        os.startfile(target)  # noqa: S606 - 登録済みのアプリだけを開く
    elif sys.platform == "darwin":
        subprocess.Popen(["open", target])
    else:
        subprocess.Popen(["xdg-open", target])


def open_app(name: str, apps: dict) -> str:
    target = apps.get(name)
    if target is None:
        # 大文字・小文字やスペースの違いは許す
        normalized = {k.replace(" ", "").lower(): v for k, v in apps.items()}
        target = normalized.get(name.replace(" ", "").lower())
    if target is None:
        names = "、".join(apps) or "（未登録）"
        return f"「{name}」は登録されていません。開けるのは: {names}"
    try:
        _launch(target)
    except OSError as e:
        return f"「{name}」を開けませんでした: {e}"
    return f"「{name}」を開きました。"


def work_mode(apps: dict, names: list) -> str:
    if not names:
        return "作業モードで開くアプリが config.json の work_mode_apps に登録されていません。"
    return "\n".join(open_app(n, apps) for n in names)


def screenshot_base64() -> str:
    """画面全体を撮って PNG の base64 を返す。"""
    from PIL import ImageGrab

    img = ImageGrab.grab()
    img.thumbnail((MAX_SCREENSHOT_SIDE, MAX_SCREENSHOT_SIDE))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.standard_b64encode(buf.getvalue()).decode()
