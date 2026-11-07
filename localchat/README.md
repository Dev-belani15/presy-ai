# Presy AI

A fully offline AI assistant: type normally, or attach
a PDF or image. PDFs get indexed for search across the whole conversation;
images are analyzed directly by the vision model. Everything runs on your
own machine through Ollama — no cloud API, no internet needed once set up.

Sized for a 6GB laptop GPU (RTX 4050) using `qwen2.5vl:7b`. If you ever hit
VRAM limits, switch to the smaller `qwen2.5vl:3b` — just change
`DEFAULT_MODEL` in `backend/ollama_client.py`, no other code changes needed.

## Prerequisites

- [Ollama](https://ollama.com) installed and running
- The model pulled: `ollama pull qwen2.5vl:7b`
- Python 3.12 (not 3.13/3.14 — some packages here don't have prebuilt
  wheels for those yet) and Node.js 18+

## 🚀 Launch as a Desktop App (No Terminal Needed!)

You no longer need to enter commands into the terminal every time. Presy AI runs as a dedicated standalone desktop app!

### Quick Launch Options:
1. **Desktop Shortcut**: Double-click the **Presy AI** icon on your Windows Desktop (run `create_desktop_shortcut.ps1` to create).
2. **Or run**: Double-click `Launch-Presy-AI.vbs` or `Presy-AI.bat` (or `Presy.bat`) in this folder.

This will:
- Silently start Ollama in the background (if not already running).
- Silently start the Presy AI backend on `http://127.0.0.1:8000`.
- Open a dedicated, standalone **Desktop App Window** (no browser address bar, no terminal windows).
- When you close the app window or click "Exit App", it shuts down automatically.

To stop the background server manually at any time:
- Run `stop.bat`.

---

## Developer / Manual Setup (Optional)

## How it works

- **Chat memory**: every message is saved to SQLite (`backend/chat.db`) and
  the last 12 turns are sent back to the model each time, so it remembers
  context within a conversation.
- **Full Multimodal RAG (PDF & Image)**:
  - **PDFs**: High-fidelity text extraction via PyMuPDF. If any page is a scan or image-based flyer, RapidOCR automatically kicks in to extract all text and tables without failure.
  - **Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`)**: Fully indexed into the RAG vector store using RapidOCR for verbatim text/numbers and Ollama Vision for diagrams/visual scenes. Also attached to the current turn for live vision reasoning.
  - **Accurate Citations & Grounding**: When answering, Presy AI strictly grounds its answers in the retrieved chunks, provides source citations with page numbers (e.g. `[Document.pdf, Page 2]` or `[Image.png]`), and shows interactive citation pills with context previews in the UI.
  - **Knowledge Base Inspector**: Click the indexed document pill in the header to view all files and vector chunk statistics for that chat thread.
- **Multiple conversations**: each thread in the sidebar has its own isolated
  memory and its own isolated ChromaDB collection.
