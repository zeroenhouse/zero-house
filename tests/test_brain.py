"""Claude を呼ばずに、会話の流れと安全装置を確かめるテスト。"""

from types import SimpleNamespace

import pytest

from jarvis import brain as brain_mod
from jarvis.brain import Brain
from jarvis.config import DEFAULTS


def block(type_, **kw):
    return SimpleNamespace(type=type_, **kw)


def text(t):
    return block("text", text=t)


def tool_use(name, input_=None, id_="tu_1"):
    return block("tool_use", name=name, input=input_ or {}, id=id_)


def response(content, stop_reason):
    return SimpleNamespace(content=content, stop_reason=stop_reason)


class FakeClient:
    """用意した返事を順番に返す偽の Claude。"""

    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    def create(self, **kwargs):
        # 履歴はあとで追記されるので、呼ばれた時点の中身を写しておく
        self.calls.append({**kwargs, "messages": list(kwargs["messages"])})
        return self.responses.pop(0)


@pytest.fixture(autouse=True)
def isolated_memory(tmp_path, monkeypatch):
    monkeypatch.setattr(brain_mod.memory, "MEMORY_PATH", tmp_path / "memory.json")


def make(responses, **cfg):
    client = FakeClient(responses)
    return Brain({**DEFAULTS, **cfg}, client=client), client


def test_plain_reply():
    b, client = make([response([text("かしこまりました。")], "end_turn")])
    assert b.chat("こんにちは") == "かしこまりました。"
    call = client.calls[0]
    assert call["model"] == "claude-opus-5-5"
    assert call["fallbacks"] == "default"
    assert call["output_config"] == {"effort": "low"}


def test_no_fallbacks_for_haiku():
    b, client = make([response([text("はい。")], "end_turn")], model="claude-haiku-5-5")
    b.chat("こんにちは")
    assert "fallbacks" not in client.calls[0]
    assert "betas" not in client.calls[0]


def test_tool_loop_returns_tool_result():
    b, client = make([
        response([tool_use("get_current_time")], "tool_use"),
        response([text("今は朝です。")], "end_turn"),
    ])
    assert b.chat("今何時？") == "今は朝です。"
    tool_result = client.calls[1]["messages"][-1]["content"][0]
    assert tool_result["type"] == "tool_result"
    assert tool_result["tool_use_id"] == "tu_1"
    assert "曜日" in tool_result["content"]


def test_calendar_event_needs_user_confirmation(monkeypatch):
    created = []
    monkeypatch.setattr(brain_mod.google_services, "create_event",
                        lambda *a: created.append(a) or "登録しました")
    event = {"title": "打ち合わせ", "start": "2026-10-23T15:00:00", "end": "2026-10-23T16:00:00"}
    b, client = make([
        # 同じターンで提案と確定を両方しようとしても、確定は拒否される
        response([tool_use("propose_calendar_event", event, "a"),
                  tool_use("confirm_pending_action", {}, "b")], "tool_use"),
        response([text("金曜15時に登録してよろしいですか？")], "end_turn"),
        # ユーザーが「はい」と言った次のターンで確定できる
        response([tool_use("confirm_pending_action", {}, "c")], "tool_use"),
        response([text("登録しました。")], "end_turn"),
    ])
    b.chat("金曜15時に打ち合わせを入れて")
    refused = client.calls[1]["messages"][-1]["content"][1]["content"]
    assert "同意" in refused
    assert created == []

    b.chat("はい")
    assert len(created) == 1
    assert created[0][0] == "打ち合わせ"
    assert b.pending is None


def test_tool_error_is_reported_to_claude(monkeypatch):
    def fail(*a):
        raise brain_mod.google_services.GoogleNotConnected("Google と未連携です。")

    monkeypatch.setattr(brain_mod.google_services, "list_events", fail)
    b, client = make([
        response([tool_use("list_calendar_events", {"start_date": "2026-10-21", "days": 1})], "tool_use"),
        response([text("Google と連携してください。")], "end_turn"),
    ])
    b.chat("今日の予定は？")
    result = client.calls[1]["messages"][-1]["content"][0]
    assert result["is_error"] is True
    assert "未連携" in result["content"]


def test_pause_turn_continues():
    b, client = make([
        response([block("server_tool_use", id="s1")], "pause_turn"),
        response([text("調べました。")], "end_turn"),
    ])
    assert b.chat("ニュースを調べて") == "調べました。"
    assert len(client.calls) == 2


def test_refusal_resets_conversation():
    b, _ = make([response([], "refusal")])
    reply = b.chat("…")
    assert "お応えできません" in reply
    assert b.messages == []


def test_fallback_echo_keeps_only_text_before_switch():
    content = [block("thinking", thinking=""), text("途中まで"), block("fallback"), text("続き")]
    echoed = Brain._echo_content(content)
    assert [b.type for b in echoed] == ["text", "text"]


def test_open_app_only_registered(monkeypatch):
    opened = []
    monkeypatch.setattr(brain_mod.pc, "_launch", opened.append)
    apps = {"メモ帳": "notepad.exe"}
    assert "開きました" in brain_mod.pc.open_app("メモ帳", apps)
    assert "登録されていません" in brain_mod.pc.open_app("cmd", apps)
    assert opened == ["notepad.exe"]


def test_memory_roundtrip():
    brain_mod.memory.remember("コーヒーはブラック派")
    assert "ブラック" in brain_mod.memory.as_text()
    assert "1 件" in brain_mod.memory.forget("コーヒー")
