"""Jarvis のサーバー。ブラウザで http://localhost:8340 を開いて使う。

起動: python -m jarvis.server
"""

import traceback

import anthropic
import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from jarvis import tts
from jarvis.brain import Brain
from jarvis.config import ROOT, load_config
from jarvis.tools import google_services, pc

WEB_DIR = ROOT / "web"

GREETING_PROMPT = (
    "（システム: 秘書が起動しました。ユーザーに挨拶し、get_current_time で今日の日付を確かめてから、"
    "今日の予定と、未読メールで大事そうなものを短く伝えてください。Google と未連携ならその旨を一言で。）"
)

cfg = load_config()
app = FastAPI(title="Jarvis")
brain: Brain | None = None


def get_brain() -> Brain:
    global brain
    if brain is None:
        brain = Brain(cfg)
    return brain


class ChatRequest(BaseModel):
    text: str


@app.get("/")
def index():
    return FileResponse(WEB_DIR / "index.html")


@app.get("/api/status")
def status():
    return {
        "assistant_name": cfg["assistant_name"],
        "call_user": cfg["call_user"],
        "wake_words": cfg["wake_words"],
        "has_api_key": bool(cfg["anthropic_api_key"]),
        "google_connected": google_services.TOKEN_PATH.exists(),
        "elevenlabs": bool(cfg["elevenlabs_api_key"] and cfg["elevenlabs_voice_id"]),
        "model": cfg["model"],
    }


def _answer(text: str) -> dict:
    if not cfg["anthropic_api_key"]:
        reply = "APIキーが設定されていません。config.json に Anthropic のキーを書いてから、起動し直してください。"
        return {"reply": reply, "audio": None}
    try:
        reply = get_brain().chat(text)
    except anthropic.AuthenticationError:
        reply = "APIキーが正しくないようです。config.json のキーを確認してください。"
    except anthropic.PermissionDeniedError:
        reply = "このAPIキーでは、設定されたモデルを使う権限がありません。"
    except anthropic.RateLimitError:
        reply = "少し混み合っているようです。少し時間をおいて、もう一度お願いします。"
    except anthropic.APIStatusError as e:
        if e.status_code == 400 and "credit" in str(e.message).lower():
            reply = "Anthropic のクレジット残高が足りないようです。console.anthropic.com で確認してください。"
        else:
            reply = f"Claude との通信でエラーが起きました（{e.status_code}）。"
        print(f"[ERROR] {e.status_code}: {e.message}")
    except anthropic.APIConnectionError:
        reply = "インターネットに接続できませんでした。"
    except Exception:
        traceback.print_exc()
        reply = "予想外のエラーが起きました。黒い画面に表示された内容を確認してください。"
    return {"reply": reply, "audio": tts.synthesize(reply, cfg)}


# def で定義すると FastAPI が別スレッドで実行するので、考え中も画面が固まらない
@app.post("/api/chat")
def chat(req: ChatRequest):
    return _answer(req.text)


@app.post("/api/greet")
def greet():
    return _answer(GREETING_PROMPT)


@app.post("/api/reset")
def reset():
    get_brain().reset()
    return {"ok": True}


@app.post("/api/work_mode")
def work_mode():
    return {"result": pc.work_mode(cfg["apps"], cfg["work_mode_apps"])}


app.mount("/static", StaticFiles(directory=WEB_DIR), name="static")


def main():
    print(f"\n  {cfg['assistant_name']} を起動しました。Chrome で http://localhost:{cfg['port']} を開いてください。")
    print("  止めるときはこの画面で Ctrl + C を押します。\n")
    uvicorn.run(app, host="127.0.0.1", port=cfg["port"], log_level="warning")


if __name__ == "__main__":
    main()
