"""設定ファイル (config.json) の読み込み。"""

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config.json"
EXAMPLE_PATH = ROOT / "config.example.json"

DEFAULTS = {
    "anthropic_api_key": "",
    "model": "claude-opus-5-5",
    "effort": "low",
    "assistant_name": "ジャービス",
    "user_name": "",
    "call_user": "ご主人様",
    "city": "東京",
    "timezone": "Asia/Tokyo",
    "wake_words": ["ジャービス", "じゃーびす", "jarvis"],
    "elevenlabs_api_key": "",
    "elevenlabs_voice_id": "",
    "apps": {},
    "work_mode_apps": [],
    "port": 8340,
}


def load_config() -> dict:
    config = dict(DEFAULTS)
    path = CONFIG_PATH if CONFIG_PATH.exists() else EXAMPLE_PATH
    if path.exists():
        with open(path, encoding="utf-8") as f:
            config.update(json.load(f))
    # 見本のままのキーは「未設定」として扱う
    if not config["anthropic_api_key"].startswith("sk-"):
        config["anthropic_api_key"] = ""
    # 環境変数のキーがあればそちらを優先
    if os.environ.get("ANTHROPIC_API_KEY"):
        config["anthropic_api_key"] = os.environ["ANTHROPIC_API_KEY"]
    return config
