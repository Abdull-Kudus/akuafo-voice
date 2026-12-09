"""API and retrieval tests. They use the bundled sample corpus and need no API keys."""

import dataclasses
import random

import pytest
from fastapi.testclient import TestClient

from app import main
from app.answer import FALLBACK_UNSURE, generate_answer
from app.corpus import clean_rows, is_farming
from app.retriever import Retriever
from scripts.evaluate import corrupt


@pytest.fixture(scope="module")
def client():
    return TestClient(main.app)


def test_health_reports_sample_corpus(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["documents"] >= 20
    assert "twi" in body["languages"]


def test_ask_english_returns_grounded_answer(client):
    r = client.post("/api/ask", json={"question": "Why are there holes in my maize leaves with caterpillars inside?"})
    assert r.status_code == 200
    body = r.json()
    assert "Armyworm" in body["sources"][0]["answer"]
    assert body["mode"] == "extractive"  # no OpenRouter key in tests
    assert body["answer_english"] == body["sources"][0]["answer"]


def test_ask_local_language_without_khaya_key_is_503(client, monkeypatch):
    monkeypatch.setattr(main, "settings", dataclasses.replace(main.settings, khaya_api_key=""))
    r = client.post("/api/ask", json={"question": "Me cocoa nhaban rete", "language": "twi"})
    assert r.status_code == 503


def test_unknown_language_is_rejected(client):
    r = client.post("/api/ask", json={"question": "What is this?", "language": "xyz"})
    assert r.status_code == 422


def test_short_question_is_rejected(client):
    assert client.post("/api/ask", json={"question": "hi"}).status_code == 422


def test_voice_without_key_is_503(client, monkeypatch):
    monkeypatch.setattr(main, "settings", dataclasses.replace(main.settings, khaya_api_key=""))
    r = client.post("/api/voice", files={"audio": ("q.wav", b"RIFF0000", "audio/wav")}, data={"language": "twi"})
    assert r.status_code == 503


def test_off_topic_question_gets_unsure_answer():
    items = clean_rows([{"question": "Why do my yams rot in storage?", "answer": "Yams breathe and need a ventilated barn to stop rot."}])
    hits = Retriever(items).search("Who won the football match yesterday?", k=1)
    answer, mode = generate_answer("Who won?", hits, api_key="", model="x")
    assert answer == FALLBACK_UNSURE and mode == "extractive"


def test_cleaning_drops_off_topic_and_duplicates():
    rows = [
        {"question": "Why must I build mounds before planting yams?", "answer": "Mounds give yam tubers loose soil to grow."},
        {"question": "Why must I build mounds before planting yams?", "answer": "Duplicate question about yam mounds and soil."},
        {"question": "How do I become a transport officer quickly?", "answer": "Apply to the office and wait for the interview."},
    ]
    assert len(clean_rows(rows)) == 1
    assert not is_farming("How do I become a transport officer?", "Apply to the office.")


def test_retriever_tolerates_spelling_noise():
    items = clean_rows(
        [
            {"question": "Why does cassava rot when my field is waterlogged?", "answer": "Cassava roots need air in the soil to stay healthy."},
            {"question": "Why do tomato flowers fall off?", "answer": "Heat and dry soil stress the tomato plant."},
            {"question": "Why should I clean my grains before selling?", "answer": "Buyers pay more for clean grain."},
        ]
    )
    r = Retriever(items)
    noisy = corrupt("Why does cassava rot when my field is waterlogged?", 0.1, random.Random(1))
    assert r.search(noisy, k=1)[0].item.question.startswith("Why does cassava")


def test_glossary_rescues_mistranslated_crop(client, monkeypatch):
    """Khaya once returned 'Why is my syphilis located in the museum?' for a Twi yam question."""

    class FakeKhaya:
        enabled = True

        def translate(self, text, source, target):
            return "Why is my syphilis located in the museum?" if target == "eng" else "Twi answer"

        def synthesize(self, text, language, speaker="female"):
            return b"RIFF"

    monkeypatch.setattr(main, "khaya", lambda: FakeKhaya())
    r = client.post("/api/ask", json={"question": "Dɛn nti na me bayerɛ porɔw wɔ baabi a wɔkora?", "language": "twi"})
    body = r.json()
    assert r.status_code == 200
    assert "yam" in body["glossary_terms"]
    assert "yam" in body["sources"][0]["question"].lower()
    assert body["answer_local"] == "Twi answer"


def test_text_answer_survives_tts_failure(client, monkeypatch):
    from app.khaya import KhayaError

    class NoSpeech:
        enabled = True

        def translate(self, text, source, target):
            return "Why do my yams rot in storage?" if target == "eng" else "Dagbani answer"

        def synthesize(self, text, language, speaker="female"):
            raise KhayaError("tts not supported")

    monkeypatch.setattr(main, "khaya", lambda: NoSpeech())
    body = client.post("/api/ask", json={"question": "nyuli question here", "language": "dag", "speak": True}).json()
    assert body["answer_local"] == "Dagbani answer"
    assert body["audio_base64"] is None
    assert any("Spoken audio" in n for n in body["notes"])
