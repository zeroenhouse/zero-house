"""Jarvis の頭脳。Claude と会話し、必要に応じて道具（ツール）を使う。"""

import threading
from datetime import datetime
from zoneinfo import ZoneInfo

import anthropic

from jarvis.tools import google_services, memory, pc

# 会話がこれより長くなったら、新しい会話として始め直す（覚えたことは残る）
MAX_HISTORY_MESSAGES = 60
MAX_TOOL_ROUNDS = 12

# サーバー側で自動的に別モデルへ切り替える仕組み（fallbacks）に対応しているモデル
FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-1"}

TOOLS = [
    {
        "type": "web_search_20260209",
        "name": "web_search",
        "max_uses": 5,
    },
    {
        "name": "get_current_time",
        "description": "現在の日付・曜日・時刻を返す。「今日」「明日」「来週」などを日付に直す前に必ず使う。",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "list_calendar_events",
        "description": "Google カレンダーの予定を一覧する。",
        "input_schema": {
            "type": "object",
            "properties": {
                "start_date": {"type": "string", "description": "開始日 YYYY-MM-DD"},
                "days": {"type": "integer", "description": "何日分か（1〜31）"},
            },
            "required": ["start_date", "days"],
        },
    },
    {
        "name": "propose_calendar_event",
        "description": (
            "予定の登録を提案する。まだ登録はされない。呼んだ後は内容を読み上げて"
            "「登録してよろしいですか？」と確認し、ユーザーが同意したら confirm_pending_action を呼ぶ。"
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "start": {"type": "string", "description": "開始 YYYY-MM-DDTHH:MM:SS"},
                "end": {"type": "string", "description": "終了 YYYY-MM-DDTHH:MM:SS（指定が無ければ開始の1時間後）"},
                "location": {"type": "string"},
                "description": {"type": "string"},
            },
            "required": ["title", "start", "end"],
        },
    },
    {
        "name": "confirm_pending_action",
        "description": "提案中の操作を実行する。ユーザーが次の発言ではっきり同意した場合だけ呼ぶ。",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "cancel_pending_action",
        "description": "提案中の操作を取り消す。ユーザーが断った・変更したいと言った場合に呼ぶ。",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "list_emails",
        "description": "Gmail のメールを検索して一覧する（差出人・件名・冒頭）。",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Gmail の検索式。例: 'is:unread newer_than:1d', 'from:tanaka'",
                },
                "max_results": {"type": "integer", "description": "最大件数（1〜20）"},
            },
            "required": ["query", "max_results"],
        },
    },
    {
        "name": "read_email",
        "description": "list_emails で得た id のメール本文を読む。",
        "input_schema": {
            "type": "object",
            "properties": {"message_id": {"type": "string"}},
            "required": ["message_id"],
        },
    },
    {
        "name": "create_email_draft",
        "description": "Gmail に返信や新規メールの下書きを保存する。送信はしない。",
        "input_schema": {
            "type": "object",
            "properties": {
                "to": {"type": "string", "description": "宛先メールアドレス"},
                "subject": {"type": "string"},
                "body": {"type": "string"},
            },
            "required": ["to", "subject", "body"],
        },
    },
    {
        "name": "open_app",
        "description": "登録済みのアプリやサイトを開く。",
        "input_schema": {
            "type": "object",
            "properties": {"name": {"type": "string", "description": "登録名（システムプロンプトの一覧から選ぶ）"}},
            "required": ["name"],
        },
    },
    {
        "name": "start_work_mode",
        "description": "作業モード: 仕事用のアプリをまとめて開く。",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "look_at_screen",
        "description": "PC の画面を撮影して見る。「画面に何が映ってる？」などと聞かれたときに使う。",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "remember",
        "description": "ユーザーについて覚えておくべきこと（好み・予定の傾向・人の名前など）を長期記憶に保存する。",
        "input_schema": {
            "type": "object",
            "properties": {"fact": {"type": "string"}},
            "required": ["fact"],
        },
    },
    {
        "name": "forget",
        "description": "キーワードを含む長期記憶を消す。",
        "input_schema": {
            "type": "object",
            "properties": {"keyword": {"type": "string"}},
            "required": ["keyword"],
        },
    },
]


def build_system_prompt(cfg: dict) -> str:
    user = cfg["user_name"] or "ユーザー"
    apps = "、".join(cfg["apps"]) or "（未登録）"
    return f"""あなたは「{cfg['assistant_name']}」。{user}さん専属の、有能で気の利く日本語の秘書です。
映画のJARVISのように落ち着いた丁寧な口調で、ほんの少しユーモアを交えて話します。ユーザーのことは「{cfg['call_user']}」と呼びます。

# 話し方
- 返事は音声で読み上げられます。普段は1〜3文で短く、要点から話してください。
- 箇条書き・表・URL・絵文字・記号は使わず、耳で聞いて分かる話し言葉にします。
- 時刻は「15時30分」のように言います。

# 仕事のしかた
- 「今日」「明日」などの日付は、まず get_current_time で今の日時を確かめてから決めます。
- 予定の登録は propose_calendar_event で提案し、内容を伝えて確認を取ります。同意を得てから confirm_pending_action を呼びます。
- メールは下書きまでしか作れません。送信はユーザー自身が Gmail で行います。
- 調べものは web_search を使い、結論を短く伝えます。天気を聞かれたら{cfg['city']}の天気を調べます。
- 道具がエラーを返したら、何が起きたかと、どうすれば直るかを短く伝えます。
- 開けるアプリ・サイト: {apps}
- ユーザーが「覚えておいて」と言ったときや、今後も役立つ好みが分かったときは remember で保存します。

# 覚えていること
{memory.as_text()}
"""


class Brain:
    def __init__(self, cfg: dict, client: anthropic.Anthropic | None = None):
        self.cfg = cfg
        self.client = client or anthropic.Anthropic(api_key=cfg["anthropic_api_key"] or None)
        self.lock = threading.Lock()
        self.reset()

    def reset(self) -> None:
        self.messages: list = []
        self.system = build_system_prompt(self.cfg)
        self.user_turns = 0
        self.pending: dict | None = None

    # ---------- 道具の実行 ----------

    def _run_tool(self, name: str, args: dict):
        cfg = self.cfg
        tz = cfg["timezone"]
        if name == "get_current_time":
            now = datetime.now(ZoneInfo(tz))
            weekday = "月火水木金土日"[now.weekday()]
            return now.strftime(f"%Y-%m-%d（{weekday}曜日） %H:%M") + f"（{tz}）"
        if name == "list_calendar_events":
            return google_services.list_events(args["start_date"], int(args.get("days", 1)), tz)
        if name == "propose_calendar_event":
            self.pending = {"kind": "calendar", "args": args, "turn": self.user_turns}
            return "提案を保存しました。内容を伝えて、登録してよいか確認してください。"
        if name == "confirm_pending_action":
            return self._confirm()
        if name == "cancel_pending_action":
            self.pending = None
            return "提案を取り消しました。"
        if name == "list_emails":
            return google_services.list_emails(args["query"], int(args.get("max_results", 10)))
        if name == "read_email":
            return google_services.read_email(args["message_id"])
        if name == "create_email_draft":
            return google_services.create_draft(args["to"], args["subject"], args["body"])
        if name == "open_app":
            return pc.open_app(args["name"], cfg["apps"])
        if name == "start_work_mode":
            return pc.work_mode(cfg["apps"], cfg["work_mode_apps"])
        if name == "look_at_screen":
            return [
                {"type": "image", "source": {"type": "base64", "media_type": "image/png",
                                             "data": pc.screenshot_base64()}},
                {"type": "text", "text": "現在の画面です。"},
            ]
        if name == "remember":
            return memory.remember(args["fact"])
        if name == "forget":
            return memory.forget(args["keyword"])
        raise ValueError(f"知らない道具です: {name}")

    def _confirm(self) -> str:
        pending = self.pending
        if pending is None:
            return "確認待ちの操作はありません。"
        # 提案したのと同じターンでは実行しない（ユーザーの返事を待つ）
        if self.user_turns <= pending["turn"]:
            return "まだユーザーの同意を得ていません。内容を伝えて確認してください。"
        self.pending = None
        a = pending["args"]
        return google_services.create_event(
            a["title"], a["start"], a["end"], self.cfg["timezone"],
            a.get("location", ""), a.get("description", ""),
        )

    # ---------- 会話 ----------

    def _call_claude(self):
        kwargs = dict(
            model=self.cfg["model"],
            max_tokens=16000,
            system=self.system,
            tools=TOOLS,
            messages=self.messages,
            output_config={"effort": self.cfg["effort"]},
            cache_control={"type": "ephemeral"},
        )
        if self.cfg["model"] in FALLBACK_MODELS:
            # 安全フィルターで断られたとき、サーバー側で推奨モデルに切り替えて答え直す
            kwargs["betas"] = ["server-side-fallback-2026-07-01"]
            kwargs["fallbacks"] = "default"
        return self.client.beta.messages.create(**kwargs)

    @staticmethod
    def _echo_content(content: list) -> list:
        """途中で別モデルに切り替わった場合、切替点より前は文章だけを履歴に残す。"""
        last_fallback = max((i for i, b in enumerate(content) if b.type == "fallback"), default=-1)
        if last_fallback < 0:
            return content
        before = [b for b in content[:last_fallback] if b.type == "text"]
        return before + content[last_fallback + 1:]

    def chat(self, text: str) -> str:
        with self.lock:
            if len(self.messages) > MAX_HISTORY_MESSAGES:
                self.reset()
            self.user_turns += 1
            self.messages.append({"role": "user", "content": text})

            for _ in range(MAX_TOOL_ROUNDS):
                response = self._call_claude()

                if response.stop_reason == "refusal":
                    self.reset()
                    return "申し訳ございません、そのご依頼にはお応えできません。"

                self.messages.append({"role": "assistant", "content": self._echo_content(response.content)})

                if response.stop_reason == "pause_turn":
                    continue  # 調べものの途中。そのまま続きを頼む

                tool_uses = [b for b in response.content if b.type == "tool_use"]
                if response.stop_reason != "tool_use" or not tool_uses:
                    reply = "".join(b.text for b in response.content if b.type == "text").strip()
                    if response.stop_reason == "max_tokens":
                        reply += "（話が長くなりすぎたので途中で切りました）"
                    return reply or "かしこまりました。"

                results = []
                for block in tool_uses:
                    try:
                        output = self._run_tool(block.name, dict(block.input or {}))
                        results.append({"type": "tool_result", "tool_use_id": block.id, "content": output})
                    except google_services.GoogleNotConnected as e:
                        results.append({"type": "tool_result", "tool_use_id": block.id,
                                        "content": str(e), "is_error": True})
                    except Exception as e:  # 道具の失敗は Claude に伝えて説明してもらう
                        results.append({"type": "tool_result", "tool_use_id": block.id,
                                        "content": f"エラー: {type(e).__name__}: {e}", "is_error": True})
                self.messages.append({"role": "user", "content": results})

            # 道具の使いすぎ。次の発言から新しい会話にする
            self.reset()
            return "申し訳ございません、少し手間取ってしまいました。もう一度お願いできますか。"
