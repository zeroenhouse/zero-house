"""覚えておいてほしいことを memory.json に保存する長期記憶。"""

import json
from datetime import datetime

from jarvis.config import ROOT

MEMORY_PATH = ROOT / "memory.json"


def load() -> list:
    if not MEMORY_PATH.exists():
        return []
    with open(MEMORY_PATH, encoding="utf-8") as f:
        return json.load(f)


def _save(items: list) -> None:
    with open(MEMORY_PATH, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)


def remember(fact: str) -> str:
    items = load()
    items.append({"fact": fact, "saved_at": datetime.now().strftime("%Y-%m-%d %H:%M")})
    _save(items)
    return f"覚えました: {fact}"


def forget(keyword: str) -> str:
    items = load()
    kept = [i for i in items if keyword not in i["fact"]]
    removed = len(items) - len(kept)
    _save(kept)
    return f"{removed} 件の記憶を消しました。" if removed else f"「{keyword}」を含む記憶はありませんでした。"


def as_text() -> str:
    items = load()
    if not items:
        return "（まだ何も覚えていません）"
    return "\n".join(f"- {i['fact']}" for i in items)
