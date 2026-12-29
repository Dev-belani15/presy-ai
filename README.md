# PRESY AI — Local Multimodal AI Assistant

[![Build and checks](https://github.com/Dev-belani15/presy-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Dev-belani15/presy-ai/actions/workflows/ci.yml)

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![Ollama](https://img.shields.io/badge/Ollama-Local%20LLM-black)
![Offline](https://img.shields.io/badge/100%25-Offline-success)
![Privacy](https://img.shields.io/badge/Privacy-No%20Cloud-blue)

**PRESY AI** is a local-first AI assistant that runs on your own machine through [Ollama](https://ollama.com) — no cloud API or API keys are required after the runtime and models have been downloaded. Type normally, or attach a PDF or image: PDFs are indexed for search across the whole conversation, and images are analysed directly by the vision model.

Sized for a 6 GB laptop GPU (RTX 4050) using `qwen2.5vl:7b`. If you hit VRAM limits, switch to the smaller `qwen2.5vl:3b` — just change `DEFAULT_MODEL` in `localchat/backend/ollama_client.py`, no other code changes needed.

## Features

- **Offline chat** with conversation memory — every message is saved to SQLite and the last 12 turns are sent back to the model, so it remembers context within a conversation
- **PDF RAG** — high-fidelity text extraction via PyMuPDF with RapidOCR fallback, indexed into a local vector store
- **Image vision & OCR** — images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`) are indexed using RapidOCR and Ollama Vision
- **Grounded answers with citations** — responses are grounded in retrieved chunks and shown with source citations in the UI
- **Knowledge Base Inspector** — view all indexed files and vector-chunk statistics for a chat thread
- **Multiple conversations** — each thread has its own isolated memory and ChromaDB collection
- **Desktop app mode** — launches as a standalone window (no browser address bar, no terminal windows) and shuts down cleanly when closed

## Architecture

1. The desktop or browser UI sends a chat or document request to the local FastAPI backend.
2. Documents and images are processed into local searchable content; relevant chunks are retrieved from ChromaDB.
3. Ollama runs the selected model on the user's computer, returning a grounded response to the UI.
4. SQLite stores conversation history locally. No cloud AI provider is required.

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

The documented local workflow uses a loopback backend and an on-device Ollama model. Conversation logs, documents and embeddings are stored locally. Keep SQLite files, vector stores and uploaded documents outside version control; `.gitignore` excludes local databases and vector stores. No provider API keys are needed for this local workflow. Download required models before going offline.

This project is a development application. Back up personal data before clearing local storage, and do not expose the local API to untrusted networks without an appropriate security review.

## Author

Built by [Dev Belani](https://github.com/Dev-belani15).

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## Project guidelines

[Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md)
