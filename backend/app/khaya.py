"""Khaya AI (GhanaNLP) speech and translation, with an on-disk cache.

The free developer tier allows about 100 calls a month, so every translation and
synthesis result is cached by a hash of its input. Re-running a demo question costs
nothing. Speech-to-text is cached by a hash of the audio bytes.

API: https://api.khaya.ai, ``Authorization: Bearer <key>`` (same as the official
``ghana-nlp`` 0.2 client).
"""

from __future__ import annotations

import hashlib
import json
import logging
from pathlib import Path

import httpx

log = logging.getLogger("akuafo.khaya")
BASE_URL = "https://api.khaya.ai"

# Khaya language codes for the languages this app supports in its UI.
LANGUAGES = {
    "twi": "Twi (Asante)",
    "ewe": "Ewe",
    "gaa": "Ga",
    "dag": "Dagbani",
    "fat": "Fante",
}


class KhayaError(RuntimeError):
    pass


class KhayaClient:
    def __init__(self, api_key: str, cache_dir: Path, timeout: float = 45.0) -> None:
        self.api_key = api_key
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.timeout = timeout

    @property
    def enabled(self) -> bool:
        return bool(self.api_key)

    # cache helpers ----------------------------------------------------------

    def _key(self, *parts: bytes | str) -> str:
        h = hashlib.sha256()
        for p in parts:
            h.update(p if isinstance(p, bytes) else p.encode("utf-8"))
            h.update(b"\x00")
        return h.hexdigest()[:32]

    def _read(self, name: str) -> bytes | None:
        path = self.cache_dir / name
        return path.read_bytes() if path.exists() else None

    def _write(self, name: str, data: bytes) -> None:
        (self.cache_dir / name).write_bytes(data)

    def _post(self, path: str, **kwargs) -> httpx.Response:
        if not self.enabled:
            raise KhayaError("KHAYA_API_KEY is not set")
        try:
            response = httpx.post(
                f"{BASE_URL}{path}",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Accept": "application/json; charset=utf-8",
                    **kwargs.pop("headers", {}),
                },
                timeout=self.timeout,
                **kwargs,
            )
        except httpx.HTTPError as exc:
            raise KhayaError(f"Khaya request failed: {exc}") from exc
        if response.status_code >= 400:
            raise KhayaError(f"Khaya {path} returned {response.status_code}: {response.text[:200]}")
        return response

    # public API -------------------------------------------------------------

    def translate(self, text: str, source: str, target: str) -> str:
        """Translate between a local language and English, e.g. twi -> eng."""
        pair = f"{source}-{target}"
        name = f"tr-{self._key(pair, text)}.json"
        if (cached := self._read(name)) is not None:
            return json.loads(cached)["text"]
        response = self._post("/translate/v1/translate", json={"in": text, "lang": pair})
        # Decode explicitly as UTF-8 so Twi/Dagbani letters (ɛ, ɔ, ŋ, ʒ) survive.
        body = json.loads(response.content.decode("utf-8"))
        out = str(body.get("text", "") if isinstance(body, dict) else body).strip()
        log.warning("khaya translate %s content-type=%s sample=%r", pair, response.headers.get("content-type"), response.content[:60])
        self._write(name, json.dumps({"text": out}).encode("utf-8"))
        return out

    def transcribe(self, audio: bytes, language: str, content_type: str = "audio/wav") -> str:
        name = f"asr-{self._key(language, audio)}.json"
        if (cached := self._read(name)) is not None:
            return json.loads(cached)["text"]
        body = self._post(
            "/asr/v1/transcribe",
            params={"language": language},
            content=audio,
            headers={"Content-Type": content_type},
        ).json()
        out = str(body.get("text", "") if isinstance(body, dict) else body).strip()
        self._write(name, json.dumps({"text": out}).encode("utf-8"))
        return out

    def synthesize(self, text: str, language: str, speaker: str = "female") -> bytes:
        name = f"tts-{self._key(language, speaker, text)}.wav"
        if (cached := self._read(name)) is not None:
            return cached
        audio = self._post(
            "/tts/v1/synthesize", json={"text": text, "language": language, "speaker_id": speaker}
        ).content
        self._write(name, audio)
        return audio
