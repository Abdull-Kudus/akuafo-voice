"""Evaluate retrieval quality.

    cd backend && python -m scripts.evaluate [--limit 2000] [--seed 7]

Two checks, written to reports/retrieval_eval.json:

1. Held-out questions. 10% of questions are removed from the index. For each one, a
   retrieved passage counts as relevant if its answer says the same thing as the
   held-out answer (TF-IDF cosine >= 0.35 between the two answers). Reports hit@1,
   hit@3, hit@5 and MRR, against a random-retrieval baseline. The corpus contains
   many near-duplicate questions recorded from different farmers, which is what
   makes this possible.

2. Noise robustness. Speech recognition and translation introduce typos. Each indexed
   question is corrupted (about 10% of characters dropped, swapped or replaced) and
   we check that the original item is still retrieved first.
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.config import BACKEND_DIR, get_settings
from app.corpus import load_corpus
from app.retriever import Retriever

RELEVANT_SIM = 0.35


def corrupt(text: str, rate: float, rng: random.Random) -> str:
    chars = list(text)
    out: list[str] = []
    i = 0
    while i < len(chars):
        r = rng.random()
        if r < rate / 3:  # drop
            i += 1
            continue
        if r < 2 * rate / 3 and i + 1 < len(chars):  # swap
            out += [chars[i + 1], chars[i]]
            i += 2
            continue
        if r < rate and chars[i].isalpha():  # replace
            out.append(rng.choice("abcdefghijklmnopqrstuvwxyz"))
            i += 1
            continue
        out.append(chars[i])
        i += 1
    return "".join(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=2000, help="held-out questions to score")
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()

    s = get_settings()
    items, source = load_corpus(s.corpus_path, s.sample_path)
    rng = random.Random(args.seed)
    order = list(range(len(items)))
    rng.shuffle(order)
    n_test = max(1, min(args.limit, len(items) // 10))
    test_idx, train_idx = order[:n_test], order[n_test:]
    train = [items[i] for i in train_idx]
    test = [items[i] for i in test_idx]

    retriever = Retriever(train)
    position = {it.id: j for j, it in enumerate(train)}
    ans_vec = TfidfVectorizer(stop_words="english", sublinear_tf=True).fit([it.answer for it in items])
    train_ans = ans_vec.transform([it.answer for it in train])

    hits_at = {1: 0, 3: 0, 5: 0}
    rr: list[float] = []
    answerable = 0
    rand_hit1 = 0.0
    for it in test:
        sims = cosine_similarity(ans_vec.transform([it.answer]), train_ans).ravel()
        relevant = set(np.flatnonzero(sims >= RELEVANT_SIM))
        if not relevant:
            continue  # nothing in the index says the same thing; not a fair test
        answerable += 1
        rand_hit1 += len(relevant) / len(train)
        ranked = [position[h.item.id] for h in retriever.search(it.question, k=10)]
        first = next((r + 1 for r, j in enumerate(ranked) if j in relevant), None)
        rr.append(1.0 / first if first else 0.0)
        for k in hits_at:
            hits_at[k] += int(first is not None and first <= k)

    # noise robustness on indexed (training) questions, reusing the same index
    probe = rng.sample(range(len(train)), k=min(500, len(train)))
    robust = sum(
        retriever.search(corrupt(train[i].question, 0.10, rng), k=1)[0].item.id == train[i].id for i in probe
    )

    report = {
        "corpus": source,
        "documents": len(items),
        "held_out_questions": n_test,
        "answerable_held_out": answerable,
        "relevance_threshold": RELEVANT_SIM,
        "hit@1": round(hits_at[1] / answerable, 3) if answerable else None,
        "hit@3": round(hits_at[3] / answerable, 3) if answerable else None,
        "hit@5": round(hits_at[5] / answerable, 3) if answerable else None,
        "mrr@10": round(float(np.mean(rr)), 3) if rr else None,
        "random_baseline_hit@1": round(rand_hit1 / answerable, 3) if answerable else None,
        "noise_10pct_top1_recovery": round(robust / len(probe), 3),
        "noise_probes": len(probe),
        "seed": args.seed,
    }
    out = BACKEND_DIR / "reports" / "retrieval_eval.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
