"""Local-language farming terms that machine translation often gets wrong.

In testing, Khaya translated "Why do my yams rot in storage?" into Twi and back as
"Why is my syphilis located in the museum?". Crop and pest names carry most of the
meaning for retrieval, so any glossary term heard in the farmer's own words is added,
in English, to the search query. The translation is still shown to the farmer to
confirm.

Extend these lists with an agricultural extension officer; spellings vary by dialect.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher

GLOSSARY: dict[str, dict[str, str]] = {
    "twi": {
        "bayerɛ": "yam",
        "bayere": "yam",
        "kookoo": "cocoa",
        "kokoo": "cocoa",
        "aburo": "maize corn",
        "bankye": "cassava",
        "ntoos": "tomato",
        "ntɔs": "tomato",
        "mako": "pepper",
        "borɔdeɛ": "plantain",
        "borodee": "plantain",
        "nkateɛ": "groundnut",
        "nkatee": "groundnut",
        "adua": "beans cowpea",
        "ɛmo": "rice",
        "emo": "rice",
        "nkruma": "okra",
        "mmoa": "pests insects",
        "nsuo": "water rain",
        "asase": "soil land",
        "nnuaba": "fruits",
        "nhaban": "leaves",
        "nhini": "roots",
        "porɔw": "rot",
        "porow": "rot",
        "afuo": "farm",
        "osu": "rain",
        "bere": "time season",
    },
    # Dagbani and Ewe lists are starters only: verify and extend with native speakers.
    "dag": {
        "nyuli": "yam",
        "kawana": "maize corn",
        "bondali": "when",
        "ko": "farm",
        "kɔ": "farm",
        "kɔbu": "farming",
        "puu": "farm",
        "saa": "rain",
        "tiŋgbani": "land soil",
    },
    "ewe": {
        "bli": "maize corn",
        "agbeli": "cassava",
    },
}


def glossary_terms(text: str, language: str) -> list[str]:
    """English meanings of glossary words found in ``text`` (in order, no repeats)."""
    table = GLOSSARY.get(language, {})
    found: list[str] = []
    # Whole space-separated words only: "ko'nyuli" must not match "nyuli".
    words = [w.strip(".,!?;:\"()") for w in (text or "").lower().split()]
    for w in words:
        meaning = table.get(w)
        if meaning and meaning not in found:
            found.append(meaning)
    return found


# Greetings are short and often mistranslated ("Dashiba" -> "palatable"), so recognise them
# in the farmer's own words before translation. Starter lists: verify with native speakers.
GREETINGS: dict[str, set[str]] = {
    "twi": {"maakye", "maaha", "maadwo", "akwaaba", "agoo", "ɛte", "sɛn", "wo", "ho", "te", "mema", "wo", "akye", "hello", "hi"},
    "dag": {"dasiba", "dashiba", "desiba", "asibaasi", "antire", "aniwula", "naa", "ti", "kpɛlisiba", "hello", "hi"},
    "eng": {"hello", "hi", "hey", "good", "morning", "afternoon", "evening", "greetings"},
}
GREETING_HEADS: dict[str, set[str]] = {
    "twi": {"maakye", "maaha", "maadwo", "akwaaba", "agoo", "mema"},
    "dag": {"dasiba", "dashiba", "desiba", "asibaasi", "antire", "aniwula"},
    "eng": {"hello", "hi", "hey", "greetings", "morning", "afternoon", "evening"},
}

GREETING_REPLY = (
    "Hello, you are welcome! I am Akuafo Voice. Ask me anything about your farm, "
    "such as when to plant, the rains, soil, pests or animals."
)


def is_greeting(text: str, language: str) -> bool:
    """True for a short message made only of greeting words, such as "Dashiba" or "Maakye o"."""
    words = [w.strip(".,!?;:\"()'") for w in (text or "").lower().split()]
    words = [w for w in words if w]
    if not words or len(words) > 6:
        return False
    vocab = GREETINGS.get(language, set()) | GREETINGS["eng"] | {"o", "oo", "sir", "madam"}
    heads = GREETING_HEADS.get(language, set()) | GREETING_HEADS["eng"]

    def near(word: str, pool: set[str]) -> bool:
        # Speech recognition spells greetings differently each time ("Dashiba", "Antri", "Anwula").
        plain = word.replace("ɛ", "e").replace("ɔ", "o")
        return word in pool or (len(plain) >= 4 and any(SequenceMatcher(None, plain, p).ratio() >= 0.72 for p in pool))

    return any(near(w, heads) for w in words) and all(near(w, vocab) for w in words)
