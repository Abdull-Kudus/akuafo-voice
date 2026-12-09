# One container: builds the React app, then serves it and the API from FastAPI.
FROM node:20-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
# Render's free tier has 512 MB of memory, so keep a category-balanced subset of the corpus.
# Raise MAX_ROWS (or set 0 for all ~150k rows) on a bigger instance.
ARG MAX_ROWS=15000
RUN MAX_ROWS=$MAX_ROWS python -m scripts.prepare_data || echo "Dataset download failed; the bundled sample will be used."
COPY --from=web /web/dist /app/frontend/dist
ENV STATIC_DIR=/app/frontend/dist
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
