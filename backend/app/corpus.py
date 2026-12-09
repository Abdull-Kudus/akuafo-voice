"""Load and clean the Ghana farmer Q&A corpus.

The full corpus is ghananlpcommunity/ghana-farmer-qa on Hugging Face (CC BY-NC 4.0).
Run ``python -m scripts.prepare_data`` once to download and clean it into
``data/farmer_qa.parquet``. Without it, the app falls back to a small bundled sample.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

# Words that signal a farming question. Rows with none of them in the question or
# answer are dropped: some source recordings are not about farming at all.
FARM_TERMS = re.compile(
    r"\b(crop|crops|farm|farmer|field|soil|seed|seeds|seedling|plant|plants|planting|harvest|"
    r"cocoa|maize|corn|cassava|yam|yams|plantain|tomato|tomatoes|pepper|rice|groundnut|groundnuts|"
    r"cowpea|cowpeas|beans|okra|onion|pest|pests|insect|insects|worm|worms|armyworm|disease|"
    r"fungus|fungal|rot|weed|weeds|fertilizer|fertiliser|manure|compost|mulch|irrigation|"
    r"water|rain|rainy|dry season|drought|livestock|poultry|goat|goats|sheep|cattle|fish|"
    r"storage|grain|grains|tuber|tubers|leaves|leaf|root|roots|flower|flowers|pod|pods)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class QAItem:
    id: str
    question: str
    answer: str
    category: str

    @property
    def text(self) -> str:
        """What the retriever indexes: the question carries most of the signal."""
        return f"{self.question} {self.question} {self.answer}"


def normalise_space(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()


def is_farming(question: str, answer: str) -> bool:
    return bool(FARM_TERMS.search(question) or FARM_TERMS.search(answer))


def clean_rows(rows: list[dict]) -> list[QAItem]:
    """Normalise whitespace, drop empty / off-topic rows and exact duplicate questions."""
    items: list[QAItem] = []
    seen: set[str] = set()
    for i, row in enumerate(rows):
        q = normalise_space(row.get("question", ""))
        a = normalise_space(row.get("answer", ""))
        if len(q) < 10 or len(a) < 20 or not is_farming(q, a):
            continue
        key = q.lower()
        if key in seen:
            continue
        seen.add(key)
        items.append(
            QAItem(
                id=str(row.get("id") or f"row{i}"),
                question=q,
                answer=a,
                category=normalise_space(row.get("category", "")) or "General",
            )
        )
    return items


def load_corpus(corpus_path: Path, sample_path: Path) -> tuple[list[QAItem], str]:
    """Return (items, source) where source is "full" or "sample"."""
    if corpus_path.exists():
        import pandas as pd  # imported lazily: only needed for the full corpus

        frame = pd.read_parquet(corpus_path)
        return clean_rows(frame.to_dict("records")), "full"
    rows = json.loads(sample_path.read_text(encoding="utf-8"))
    return clean_rows(rows), "sample"
