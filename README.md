# Presy AI — 100% Offline Multimodal AI Assistant

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![Ollama](https://img.shields.io/badge/Ollama-Local%20LLM-black)
![Offline](https://img.shields.io/badge/100%25-Offline-success)
![Privacy](https://img.shields.io/badge/Privacy-No%20Cloud-blue)

**Presy AI** is a fully offline AI assistant that runs on your own machine through [Ollama](https://ollama.com) — no cloud API, no API keys, and no internet needed once set up. Type normally, or attach a PDF or image: PDFs are indexed for search across the whole conversation, and images are analysed directly by the vision model.

Sized for a 6 GB laptop GPU (RTX 4050) using `qwen2.5vl:7b`. If you hit VRAM limits, switch to the smaller `qwen2.5vl:3b` — just change `DEFAULT_MODEL` in `localchat/backend/ollama_client.py`, no other code changes needed.

## Features

- **Offline chat** with conversation memory — every message is saved to SQLite and the last 12 turns are sent back to the model, so it remembers context within a conversation
- **PDF RAG** — high-fidelity text extraction via PyMuPDF with RapidOCR fallback, indexed into a local vector store
- **Image vision & OCR** — images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`) are indexed using RapidOCR and Ollama Vision
- **Grounded answers with citations** — responses are grounded in retrieved chunks and shown with source citations in the UI
- **Knowledge Base Inspector** — view all indexed files and vector-chunk statistics for a chat thread
- **Multiple conversations** — each thread has its own isolated memory and ChromaDB collection
- **Desktop app mode** — launches as a standalone window (no browser address bar, no terminal windows) and shuts down cleanly when closed

## Prerequisites

- [Ollama](https://ollama.com) installed and running
- The model pulled: `ollama pull qwen2.5vl:7b`
- Python 3.12 (not 3.13/3.14 — some packages here don't have prebuilt wheels for those yet) and Node.js 18+

## Quick start (Windows desktop app)

1. Double-click `Launch-Presy-AI.vbs` or `Presy-AI.bat` in this folder — or run `Add-Desktop-App.bat` once to create a desktop shortcut.
2. Presy AI silently starts Ollama (if needed) and the backend on `http://127.0.0.1:8000`, then opens the desktop app window.
3. To stop the background server manually, run `stop.bat`.

## Run from source

```bash
# Backend
cd localchat/backend
pip install -r requirements.txt
python main.py

# Frontend (separate terminal)
cd localchat/frontend
npm install
npm run dev
```

## Tech stack

| Layer | Technology |
|---|---|
| Local LLM | Ollama (`qwen2.5vl:7b`) |
| Backend | Python 3.12, FastAPI, Uvicorn |
| RAG / vector store | ChromaDB, sentence-transformers |
| PDF & OCR | PyMuPDF, pypdf, RapidOCR |
| Frontend | React, Vite, Tailwind CSS |
| Desktop shell | pywebview |
| Storage | SQLite (chat memory), ChromaDB (vectors) |

## Project structure

```text
localchat/
├── backend/    # FastAPI app, Ollama client, RAG pipeline, SQLite memory
└── frontend/   # React + Vite chat UI
```

## Privacy

Everything runs locally. Chats, documents and embeddings never leave your machine. Local databases and vector stores are excluded from version control via `.gitignore`.

## Author

Built by [Dev Belani](https://github.com/Dev-belani15).

## License

No license has been added yet. All rights are reserved unless a license is added to this repository.
