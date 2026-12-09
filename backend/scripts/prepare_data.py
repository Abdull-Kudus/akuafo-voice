"""Download the full ghana-farmer-qa corpus from Hugging Face and save a clean copy.

    cd backend && python -m scripts.prepare_data

Writes data/farmer_qa.parquet (question, answer, category, id). The dataset is
CC BY-NC 4.0: fine for research and portfolio use, not for a paid product.
"""

from __future__ import annotations

import os

import pandas as pd
from datasets import load_dataset

from app.config import DATA_DIR
from app.corpus import clean_rows

DATASET = "ghananlpcommunity/ghana-farmer-qa"


def main() -> None:
    ds = load_dataset(DATASET, split="train")
    keep = [c for c in ("question", "answer", "category") if c in ds.column_names]
    rows = ds.select_columns(keep).to_pandas().to_dict("records")
    for i, row in enumerate(rows):
        row["id"] = f"fqa{i:06d}"
    items = clean_rows(rows)
    # Small servers (e.g. Render's free 512 MB tier) can't hold the full index in memory.
    # MAX_ROWS keeps a random, category-balanced subset.
    limit = int(os.getenv("MAX_ROWS", "0"))
    if limit and len(items) > limit:
        frame = pd.DataFrame([vars(it) for it in items])
        frac = limit / len(frame)
        frame = frame.groupby("category", group_keys=False).apply(lambda g: g.sample(frac=frac, random_state=0))
        keep_ids = set(frame["id"])
        items = [it for it in items if it.id in keep_ids]
    out = DATA_DIR / "farmer_qa.parquet"
    pd.DataFrame([vars(it) for it in items]).to_parquet(out, index=False)
    print(f"raw rows: {len(rows):,}  kept after cleaning: {len(items):,}  -> {out}")


if __name__ == "__main__":
    main()
