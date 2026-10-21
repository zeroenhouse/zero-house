"""ElevenLabs で声を作る。キーが無ければブラウザの読み上げ（無料）を使う。"""

import base64

import requests

ELEVENLABS_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"


def synthesize(text: str, cfg: dict) -> str | None:
    """MP3 を base64 で返す。使えないときは None（ブラウザ側で読み上げる）。"""
    key, voice = cfg.get("elevenlabs_api_key"), cfg.get("elevenlabs_voice_id")
    if not key or not voice or not text:
        return None
    try:
        resp = requests.post(
            ELEVENLABS_URL.format(voice_id=voice),
            headers={"xi-api-key": key, "accept": "audio/mpeg"},
            json={"text": text, "model_id": "eleven_multilingual_v2"},
            timeout=30,
        )
        resp.raise_for_status()
    except requests.RequestException as e:
        print(f"[TTS] ElevenLabs が使えなかったのでブラウザの声で読み上げます: {e}")
        return None
    return base64.standard_b64encode(resp.content).decode()
