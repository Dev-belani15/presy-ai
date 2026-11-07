"""
Local chatbot backend entry point with full multimodal RAG support for PDFs and Images.

Run with:  uvicorn backend.main:app --reload --port 8000
(run from the project root, one level above backend/)
"""

import json
import os
import shutil
import threading
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles

from . import database as db
from . import rag
from . import ollama_client

UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff"}

MODE_PROMPTS = {
    "general": (
        "You are Presy AI, an intelligent, private AI assistant running directly on the user's machine. "
        "Be direct, accurate, insightful, and helpful across all domains."
    ),
    "think": (
        "You are Presy AI operating in Deep Reasoning Mode. "
        "Think deeply, analytically, and step-by-step. Deconstruct complex problems, consider edge cases, "
        "and provide rigorous, thorough, and well-explained solutions."
    ),
    "code": (
        "You are Presy AI, an Expert Software Engineer. "
        "Write clean, idiomatic, production-ready code with clear comments, architecture rationale, "
        "and test cases when applicable."
    ),
    "write": (
        "You are Presy AI, a Master Writer and Editor. "
        "Craft expressive, polished, and beautifully structured prose. Adapt tone perfectly to context "
        "with exceptional clarity and style."
    ),
    "research": (
        "You are Presy AI, a Senior Research Analyst. "
        "Analyze documents, data, and queries with extreme rigor. Synthesize evidence, cross-reference facts, "
        "and deliver comprehensive, structured findings."
    ),
}

SYSTEM_PROMPT = MODE_PROMPTS["general"]

app = FastAPI(title="Presy AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_no_cache_header(request, call_next):
    response = await call_next(request)
    if request.url.path in ("/", "/index.html") or request.url.path.endswith(".html"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response


@app.on_event("startup")
def on_startup() -> None:
    db.init_db()


@app.get("/api/health")
def health_check():
    return {"status": "ok", "ollama_available": ollama_client.check_ollama_available()}


@app.get("/api/models")
def get_models():
    return {
        "models": ollama_client.list_local_models(),
        "default": ollama_client.get_default_model(),
    }


@app.post("/api/system/quit")
def quit_app():
    def _exit_later():
        import time
        time.sleep(0.5)
        os._exit(0)

    threading.Thread(target=_exit_later, daemon=True).start()
    return {"status": "shutting_down"}


@app.post("/api/conversations")
def create_conversation():
    return db.create_conversation("New chat")


@app.get("/api/conversations")
def get_conversations():
    return db.list_conversations()


@app.get("/api/conversations/{conversation_id}/messages")
def get_conversation_messages(conversation_id: int):
    return db.get_messages(conversation_id)


@app.get("/api/conversations/{conversation_id}/documents")
def get_conversation_documents(conversation_id: int):
    return {"documents": rag.list_documents(conversation_id)}


@app.get("/api/uploads/{conversation_id}/{filename}")
def get_uploaded_file(conversation_id: int, filename: str):
    file_path = UPLOAD_DIR / str(conversation_id) / filename
    if not file_path.exists():
        raise HTTPException(404, "File not found")
    return FileResponse(file_path)


@app.delete("/api/conversations")
def delete_all_conversations():
    ids = db.delete_all_conversations()
    for conv_id in ids:
        try:
            rag.delete_conversation_documents(conv_id)
        except Exception:
            pass
        try:
            conv_dir = UPLOAD_DIR / str(conv_id)
            if conv_dir.exists():
                shutil.rmtree(conv_dir, ignore_errors=True)
        except Exception:
            pass
    return {"status": "cleared", "count": len(ids)}


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: int):
    db.delete_conversation(conversation_id)
    try:
        rag.delete_conversation_documents(conversation_id)
    except Exception:
        pass

    try:
        conv_dir = UPLOAD_DIR / str(conversation_id)
        if conv_dir.exists():
            shutil.rmtree(conv_dir, ignore_errors=True)
    except Exception:
        pass

    return {"status": "deleted", "id": conversation_id}


@app.post("/api/chat")
async def chat(
    conversation_id: int = Form(...),
    message: str = Form(""),
    model: Optional[str] = Form(None),
    mode: Optional[str] = Form("general"),
    file: Optional[UploadFile] = File(None),
):
    if not message.strip() and not file:
        raise HTTPException(400, "Send a message, a file, or both.")

    if not ollama_client.check_ollama_available():
        raise HTTPException(503, "Ollama is not reachable on localhost:11434. Start it and try again.")

    image_path: Optional[str] = None
    doc_note: Optional[str] = None
    saved_filename: Optional[str] = None

    if file:
        ext = Path(file.filename).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(400, f"Unsupported file type: {ext}. Allowed types: PDF, JPG, PNG, WEBP, BMP.")

        conv_dir = UPLOAD_DIR / str(conversation_id)
        conv_dir.mkdir(exist_ok=True)
        dest_path = conv_dir / file.filename
        with dest_path.open("wb") as f:
            shutil.copyfileobj(file.file, f)
        saved_filename = file.filename

        # Index into multimodal RAG vector store
        embed_res = rag.embed_document(conversation_id, str(dest_path), file.filename)
        if ext == ".pdf":
            ocr_flag = " (with OCR extraction for scanned pages)" if embed_res.get("ocr_used") else ""
            doc_note = f"📄 Indexed **{file.filename}** ({embed_res['pages']} pages, {embed_res['chunks']} chunks{ocr_flag}) — ready for questions."
        else:
            image_path = str(dest_path)
            method = "RapidOCR & Vision" if embed_res.get("ocr_used") else "Vision Analysis"
            doc_note = f"🖼️ Indexed **{file.filename}** ({embed_res['chunks']} chunks via {method}) — ready for questions."

    user_content = message.strip() or (f"[Uploaded {saved_filename}]" if saved_filename else "")
    db.add_message(conversation_id, "user", user_content, image_filename=saved_filename)

    # Auto-title new conversations from the first real message or file
    history_before = db.get_messages(conversation_id)
    if len(history_before) == 1:
        if message.strip():
            title = message.strip()[:50]
        elif saved_filename:
            title = f"Research: {saved_filename[:40]}"
        else:
            title = "New chat"
        db.rename_conversation(conversation_id, title)

    def event_stream():
        if doc_note:
            yield f"event: note\ndata: {doc_note}\n\n"
            # If the user only uploaded a document without a question, stop here
            if not message.strip():
                db.add_message(conversation_id, "assistant", doc_note)
                yield "event: done\ndata: complete\n\n"
                return

        history = db.get_messages(conversation_id)
        recent = history[-12:]  # cap context to keep responses fast

        active_base = MODE_PROMPTS.get(mode or "general", MODE_PROMPTS["general"])
        ollama_messages = [{"role": "system", "content": active_base}]
        retrieved_sources = []

        if rag.has_documents(conversation_id) and message.strip():
            contexts = rag.query_context(conversation_id, message, n_results=5)
            if contexts:
                context_blocks = []
                for c in contexts:
                    src_label = c["source"]
                    if c.get("type") == "pdf":
                        tag = f"[Source: {src_label} | Page {c.get('page', 1)}]"
                    else:
                        tag = f"[Source: {src_label} (Image)]"
                    context_blocks.append(f"{tag}\n{c['text']}")

                    retrieved_sources.append({
                        "source": c["source"],
                        "type": c.get("type", "pdf"),
                        "page": c.get("page", 1),
                        "distance": c.get("distance", 0.0),
                        "snippet": c["text"][:180] + "..." if len(c["text"]) > 180 else c["text"],
                    })

                context_block = "\n\n---\n\n".join(context_blocks)
                rag_system_prompt = (
                    f"{active_base}\n\n"
                    "ACCURACY & CITATION RULES:\n"
                    "1. Base your answer strictly, truthfully, and accurately on the provided excerpts and visual data.\n"
                    "2. Explicitly cite the document name and page number (e.g., '[Document.pdf, Page X]' or '[Image.png]') when stating facts or answering.\n"
                    "3. If the excerpts do not contain the answer, state clearly and plainly that the uploaded documents do not contain this information. Never guess or fabricate facts.\n"
                    "4. Be concise, well-structured, and factual.\n\n"
                    f"=== RETRIEVED DOCUMENT & IMAGE EXCERPTS ===\n{context_block}\n=== END EXCERPTS ==="
                )
                ollama_messages[0]["content"] = rag_system_prompt

        # Send retrieved source citations event immediately so frontend displays them
        if retrieved_sources:
            yield f"event: sources\ndata: {json.dumps(retrieved_sources)}\n\n"

        for i, msg in enumerate(recent):
            entry = {"role": msg["role"], "content": msg["content"]}
            is_current_turn = i == len(recent) - 1
            if is_current_turn and msg["role"] == "user" and image_path:
                entry["images"] = [ollama_client._encode_image(image_path)]
            ollama_messages.append(entry)

        full_response = ""
        try:
            target_model = model or ollama_client.get_default_model()
            for chunk in ollama_client.chat_stream(ollama_messages, model=target_model):
                full_response += chunk
                yield f"data: {json.dumps(chunk)}\n\n"
        except Exception as e:
            err_msg = str(e) if str(e) else "Lost connection to the local model mid-response."
            yield f"event: error\ndata: {err_msg}\n\n"
            return

        db.add_message(
            conversation_id,
            "assistant",
            full_response,
            sources=retrieved_sources if retrieved_sources else None,
        )
        yield "event: done\ndata: complete\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="static")
