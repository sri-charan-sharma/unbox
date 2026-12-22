# UNBOX

UNBOX is an AI-powered software engineering learning platform designed to help users understand software projects.

## Technology Stack

- **Frontend:** React, Vite (`frontend/`)
- **Backend:** Python, FastAPI, Uvicorn (`backend/`)

## Project Structure

```text
unbox/
├── backend/
│   ├── app/
│   │   ├── analyzers/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   └── services/
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   └── App.jsx
│   └── package.json
└── README.md
```

## Local Development

### Backend
From `backend/`:
```bash
uvicorn main:app --reload
```
The API runs on `http://127.0.0.1:8000` with CORS configured for `http://localhost:5173`.

### Frontend
From `frontend/`:
```bash
npm run dev
```
The Vite development server runs on `http://localhost:5173`.
