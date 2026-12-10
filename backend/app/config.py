"""Settings read from environment variables (see backend/.env.example)."""

import os
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"


@dataclass(frozen=True)
class Settings:
    khaya_api_key: str = field(default_factory=lambda: os.getenv("KHAYA_API_KEY", ""))
    groq_api_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    groq_model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"))
    openrouter_api_key: str = field(default_factory=lambda: os.getenv("OPENROUTER_API_KEY", ""))
    openrouter_model: str = field(
        default_factory=lambda: os.getenv("OPENROUTER_MODEL", "meta-llama/llama-3.3-70b-instruct")
    )
    # Local language spoken by the farmer. Khaya codes: twi, ewe, gaa, dag, fat, ...
    default_language: str = field(default_factory=lambda: os.getenv("DEFAULT_LANGUAGE", "twi"))
    # Use the full Hugging Face dataset if it has been prepared, else the bundled sample.
    corpus_path: Path = field(
        default_factory=lambda: Path(os.getenv("CORPUS_PATH", str(DATA_DIR / "farmer_qa.parquet")))
    )
    sample_path: Path = DATA_DIR / "sample_farmer_qa.json"
    cache_dir: Path = field(default_factory=lambda: Path(os.getenv("CACHE_DIR", str(DATA_DIR / "cache"))))
    top_k: int = field(default_factory=lambda: int(os.getenv("TOP_K", "4")))
    allowed_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",") if o.strip()
        )
    )


def get_settings() -> Settings:
    return Settings()
