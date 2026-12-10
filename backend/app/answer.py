"""Write the final answer.

With an LLM key (Groq preferred, OpenRouter as an alternative) the model answers like a
farming extension officer: general agricultural knowledge for Ghana, with the retrieved
farmer Q&A notes as supporting evidence when they are relevant, and the last few turns
of the conversation for context. Without a key (or if the call fails), the best-matching
stored answer is returned as-is, so the app still works offline and in tests.
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx

from .retriever import Hit

# Extractive mode only: below this cosine similarity the corpus probably does not cover the question.
MIN_SCORE = 0.2
# LLM mode: notes below this similarity are not worth showing the model.
NOTE_SCORE = 0.08

SYSTEM_PROMPT = """You are Akuafo Voice, a friendly farming adviser for smallholder farmers in Ghana.
Answer like an experienced agricultural extension officer, using your general knowledge of farming in Ghana and West Africa: crops, planting times, rainy seasons, soils, fertiliser, pests and diseases, livestock, storage and selling.

Farmer Q&A notes collected from Ghanaian farmers may be provided. Use them when they are relevant; ignore them when they are not.

Rules:
- Write plain, simple English in 2 to 5 short sentences. No lists, headings, markdown or symbols, because your answer is translated into Twi or Dagbani and read aloud.
- The question was machine-translated from a local language and may be garbled. If you cannot tell what the farmer is asking, say briefly that you did not understand and ask them to say it again in another way. Do not guess an unrelated topic.
- Seasons differ by region: southern Ghana has two rainy seasons, northern Ghana has one. If the region matters and is not given, cover both briefly or ask where the farm is.
- Never give doses or brand names for pesticides, herbicides or veterinary drugs. Say to follow the product label and ask an extension officer or vet.
- If the message is a greeting, or asks whether you can help or whether they may ask questions, greet back warmly, say you help with farming questions such as planting times, rain, soil, pests and animals, and invite their question.
- You may be given the farmer's original words and words recognised directly from them. These are more reliable than the machine translation. If they point to a different question (for example the recognised words are "when, farm, maize" but the translation says "cook maize"), answer the question they point to, starting with a short line such as "I think you are asking when to plant maize."
- If the question is not about farming, food, weather or rural livelihoods, say politely that you only help with farming.
- If you are not sure, say so and suggest the local extension officer."""

FALLBACK_UNSURE = (
    "I am not sure about this one. Please ask your local agricultural extension officer for advice."
)


@dataclass(frozen=True)
class LLMConfig:
    url: str
    api_key: str
    model: str
    extra: dict


def llm_config(groq_key: str, groq_model: str, openrouter_key: str, openrouter_model: str) -> LLMConfig | None:
    if groq_key:
        extra = {"reasoning_effort": "low"} if groq_model.startswith("openai/gpt-oss") else {}
        return LLMConfig("https://api.groq.com/openai/v1/chat/completions", groq_key, groq_model, extra)
    if openrouter_key:
        return LLMConfig("https://openrouter.ai/api/v1/chat/completions", openrouter_key, openrouter_model, {})
    return None


def build_context(hits: list[Hit]) -> str:
    return "\n".join(f"[{i + 1}] Q: {h.item.question}\n    A: {h.item.answer}" for i, h in enumerate(hits))


def extractive_answer(hits: list[Hit]) -> str:
    if not hits or hits[0].score < MIN_SCORE:
        return FALLBACK_UNSURE
    return hits[0].item.answer


def generate_answer(
    question: str,
    hits: list[Hit],
    llm: LLMConfig | None,
    history: list[tuple[str, str]] | None = None,
    hints: list[str] | None = None,
    original: str = "",
    timeout: float = 30.0,
) -> tuple[str, str]:
    """Return (answer, mode) where mode is "llm" or "extractive"."""
    if llm is None:
        return extractive_answer(hits), "extractive"
    notes = [h for h in hits if h.score >= NOTE_SCORE]
    messages: list[dict] = [{"role": "system", "content": SYSTEM_PROMPT}]
    for q, a in (history or [])[-3:]:
        messages += [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
    context = f"Farmer Q&A notes:\n{build_context(notes)}\n\n" if notes else "No closely matching farmer notes were found.\n\n"
    hint = ""
    if original and original.strip() != question.strip():
        hint += f"Farmer's original words: {original}\n"
    if hints:
        hint += f"Words recognised directly from the farmer's own words (reliable): {', '.join(hints)}.\n"
    messages.append({"role": "user", "content": f"{context}{hint}Farmer's question (machine-translated): {question}"})
    try:
        response = httpx.post(
            llm.url,
            headers={"Authorization": f"Bearer {llm.api_key}", "X-Title": "Akuafo Voice"},
            json={"model": llm.model, "temperature": 0.3, "max_tokens": 900, "messages": messages, **llm.extra},
            timeout=timeout,
        )
        response.raise_for_status()
        text = (response.json()["choices"][0]["message"].get("content") or "").strip()
        return (text, "llm") if text else (extractive_answer(hits), "extractive")
    except (httpx.HTTPError, KeyError, IndexError, ValueError):
        return extractive_answer(hits), "extractive"
