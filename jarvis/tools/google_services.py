"""Google カレンダーと Gmail の操作。

初回だけ scripts/google_login.py でログインすると token.json が作られ、
以降はそれを使ってアクセスします。
"""

import base64
import html
import re
from datetime import datetime, timedelta
from email.mime.text import MIMEText
from zoneinfo import ZoneInfo

from jarvis.config import ROOT

SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.compose",
]
CREDENTIALS_PATH = ROOT / "credentials.json"
TOKEN_PATH = ROOT / "token.json"

MAX_EMAIL_BODY_CHARS = 8000


class GoogleNotConnected(Exception):
    pass


def login() -> None:
    """ブラウザで Google にログインして token.json を作る（初回のみ）。"""
    from google_auth_oauthlib.flow import InstalledAppFlow

    if not CREDENTIALS_PATH.exists():
        raise GoogleNotConnected(
            f"{CREDENTIALS_PATH.name} が見つかりません。README の「Google と連携する」を見てください。"
        )
    flow = InstalledAppFlow.from_client_secrets_file(str(CREDENTIALS_PATH), SCOPES)
    creds = flow.run_local_server(port=0)
    TOKEN_PATH.write_text(creds.to_json(), encoding="utf-8")


def _credentials():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials

    if not TOKEN_PATH.exists():
        raise GoogleNotConnected(
            "Google と未連携です。scripts\\google_login.bat を実行してログインしてください。"
        )
    creds = Credentials.from_authorized_user_file(str(TOKEN_PATH), SCOPES)
    if not creds.valid:
        if creds.expired and creds.refresh_token:
            creds.refresh(Request())
            TOKEN_PATH.write_text(creds.to_json(), encoding="utf-8")
        else:
            raise GoogleNotConnected(
                "Google のログインが切れています。scripts\\google_login.bat をもう一度実行してください。"
            )
    return creds


def _service(name: str, version: str):
    from googleapiclient.discovery import build

    return build(name, version, credentials=_credentials(), cache_discovery=False)


# ---------- カレンダー ----------

def list_events(start_date: str, days: int, timezone: str) -> str:
    tz = ZoneInfo(timezone)
    start = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=tz)
    end = start + timedelta(days=max(1, min(days, 31)))
    result = (
        _service("calendar", "v3")
        .events()
        .list(
            calendarId="primary",
            timeMin=start.isoformat(),
            timeMax=end.isoformat(),
            singleEvents=True,
            orderBy="startTime",
            maxResults=50,
        )
        .execute()
    )
    events = result.get("items", [])
    if not events:
        return "この期間に予定はありません。"
    lines = []
    for ev in events:
        s = ev["start"].get("dateTime", ev["start"].get("date"))
        e = ev["end"].get("dateTime", ev["end"].get("date"))
        line = f"- {s} 〜 {e}: {ev.get('summary', '(タイトルなし)')}"
        if ev.get("location"):
            line += f"（場所: {ev['location']}）"
        lines.append(line)
    return "\n".join(lines)


def create_event(title: str, start: str, end: str, timezone: str,
                 location: str = "", description: str = "") -> str:
    body = {
        "summary": title,
        "start": {"dateTime": start, "timeZone": timezone},
        "end": {"dateTime": end, "timeZone": timezone},
    }
    if location:
        body["location"] = location
    if description:
        body["description"] = description
    ev = _service("calendar", "v3").events().insert(calendarId="primary", body=body).execute()
    return f"予定を登録しました: {ev.get('summary')}（{start} 〜 {end}）"


# ---------- Gmail ----------

def _header(headers: list, name: str) -> str:
    for h in headers:
        if h["name"].lower() == name.lower():
            return h["value"]
    return ""


def list_emails(query: str, max_results: int) -> str:
    gmail = _service("gmail", "v1")
    resp = gmail.users().messages().list(
        userId="me", q=query, maxResults=max(1, min(max_results, 20))
    ).execute()
    ids = [m["id"] for m in resp.get("messages", [])]
    if not ids:
        return "該当するメールはありません。"
    lines = []
    for mid in ids:
        msg = gmail.users().messages().get(
            userId="me", id=mid, format="metadata",
            metadataHeaders=["From", "Subject", "Date"],
        ).execute()
        headers = msg["payload"].get("headers", [])
        lines.append(
            f"- id={mid} | {_header(headers, 'Date')} | 差出人: {_header(headers, 'From')} | "
            f"件名: {_header(headers, 'Subject')} | 冒頭: {html.unescape(msg.get('snippet', ''))}"
        )
    return "\n".join(lines)


def _decode(data: str) -> str:
    return base64.urlsafe_b64decode(data.encode()).decode("utf-8", errors="replace")


def _extract_body(payload: dict) -> str:
    """text/plain を優先して本文を取り出す。無ければ HTML からタグを除く。"""
    plain, htm = [], []

    def walk(part):
        mime = part.get("mimeType", "")
        data = part.get("body", {}).get("data")
        if data and mime == "text/plain":
            plain.append(_decode(data))
        elif data and mime == "text/html":
            htm.append(_decode(data))
        for sub in part.get("parts", []) or []:
            walk(sub)

    walk(payload)
    if plain:
        return "\n".join(plain)
    if htm:
        text = re.sub(r"<(script|style).*?</\1>", "", "\n".join(htm), flags=re.S | re.I)
        text = re.sub(r"<[^>]+>", " ", text)
        return re.sub(r"\s+\n", "\n", html.unescape(text)).strip()
    return ""


def read_email(message_id: str) -> str:
    msg = _service("gmail", "v1").users().messages().get(
        userId="me", id=message_id, format="full"
    ).execute()
    headers = msg["payload"].get("headers", [])
    body = _extract_body(msg["payload"])
    note = ""
    if len(body) > MAX_EMAIL_BODY_CHARS:
        body = body[:MAX_EMAIL_BODY_CHARS]
        note = f"\n（本文が長いため最初の {MAX_EMAIL_BODY_CHARS} 文字だけ表示しています）"
    return (
        f"差出人: {_header(headers, 'From')}\n宛先: {_header(headers, 'To')}\n"
        f"日時: {_header(headers, 'Date')}\n件名: {_header(headers, 'Subject')}\n\n{body}{note}"
    )


def create_draft(to: str, subject: str, body: str) -> str:
    mime = MIMEText(body, "plain", "utf-8")
    mime["to"] = to
    mime["subject"] = subject
    raw = base64.urlsafe_b64encode(mime.as_bytes()).decode()
    _service("gmail", "v1").users().drafts().create(
        userId="me", body={"message": {"raw": raw}}
    ).execute()
    return f"下書きを保存しました（宛先: {to} / 件名: {subject}）。送信は Gmail で確認してから行ってください。"
