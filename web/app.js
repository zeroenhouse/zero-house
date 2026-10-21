// Jarvis の画面。音声認識と読み上げはブラウザ（Chrome）の機能を使う。

const $ = (id) => document.getElementById(id);
const orb = $("orb"), statusEl = $("status"), log = $("log");

let config = { assistant_name: "ジャービス", wake_words: ["ジャービス"] };
let started = false;
let busy = false;          // 考え中 or 話し中
let pushToTalk = false;    // 🎤ボタンで話している最中
let awakeUntil = 0;        // 名前を呼ばれてから、この時刻までは名前なしで聞く
let recognition = null;
let recognizing = false;

const WAKE_WINDOW_MS = 8000;

// ---------- 表示 ----------

function setState(state, text) {
  orb.className = state;
  if (text !== undefined) statusEl.textContent = text;
}

function addLog(who, text) {
  const div = document.createElement("div");
  div.className = `msg ${who}`;
  div.textContent = text;
  log.prepend(div);
}

function idleText() {
  return $("wake").checked
    ? `「${config.wake_words[0]}」と呼びかけてください`
    : "🎤ボタンを押して話してください";
}

// ---------- 読み上げ ----------

function pickJapaneseVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("ja"));
  const preferred = ["Nanami", "Google 日本語", "Keita", "Ayumi", "Haruka"];
  for (const name of preferred) {
    const v = voices.find((v) => v.name.includes(name));
    if (v) return v;
  }
  return voices[0] || null;
}

function speak(text, audioB64) {
  return new Promise((resolve) => {
    if (audioB64) {
      const audio = new Audio(`data:audio/mpeg;base64,${audioB64}`);
      audio.onended = resolve;
      audio.onerror = resolve;
      audio.play().catch(resolve);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    const voice = pickJapaneseVoice();
    if (voice) u.voice = voice;
    u.rate = 1.05;
    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}

// ---------- サーバーとのやりとり ----------

async function send(path, body) {
  busy = true;
  stopListening();
  setState("thinking", "考えています…");
  let data;
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await res.json();
    if (!data.reply) data = { reply: "サーバーでエラーが起きました。黒い画面のメッセージを確認してください。" };
  } catch (e) {
    data = { reply: "サーバーに接続できません。黒い画面（サーバー）が開いているか確認してください。" };
  }
  addLog("jarvis", data.reply);
  setState("speaking", "話しています…");
  await speak(data.reply, data.audio);
  busy = false;
  setState("listening", idleText());
  startListening();
}

function ask(text) {
  text = text.trim();
  if (!text) return;
  addLog("user", text);
  send("/api/chat", { text });
}

// ---------- 音声認識 ----------

function stripWakeWord(text) {
  const lower = text.toLowerCase();
  for (const w of config.wake_words) {
    const i = lower.indexOf(w.toLowerCase());
    if (i >= 0) return { found: true, rest: text.slice(i + w.length).replace(/^[、。,.!！?？\s]+/, "") };
  }
  return { found: false, rest: text };
}

function handleFinal(text) {
  if (pushToTalk || !$("wake").checked) {
    pushToTalk = false;
    $("mic").classList.remove("recording");
    ask(text);
    return;
  }
  const { found, rest } = stripWakeWord(text);
  if (found && rest) {
    ask(rest);
  } else if (found) {
    awakeUntil = Date.now() + WAKE_WINDOW_MS;
    setState("awake", "はい、どうぞ");
  } else if (Date.now() < awakeUntil) {
    awakeUntil = 0;
    ask(text);
  }
}

function setupRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    addLog("system", "このブラウザは音声認識に対応していません。Google Chrome で開いてください。文字入力は使えます。");
    return null;
  }
  const r = new SR();
  r.lang = "ja-JP";
  r.continuous = true;
  r.interimResults = true;
  r.onstart = () => { recognizing = true; };
  r.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const text = res[0].transcript.trim();
      if (!res.isFinal) {
        if (pushToTalk || Date.now() < awakeUntil) statusEl.textContent = text;
        continue;
      }
      if (text && !busy) handleFinal(text);
    }
  };
  r.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      addLog("system", "マイクが許可されていません。アドレスバー左のアイコンからマイクを「許可」にしてください。");
      $("wake").checked = false;
    }
  };
  r.onend = () => {
    recognizing = false;
    // 話し中・考え中でなければ聞き取りを再開する
    if (started && !busy && ($("wake").checked || pushToTalk)) startListening();
  };
  return r;
}

function startListening() {
  if (!recognition || recognizing || busy) return;
  if (!$("wake").checked && !pushToTalk) return;
  try { recognition.start(); } catch (e) { /* すでに開始している */ }
}

function stopListening() {
  if (recognition && recognizing) recognition.stop();
}

// ---------- ボタン ----------

$("start").onclick = async () => {
  started = true;
  $("start").disabled = true;
  $("mic").disabled = $("reset").disabled = $("text").disabled = false;
  speechSynthesis.getVoices(); // 声の一覧を読み込ませる
  recognition = setupRecognition();
  await send("/api/greet");
};

$("mic").onclick = () => {
  if (busy) return;
  if (pushToTalk) {
    pushToTalk = false;
    $("mic").classList.remove("recording");
    stopListening();
    return;
  }
  pushToTalk = true;
  $("mic").classList.add("recording");
  setState("awake", "聞いています…");
  stopListening();
  setTimeout(startListening, 200);
};

$("wake").onchange = () => {
  if (!started || busy) return;
  setState("listening", idleText());
  $("wake").checked ? startListening() : stopListening();
};

$("reset").onclick = async () => {
  await fetch("/api/reset", { method: "POST" });
  log.innerHTML = "";
  addLog("system", "会話をリセットしました（覚えたことは残っています）");
};

$("form").onsubmit = (e) => {
  e.preventDefault();
  if (busy) return;
  ask($("text").value);
  $("text").value = "";
};

// ---------- 起動時 ----------

fetch("/api/status").then((r) => r.json()).then((s) => {
  config = s;
  $("name").textContent = s.assistant_name.toUpperCase();
  document.title = s.assistant_name;
  const badges = [
    s.has_api_key ? "✓ Claude" : "✗ APIキー未設定",
    s.google_connected ? "✓ Google" : "✗ Google 未連携",
    s.elevenlabs ? "✓ ElevenLabs の声" : "ブラウザの声",
  ];
  $("badges").textContent = badges.join("　");
}).catch(() => {});
