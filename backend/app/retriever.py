"""TF-IDF retriever over the farmer Q&A corpus.

Word n-grams catch exact crop and pest names; character n-grams make it tolerant to
the spelling noise that speech recognition and machine translation introduce
("armyworm" vs "army worm", "cassava" vs "casava").
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer

from .corpus import QAItem


@dataclass(frozen=True)
class Hit:
    item: QAItem
    score: float


class Retriever:
    def __init__(self, items: list[QAItem]) -> None:
        if not items:
            raise ValueError("cannot build a retriever over an empty corpus")
        self.items = items
        texts = [it.text for it in items]
        questions = [it.question for it in items]
        # float32 and capped vocabularies keep the full 150k-row corpus to a few hundred MB.
        self.word = TfidfVectorizer(
            ngram_range=(1, 2), stop_words="english", sublinear_tf=True, max_features=300_000, dtype=np.float32
        )
        self.char = TfidfVectorizer(
            analyzer="char_wb", ngram_range=(3, 4), sublinear_tf=True, max_features=200_000, dtype=np.float32
        )
        # Character n-grams on the question only: they exist to absorb ASR/translation typos.
        self.matrix = hstack([self.word.fit_transform(texts), 0.5 * self.char.fit_transform(questions)]).tocsr()
        norms = np.sqrt(self.matrix.multiply(self.matrix).sum(axis=1)).A1
        norms[norms == 0] = 1.0
        self.norms = norms

    def search(self, query: str, k: int = 4) -> list[Hit]:
        query = (query or "").strip()
        if not query:
            return []
        qv = hstack([self.word.transform([query]), 0.5 * self.char.transform([query])]).tocsr()
        qnorm = float(np.sqrt(qv.multiply(qv).sum())) or 1.0
        scores = (self.matrix @ qv.T).toarray().ravel() / (self.norms * qnorm)
        k = max(1, min(k, len(self.items)))
        top = np.argpartition(-scores, k - 1)[:k]
        top = top[np.argsort(-scores[top])]
        return [Hit(self.items[i], float(scores[i])) for i in top]
