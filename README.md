# AI-Assisted Journal System

A compact full-stack assignment solution for storing journal entries, analyzing emotions using an LLM, and showing user insights over time.

## Tech Stack

- Backend: Node.js + Express
- Frontend: React (single page via CDN)
- Database: SQLite (`better-sqlite3`)
- LLM: OpenRouter (free model)

## Features Implemented

- `POST /api/journal` to store journal entries
- `GET /api/journal/:userId` to fetch all user entries
- `POST /api/journal/analyze` to run real LLM emotion analysis
- `GET /api/journal/insights/:userId` to fetch aggregate insights
- Minimal one-page frontend to create, view, analyze, and inspect insights
- Caching repeated analysis using text hash + `analysis_cache` table
- Basic rate limiting on analyze endpoint

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Configure environment:

```bash
copy .env.example .env
```

Then set `OPENROUTER_API_KEY` in `.env`.

If a free model is temporarily unavailable, the app can fall back to the models listed in `OPENROUTER_MODEL_CANDIDATES`.

3. Start server:

```bash
npm run dev
```

4. Open:

- `http://localhost:3000`

## API Examples

### 1) Create Entry

`POST /api/journal`

```json
{
  "userId": "123",
  "ambience": "forest",
  "text": "I felt calm today after listening to the rain."
}
```

### 2) Get Entries

`GET /api/journal/123`

### 3) Analyze Text

`POST /api/journal/analyze`

```json
{
  "text": "I felt calm today after listening to the rain.",
  "entryId": 1
}
```

Response shape:

```json
{
  "emotion": "calm",
  "keywords": ["rain", "nature", "peace"],
  "summary": "The user felt relaxed and grounded during the forest session.",
  "cached": false
}
```

### 4) User Insights

`GET /api/journal/insights/123`

## Notes

- Analyze endpoint requires `OPENROUTER_API_KEY`.
- If the same text is analyzed again, cached output is returned.
- Frontend is intentionally minimal for assignment constraints.

## Simple Hosting (Render)

1. Push this project to GitHub.
2. Create a new Web Service on Render and connect the repository.
3. Let Render read `render.yaml`, or set these manually:
  - Build Command: `npm install`
  - Start Command: `npm start`
4. Add environment variables:
  - `OPENROUTER_API_KEY`
  - `OPENROUTER_SITE_URL` = your Render app URL
  - `OPENROUTER_APP_NAME` = `AI Assisted Journal System`
5. Deploy the service.

This simple hosted setup still uses SQLite. It works for a demo, but database persistence is limited compared with a managed database like PostgreSQL.
