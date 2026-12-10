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
    },
    # Dagbani and Ewe lists are starters only: verify and extend with native speakers.
    "dag": {
        "nyuli": "yam",
        "kawana": "maize corn",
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
