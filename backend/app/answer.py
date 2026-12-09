"""Write the final answer from retrieved passages.

With an OpenRouter key, an LLM writes a short answer grounded only in the retrieved
passages. Without one (or if the call fails), the best-matching answer is returned
as-is, so the app still works offline and in tests.
"""

from __future__ import annotations

import httpx

from .retriever import Hit

# Below this cosine similarity the corpus probably does not cover the question.
MIN_SCORE = 0.12

SYSTEM_PROMPT = (
    "You are Akuafo Voice, an assistant for smallholder farmers in Ghana. "
    "Answer ONLY from the numbered farming notes provided. Use simple English in at most "
    "3 short sentences, because your answer will be translated into a local language and "
    "read aloud. Give practical steps when the notes contain them. If the notes do not "
    "answer the question, say you are not sure and suggest asking an agricultural "
    "extension officer. Never invent chemical names or doses."
)

FALLBACK_UNSURE = (
    "I am not sure about this one. Please ask your local agricultural extension officer for advice."
)


def build_context(hits: list[Hit]) -> str:
    return "\n".join(f"[{i + 1}] Q: {h.item.question}\n    A: {h.item.answer}" for i, h in enumerate(hits))


def extractive_answer(hits: list[Hit]) -> str:
    if not hits or hits[0].score < MIN_SCORE:
        return FALLBACK_UNSURE
    return hits[0].item.answer


def generate_answer(question: str, hits: list[Hit], api_key: str, model: str, timeout: float = 30.0) -> tuple[str, str]:
    """Return (answer, mode) where mode is "llm" or "extractive"."""
    if not hits or hits[0].score < MIN_SCORE:
        return FALLBACK_UNSURE, "extractive"
    if not api_key:
        return extractive_answer(hits), "extractive"
    try:
        response = httpx.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "X-Title": "Akuafo Voice"},
            json={
                "model": model,
                "temperature": 0.2,
                "max_tokens": 220,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"Farming notes:\n{build_context(hits)}\n\nFarmer's question: {question}"},
                ],
            },
            timeout=timeout,
        )
        response.raise_for_status()
        text = response.json()["choices"][0]["message"]["content"].strip()
        return (text or extractive_answer(hits)), "llm"
    except (httpx.HTTPError, KeyError, IndexError, ValueError):
        return extractive_answer(hits), "extractive"
