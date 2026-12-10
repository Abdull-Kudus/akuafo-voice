# Akuafo Voice

**Farming answers in your language.** A farmer in Ghana speaks a question in **Twi or Dagbani** (Ewe, Ga, Fante and English also work). Akuafo Voice transcribes it, finds answers from about 150,000 real farmer questions, and reads a short answer back in the same language.

*Akuafo* means "farmers" in Twi.

**Live:** https://akuafo-voice.onrender.com (free server: the first visit after a quiet spell takes up to a minute to wake).

**Demo mode** (`npm run build:demo`) runs entirely in the browser on a 24-question sample, English text only.

## How it works

```
 farmer speaks Twi or Dagbani
        │
        ▼
 Khaya ASR  ──►  local text ──►  Khaya MT (→ English)  ──►  English question
                    │                                          │
                    └── crop-word glossary (bayerɛ → yam) ─────┤
                                                               ▼
                                         TF-IDF hybrid retriever over 151k Q&A pairs
                                                               │
                                                               ▼
                   LLM (Groq or OpenRouter): general farming knowledge + the matching
                   farmer notes + the last 3 turns; asks to rephrase if the translation
                   is garbled. Without an LLM key, the best-matching stored answer.
                                                               │
                                                               ▼
                Khaya MT (English → Twi/Dagbani)  ──►  Khaya TTS  ──►  farmer hears the answer
```

The screen also shows **"What I understood"** (the English translation of the question) and the sources with match scores, so the farmer or an extension officer can see when something went wrong.

## Why the glossary exists

Machine translation of short farming questions is fragile. In testing, the Twi translation of "Why do my yams rot in storage?" came back from twi→eng as:

> "Why is my syphilis located in the museum?"

The retriever would then search for the wrong thing. `backend/app/glossary.py` maps common Twi crop and farm words (yam, cocoa, maize, cassava, tomato, pepper, plantain, groundnut, cowpea, rice, okra, pests, soil, rot…) straight to English and adds them to the search query, so the right answers still rank first. A test (`test_glossary_rescues_mistranslated_crop`) replays this exact failure. The Dagbani list (northern Ghana's main farming language) is a starter and needs checking and extending with native speakers.

## Deploy (Render)

The repo includes a `Dockerfile` and `render.yaml`. One web service builds the React app and serves it together with the API.

1. On Render: **New → Blueprint**, pick this repo.
2. Paste your `KHAYA_API_KEY` and `GROQ_API_KEY` when asked (`OPENROUTER_API_KEY` also works instead of Groq).
3. The free tier has 512 MB of memory, so the build caps the index with `MAX_ROWS=15000` (a category-balanced sample; about 10,000 questions after cleaning). Raise it on a bigger instance. Free servers sleep when idle; the first visit takes up to a minute to wake.

## Run it locally

**Backend** (Python 3.11+):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # add KHAYA_API_KEY, and GROQ_API_KEY (or OPENROUTER_API_KEY) for AI answers
python -m scripts.prepare_data   # downloads ghananlpcommunity/ghana-farmer-qa → data/farmer_qa.parquet
uvicorn app.main:app --reload
```

Without the full dataset it falls back to the 24-row sample. Without an LLM key (Groq or OpenRouter) it returns the best-matching stored answer directly (extractive mode), which cannot handle general questions. Without a Khaya key, English text questions still work; voice and local languages return 503 with a clear message.

**Frontend:**

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to :8000
npm run build:demo # single-file offline demo in dist-demo/
```

**Tests:** `cd backend && pytest` (15 tests: greeting detection, recognised words passed to the AI, API, language handling, off-topic questions, noise robustness, glossary rescue and whole-word matching, text answer when speech is unavailable, LLM prompt with history and safety rules).

## API

| Endpoint | Body | Returns |
|---|---|---|
| `GET /api/health` | | corpus size and which keys are configured |
| `POST /api/ask` | `{question, language, speak}` | answer in English and the local language, base64 WAV, sources, notes |
| `POST /api/voice` | multipart `audio` (WAV, ≤5 MB) + `language` | the same, plus the transcript |

Khaya's free tier is about 100 calls a month, so every translation, transcription and speech result is cached on disk by content hash (`data/cache/`).

## Evaluate retrieval

```bash
cd backend && python -m scripts.evaluate
```

Holds out 10% of questions and reports hit@1/3/5 and MRR@10 against a random baseline, plus how much accuracy survives 10% character noise (a stand-in for speech-recognition errors). Results go to `reports/retrieval_eval.json`. Run it on the full corpus before quoting numbers; the sample is too small to mean anything.

## Limits and safety

- Answers are general guidance. The assistant is told never to invent chemical names or doses, and the app reminds farmers to check chemicals and doses with their local agricultural extension officer.
- The Q&A pairs appear to be generated from farmer radio transcripts, so some are loosely worded. Retrieval scores below 0.12 return "I am not sure" instead of a guess.
- Translation quality for Dagbani, Ewe, Ga and Fante has not been measured here.

## Data and credits

- Dataset: [ghananlpcommunity/ghana-farmer-qa](https://huggingface.co/datasets/ghananlpcommunity/ghana-farmer-qa), **CC BY-NC 4.0** (non-commercial use only).
- Speech recognition, translation and speech synthesis: **[Khaya AI](https://khaya.ai)** by [GhanaNLP](https://ghananlp.org). Thank you to the GhanaNLP team for building open language technology for Ghanaian languages.
- UI patterns inspired by [Aceternity UI](https://ui.aceternity.com) and [React Bits](https://reactbits.dev); avatars by [DiceBear](https://www.dicebear.com).

## Roadmap

- Ask the farmer to confirm "What I understood" before answering (one tap, or say "yes").
- Measure ASR and MT accuracy on recorded farmer questions with native-speaker review.
- Weather and planting advice from Open-Meteo; soil data from ISRIC SoilGrids.
- USSD / phone-call version for farmers without smartphones.
