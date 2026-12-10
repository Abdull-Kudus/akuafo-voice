"""Akuafo Voice API.

POST /api/ask    text question (English or a local language) -> answer + sources
POST /api/voice  recorded question in a local language -> transcript, answer, Twi audio
GET  /api/audio/{id}  synthesized answer audio
GET  /api/health      status, corpus size and which services are configured
"""

from __future__ import annotations

import base64
import logging
import json
import os
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .answer import generate_answer, llm_config
from .config import get_settings
from .corpus import load_corpus
from .glossary import GREETING_REPLY, glossary_terms, is_greeting
from .khaya import LANGUAGES, KhayaClient, KhayaError
from .retriever import Retriever

log = logging.getLogger("akuafo")
settings = get_settings()

app = FastAPI(title="Akuafo Voice", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

MAX_AUDIO_BYTES = 5 * 1024 * 1024


@lru_cache(maxsize=1)
def state():
    items, source = load_corpus(settings.corpus_path, settings.sample_path)
    return Retriever(items), source


def khaya() -> KhayaClient:
    return KhayaClient(settings.khaya_api_key, settings.cache_dir)


class Source(BaseModel):
    id: str
    question: str
    answer: str
    category: str
    score: float


class Turn(BaseModel):
    q: str = Field(max_length=600)
    a: str = Field(max_length=1500)


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=600)
    language: str = Field(default="eng", description="'eng' or a Khaya code such as 'twi'")
    speak: bool = False
    history: list[Turn] = Field(default_factory=list, max_length=6, description="Earlier turns, in English")


class AskResponse(BaseModel):
    question: str
    question_english: str
    answer_english: str
    answer_local: str | None = None
    audio_base64: str | None = None
    language: str
    mode: str
    sources: list[Source]
    glossary_terms: list[str] = []
    notes: list[str] = []


def _parse_history(raw: str) -> list[tuple[str, str]]:
    """History arrives as a JSON list of {"q", "a"} in multipart voice requests."""
    try:
        items = json.loads(raw or "[]")
        return [(str(t["q"])[:600], str(t["a"])[:1500]) for t in items[-6:] if isinstance(t, dict)]
    except (ValueError, KeyError, TypeError):
        return []


def _llm():
    return llm_config(settings.groq_api_key, settings.groq_model, settings.openrouter_api_key, settings.openrouter_model)


def _answer(
    question_en: str,
    extra_terms: list[str] | None = None,
    history: list[tuple[str, str]] | None = None,
    original: str = "",
    language: str = "eng",
) -> tuple[str, str, list[Source]]:
    if is_greeting(original or question_en, language):
        return GREETING_REPLY, "greeting", []
    retriever, _ = state()
    # Glossary terms from the farmer's own words guard against mistranslated crop names.
    query = " ".join([question_en, *(extra_terms or [])])
    hits = retriever.search(query, k=settings.top_k)
    text, mode = generate_answer(question_en, hits, _llm(), history, extra_terms, original)
    sources = [
        Source(id=h.item.id, question=h.item.question, answer=h.item.answer, category=h.item.category, score=round(h.score, 3))
        for h in hits
    ]
    return text, mode, sources


def _localise(answer_en: str, language: str, speak: bool, notes: list[str]) -> tuple[str | None, str | None]:
    """Translate the English answer into the farmer's language and optionally speak it."""
    if language == "eng":
        return None, None
    client = khaya()
    if not client.enabled:
        notes.append("Set KHAYA_API_KEY to translate and speak answers in local languages.")
        return None, None
    try:
        local = client.translate(answer_en, "eng", language)
    except KhayaError as exc:
        log.warning("khaya translate failed: %s", exc)
        notes.append("Translation service is unavailable right now; showing the English answer.")
        return None, None
    if not speak:
        return local, None
    try:
        # Keep the written answer even if speech isn't available for this language.
        return local, base64.b64encode(client.synthesize(local, language)).decode()
    except KhayaError as exc:
        log.warning("khaya tts failed: %s", exc)
        notes.append("Spoken audio isn't available for this language yet; the answer is shown as text.")
        return local, None


@app.on_event("startup")
def warm_up() -> None:
    # Build the search index before the first request so health checks reflect readiness.
    state()


@app.get("/api/health")
def health():
    retriever, source = state()
    return {
        "status": "ok",
        "corpus": source,
        "documents": len(retriever.items),
        "khaya": bool(settings.khaya_api_key),
        "llm": _llm() is not None,
        "languages": LANGUAGES,
    }


@app.post("/api/ask", response_model=AskResponse)
def ask(req: AskRequest):
    language = req.language.lower()
    if language != "eng" and language not in LANGUAGES:
        raise HTTPException(422, f"Unsupported language '{language}'.")
    notes: list[str] = []
    question_en = req.question
    if language != "eng":
        client = khaya()
        if not client.enabled:
            raise HTTPException(503, "Local-language questions need KHAYA_API_KEY on the server.")
        try:
            question_en = client.translate(req.question, language, "eng")
        except KhayaError as exc:
            raise HTTPException(502, str(exc)) from exc
    terms = glossary_terms(req.question, language) if language != "eng" else []
    history = [(t.q, t.a) for t in req.history]
    answer_en, mode, sources = _answer(question_en, terms, history, req.question, language)
    local, audio = _localise(answer_en, language, req.speak, notes)
    return AskResponse(
        question=req.question,
        question_english=question_en,
        answer_english=answer_en,
        answer_local=local,
        audio_base64=audio,
        language=language,
        mode=mode,
        sources=sources,
        glossary_terms=terms,
        notes=notes,
    )


@app.post("/api/voice", response_model=AskResponse)
async def voice(audio: UploadFile = File(...), language: str = Form("twi"), history: str = Form("[]")):
    language = language.lower()
    if language not in LANGUAGES:
        raise HTTPException(422, f"Unsupported language '{language}'.")
    data = await audio.read()
    if not data:
        raise HTTPException(422, "Empty recording.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording is too long; keep questions under about a minute.")
    client = khaya()
    if not client.enabled:
        raise HTTPException(503, "Voice questions need KHAYA_API_KEY on the server.")
    try:
        transcript = client.transcribe(data, language, audio.content_type or "audio/wav")
        if not transcript:
            raise HTTPException(422, "Could not hear a question. Please try again closer to the microphone.")
        question_en = client.translate(transcript, language, "eng")
    except KhayaError as exc:
        raise HTTPException(502, str(exc)) from exc
    notes: list[str] = []
    terms = glossary_terms(transcript, language)
    answer_en, mode, sources = _answer(question_en, terms, _parse_history(history), transcript, language)
    local, audio_b64 = _localise(answer_en, language, True, notes)
    return AskResponse(
        question=transcript,
        question_english=question_en,
        answer_english=answer_en,
        answer_local=local,
        audio_base64=audio_b64,
        language=language,
        mode=mode,
        sources=sources,
        glossary_terms=terms,
        notes=notes,
    )


# In production the built React app (frontend/dist) is served from the same origin.
STATIC_DIR = Path(os.getenv("STATIC_DIR", str(Path(__file__).resolve().parents[2] / "frontend" / "dist")))
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="frontend")
