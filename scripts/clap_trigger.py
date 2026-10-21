"""手を2回叩くと Jarvis の画面と作業用アプリを開く。

先に Jarvis のサーバー（start.bat）を起動しておいてください。
反応しにくいときは THRESHOLD を下げ、物音で反応しすぎるときは上げます。
"""

import json
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

import numpy as np
import sounddevice as sd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from jarvis.config import load_config  # noqa: E402

THRESHOLD = 0.35          # 音の大きさ（0〜1）。これを超えたら「パン」とみなす
MIN_GAP = 0.12            # 1回の拍手の残響を2回と数えないための間隔（秒）
MAX_GAP = 0.8             # 2回目の拍手までの最大の間隔（秒）
COOLDOWN = 4.0            # 反応したあと、次に反応するまで待つ時間（秒）

cfg = load_config()
URL = f"http://localhost:{cfg['port']}"
claps: list[float] = []
last_trigger = 0.0


def on_double_clap():
    print("👏👏 拍手を検知しました。起動します。")
    try:
        req = urllib.request.Request(f"{URL}/api/work_mode", method="POST")
        with urllib.request.urlopen(req, timeout=10) as res:
            print(json.loads(res.read())["result"])
    except OSError:
        print("サーバーにつながりません。先に start.bat を実行してください。")
    webbrowser.open(URL)


def callback(indata, frames, t, status):
    global last_trigger
    now = time.monotonic()
    if np.abs(indata).max() < THRESHOLD or now - last_trigger < COOLDOWN:
        return
    if claps and now - claps[-1] < MIN_GAP:
        return
    claps.append(now)
    del claps[:-2]
    if len(claps) == 2 and claps[1] - claps[0] <= MAX_GAP:
        claps.clear()
        last_trigger = now
        on_double_clap()


if __name__ == "__main__":
    print("手を2回叩くと起動します。終了は Ctrl + C。")
    with sd.InputStream(channels=1, samplerate=44100, blocksize=1024, callback=callback):
        while True:
            time.sleep(1)
