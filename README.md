# HCP Interaction Log

Full stack: React + Redux-style state (frontend) → FastAPI + LangGraph + Groq (backend) → Postgres/MySQL.

## 1. Frontend

```bash
npm install
cp .env.example .env      # set VITE_API_BASE_URL if backend isn't on localhost:8000
npm run dev
```
Opens at `http://localhost:5173`.

## 2. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env`:
- `GROQ_API_KEY` — create one at https://console.groq.com/keys
- `DATABASE_URL` — point at your Postgres or MySQL instance (examples included in the file)

Run it:
```bash
uvicorn app.main:app --reload --port 8000
```
Tables are auto-created on startup via SQLAlchemy (swap to Alembic migrations for production).

API docs: `http://localhost:8000/docs`

## 3. How it fits together

- `POST /api/agent/parse` — the chat box on the right sends free text here. A LangGraph graph runs two nodes:
  1. **extract_entities** (Groq `gemma2-9b-it`) — pulls HCP name, sentiment, topics, materials, samples out of the text.
  2. **suggest_follow_ups** (Groq `llama-3.3-70b-versatile`) — proposes follow-up actions and a confirmation message.
- `POST /api/interactions` — "Log Interaction" saves the full form (HCP, materials, samples, follow-ups) to the database, auto-creating the HCP record if it doesn't exist yet.
- `GET /api/interactions` / `GET /api/interactions/{id}` / `GET /api/interactions/hcps/search` — for listing/searching later.

If the backend isn't running, the chat box falls back to a simple local heuristic so the UI still responds — but nothing gets saved until the backend + DB are up.

## Font

Uses Google **Inter**, loaded in `index.html` and set as the Tailwind `font-sans` family in `src/index.css`.
