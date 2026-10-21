# ジャービス — あなた専用の AI 秘書（Windows 用）

話しかけると日本語の声で答えてくれる秘書です。頭脳には Claude を使っています。

**できること**
- 🗓️ **予定**：Google カレンダーの予定を読み上げたり、登録したりする（登録前に必ず確認します）
- 📧 **メール**：Gmail の未読を要約したり、返信の下書きを作ったりする（勝手に送信はしません）
- 🔎 **調べもの**：ネットで調べて要点を話す（天気・ニュースなど）
- 💻 **PC 操作**：アプリを開く、「作業モード」で仕事用アプリをまとめて開く、画面に映っているものを説明する
- 🧠 **記憶**：「覚えておいて」と言われたことを忘れない
- 👏 **拍手で起動**（おまけ）：手を2回叩くと立ち上がる

---

## 1. 準備するもの

| もの | 入手先 | お金 |
|---|---|---|
| Python | https://www.python.org/downloads/ （インストール時に **「Add python.exe to PATH」にチェック**） | 無料 |
| Google Chrome | https://www.google.com/chrome/ | 無料 |
| Anthropic の API キー | https://console.anthropic.com → 「API Keys」→「Create Key」 | 使った分だけ（下の「料金」を参照） |
| ElevenLabs のキー（なくてもOK） | https://elevenlabs.io | 無料枠あり |

> ElevenLabs が無くても、Windows に入っている日本語の声で話します。もっと自然な声にしたいときだけ使ってください。

## 2. ダウンロードとセットアップ

1. このページの緑の **「Code」→「Download ZIP」** でダウンロードし、好きな場所に展開します
   （Git を使う人は `git clone` でもOK）
2. フォルダの中の **`setup.bat` をダブルクリック**
   - 必要な部品が自動でインストールされます（数分かかります）
   - 最後にメモ帳で `config.json` が開きます
3. `config.json` を書き換えて保存します。最低限、次の2つだけ書けば動きます
   ```json
   "anthropic_api_key": "sk-ant-api03-xxxxxxxx",
   "user_name": "たろう",
   ```

## 3. 起動する

1. **`start.bat` をダブルクリック**
   - 黒い画面（サーバー）が開き、少しして Chrome が開きます。黒い画面は閉じないでください
2. Chrome の画面で **「起動」** を押す
3. 「マイクの使用を許可しますか？」と聞かれたら **「許可」**
4. ジャービスが挨拶したら、**「ジャービス、明日の予定は？」** のように話しかけます

| 話し方 | 使い方 |
|---|---|
| 名前で呼ぶ | 「ジャービス、〇〇して」。名前だけ呼んで、続けて用件を言ってもOK |
| 🎤 ボタン | ボタンを押してから話す（名前は不要） |
| 文字 | 入力欄に打って Enter |

止めるときは、黒い画面で `Ctrl + C` を押すか、黒い画面を閉じます。

## 4. Google と連携する（予定とメールを使うため）

初回だけ少し手間がかかりますが、一度やれば終わりです。

1. https://console.cloud.google.com を開き、Google アカウントでログイン
2. 上の「プロジェクトを選択」→ **「新しいプロジェクト」**（名前は `jarvis` など何でもOK）→ 作成
3. 左上のメニュー →「API とサービス」→ **「ライブラリ」** で次の2つを検索して、それぞれ **「有効にする」**
   - `Google Calendar API`
   - `Gmail API`
4. 「API とサービス」→ **「OAuth 同意画面」**
   - 「外部」を選んで作成。アプリ名（`jarvis`）と自分のメールアドレスを入れて保存
   - **「テストユーザー」に自分の Gmail アドレスを追加**（これを忘れるとログインできません）
5. 「API とサービス」→ **「認証情報」→「認証情報を作成」→「OAuth クライアント ID」**
   - アプリケーションの種類：**「デスクトップ アプリ」** → 作成
   - 「JSON をダウンロード」を押し、ファイル名を **`credentials.json`** に変えて、このフォルダ（`start.bat` と同じ場所）に置く
6. **`scripts\google_login.bat` をダブルクリック** → ブラウザで Google にログイン →「許可」
   - 「Google はこのアプリを確認していません」と出たら「詳細」→「jarvis（安全ではないページ）に移動」で進めます（自分で作ったアプリなので大丈夫です）
7. ジャービスを起動し直すと、画面上部が「✓ Google」になります

## 5. 自分好みにする（`config.json`）

| 項目 | 意味 |
|---|---|
| `assistant_name` | 秘書の名前 |
| `call_user` | あなたの呼び方（「ご主人様」「たろうさん」など） |
| `wake_words` | 反応する呼びかけの言葉（名前を変えたらここも変える） |
| `city` | 天気を調べる街 |
| `apps` | 「〇〇を開いて」で開けるアプリやサイト（名前: 起動するもの） |
| `work_mode_apps` | 「作業モード」でまとめて開くもの（`apps` に登録した名前で書く） |
| `model` / `effort` | 頭脳の種類と考える深さ（下の「料金」を参照） |
| `elevenlabs_api_key` / `elevenlabs_voice_id` | ElevenLabs の声を使うとき |

`apps` の例：
```json
"apps": {
  "メモ帳": "notepad.exe",
  "Spotify": "spotify:",
  "LINE": "C:\\Users\\あなた\\AppData\\Local\\LINE\\bin\\LineLauncher.exe",
  "YouTube": "https://www.youtube.com"
}
```
書き換えたら、ジャービスを起動し直してください。

## 6. 拍手で起動する（おまけ）

`start_with_clap.bat` をダブルクリックすると、サーバーが起動して拍手を待ちます。
**パンパン** と2回叩くと、Chrome でジャービスが開き、作業モードのアプリも開きます。

- 反応しにくい／物音で反応しすぎる → `scripts\clap_trigger.py` の `THRESHOLD` を調整
- PC の起動時に自動で立ち上げたい → `start_with_clap.bat` のショートカットを作り、`Win + R` →`shell:startup` で開いたフォルダに入れる

## 料金の目安

ジャービスの頭脳（Claude）は、使った分だけ料金がかかります。

| `model` の設定 | 特徴 | 1日30回くらい話した場合の目安 |
|---|---|---|
| `claude-opus-5-5`（最初の設定） | いちばん賢い。予定やメールの扱いが的確 | 月 2,000〜4,000 円くらい |
| `claude-sonnet-5-5` | 賢さと安さのバランス型 | 月 1,000〜2,000 円くらい |
| `claude-haiku-5-5` | とても安くて速い。簡単な会話向き | 月 100 円前後 |

- 目安は会話の長さや、メールを読む量によって変わります
- console.anthropic.com の「Billing」で、上限額（Spend limit）を決めておくと安心です
- 画面を見る機能（look_at_screen）は画像を送るので、1回あたりの料金が少し高めです

## 困ったとき

| 症状 | 対処 |
|---|---|
| `setup.bat` で「Python が見つかりません」 | Python を入れ直し、「Add python.exe to PATH」にチェック |
| 「APIキーが設定されていません」 | `config.json` の `anthropic_api_key` を確認して、起動し直す |
| 「クレジット残高が足りない」 | console.anthropic.com の「Billing」でクレジットを購入 |
| 名前を呼んでも反応しない | Chrome で開いているか、マイクを「許可」しているか確認。🎤 ボタンでも話せます |
| 「Google と未連携です」 | 「4. Google と連携する」をやる |
| 声が英語っぽい | Windows の「設定」→「時刻と言語」→「音声認識」で日本語の音声を追加 |

それでも直らないときは、黒い画面に出ているメッセージをコピーして Claude に見せてください。

## 安全のための仕組み

- **予定の登録**は、内容を読み上げてあなたが「はい」と言うまで実行されません（プログラム側でも確認しています）
- **メール**は下書きを作るだけで、送信はできません
- **アプリ**は `config.json` に登録したものしか開けません
- API キーや Google のログイン情報（`config.json`、`credentials.json`、`token.json`）は、**人に送ったりネットに上げたりしないでください**。Git で管理する場合も `.gitignore` で除外しています

---

### 開発者向け

```
jarvis/brain.py      Claude との会話と道具（ツール）の実行
jarvis/server.py     FastAPI サーバー（http://localhost:8340）
jarvis/tools/        Google カレンダー・Gmail、PC 操作、長期記憶
web/                 画面（Chrome の音声認識と読み上げを使用）
scripts/             Google ログイン、拍手で起動
tests/               テスト（pytest）
```
テスト: `.venv\Scripts\python -m pip install pytest httpx` → `.venv\Scripts\python -m pytest`
