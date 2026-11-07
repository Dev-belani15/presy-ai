"""
Local Multimodal RAG pipeline, scoped per conversation.

Capabilities:
1. High-fidelity PDF processing (PyMuPDF) with automatic OCR fallback for scanned pages.
2. Direct image understanding (RapidOCR + Ollama Vision) for PNG, JPG, JPEG, WEBP, BMP.
3. Sentence-boundary and semantic chunking with document headers.
4. ChromaDB persistence per conversation with source metadata, page tracking, and similarity filtering.
5. Rich context retrieval with source citations (filename, page, excerpt).
"""

from pathlib import Path
from typing import List, Dict, Any, Optional
import os
import re

# Suppress anonymized telemetry warnings from chromadb/posthog
os.environ["ANONYMIZED_TELEMETRY"] = "False"
try:
    import chromadb.telemetry.product.posthog as ph
    ph.Posthog.capture = lambda *a, **kw: None
except Exception:
    pass

import chromadb
from chromadb.config import Settings
from chromadb.utils import embedding_functions
import pymupdf
from rapidocr_onnxruntime import RapidOCR

from . import ollama_client

CHROMA_DIR = Path(__file__).parent / "chroma_store"
CHROMA_DIR.mkdir(exist_ok=True)

_client = chromadb.PersistentClient(
    path=str(CHROMA_DIR),
    settings=Settings(anonymized_telemetry=False),
)

try:
    _embedding_fn = embedding_functions.DefaultEmbeddingFunction()
except Exception:
    _embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
        model_name="all-MiniLM-L6-v2"
    )

_ocr_engine: Optional[RapidOCR] = None


def get_ocr_engine() -> RapidOCR:
    global _ocr_engine
    if _ocr_engine is None:
        _ocr_engine = RapidOCR()
    return _ocr_engine


def _get_collection(conversation_id: int):
    return _client.get_or_create_collection(
        name=f"conversation_{conversation_id}",
        embedding_function=_embedding_fn,
    )


def _clean_text(text: str) -> str:
    """Normalize whitespace and strip spurious characters."""
    if not text:
        return ""
    text = re.sub(r"\r\n|\r", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    return text.strip()


def _chunk_text(
    text: str,
    header: str = "",
    chunk_size: int = 800,
    overlap: int = 120,
) -> List[str]:
    """
    Sentence- and paragraph-aware recursive chunker that preserves semantic boundaries.
    Prepends context header (e.g. `[Document: foo.pdf | Page 2]`) to each chunk.
    """
    clean = _clean_text(text)
    if not clean:
        return []

    if len(clean) <= chunk_size:
        full = f"{header}\n{clean}".strip() if header else clean
        return [full]

    paragraphs = re.split(r"(\n\n+)", clean)
    segments = []
    for p in paragraphs:
        if not p.strip():
            continue
        if len(p) <= chunk_size:
            segments.append(p)
        else:
            sentences = re.split(r"(?<=[.!?])\s+", p)
            current = ""
            for s in sentences:
                if len(current) + len(s) + 1 <= chunk_size:
                    current = f"{current} {s}".strip()
                else:
                    if current:
                        segments.append(current)
                    if len(s) > chunk_size:
                        words = s.split()
                        w_chunk = []
                        w_len = 0
                        for w in words:
                            if w_len + len(w) + 1 <= chunk_size:
                                w_chunk.append(w)
                                w_len += len(w) + 1
                            else:
                                segments.append(" ".join(w_chunk))
                                w_chunk = [w]
                                w_len = len(w)
                        if w_chunk:
                            segments.append(" ".join(w_chunk))
                        current = ""
                    else:
                        current = s
            if current:
                segments.append(current)

    chunks = []
    current_chunk = ""
    for seg in segments:
        if not current_chunk:
            current_chunk = seg
        elif len(current_chunk) + len(seg) + 1 <= chunk_size:
            current_chunk = f"{current_chunk}\n{seg}"
        else:
            chunks.append(current_chunk)
            overlap_text = current_chunk[-overlap:] if len(current_chunk) > overlap else current_chunk
            current_chunk = f"{overlap_text}\n{seg}"

    if current_chunk and (not chunks or current_chunk != chunks[-1]):
        chunks.append(current_chunk)

    final_chunks = []
    for c in chunks:
        formatted = f"{header}\n{c}".strip() if header else c
        final_chunks.append(formatted)

    return final_chunks


def _ocr_image_bytes_or_file(target: Any) -> str:
    """Run RapidOCR on file path or raw image bytes."""
    ocr = get_ocr_engine()
    try:
        results, _ = ocr(target)
        if results:
            lines = [r[1] for r in results if len(r) > 1 and r[1].strip()]
            return "\n".join(lines)
    except Exception:
        pass
    return ""


def extract_pdf_content(pdf_path: str, filename: str) -> List[Dict[str, Any]]:
    """
    Extracts text from PDF page by page.
    Automatically applies RapidOCR if a page has little/no text (scanned PDF / flyer / image page).
    Returns list of page dicts: [{"page": int, "text": str, "is_ocr": bool}]
    """
    pages = []
    try:
        with pymupdf.open(pdf_path) as doc:
            for page_num in range(len(doc)):
                page = doc[page_num]
                text = page.get_text("text").strip()
                is_ocr = False

                # If page has minimal text, it's likely a scan or image-based slide
                if len(text) < 40:
                    try:
                        pix = page.get_pixmap(dpi=150)
                        img_bytes = pix.tobytes("png")
                        ocr_text = _ocr_image_bytes_or_file(img_bytes)
                        if ocr_text.strip():
                            text = f"[OCR Extracted from Page {page_num + 1} Image]:\n{ocr_text.strip()}"
                            is_ocr = True
                    except Exception:
                        pass

                if text.strip():
                    pages.append({
                        "page": page_num + 1,  # 1-indexed for humans
                        "text": text,
                        "is_ocr": is_ocr,
                    })
    except Exception:
        pass

    return pages


def extract_image_content(image_path: str, filename: str) -> Dict[str, Any]:
    """
    Extracts text and visual descriptions from an image.
    Uses RapidOCR for instantaneous, verbatim text/table extraction.
    If text is sparse (e.g. diagrams, charts, photos), invokes Ollama Vision for visual scene analysis.
    """
    ocr_text = _ocr_image_bytes_or_file(image_path)
    vision_desc = None

    # If OCR produced no readable text (e.g. diagrams, charts, photos, artwork), analyze with vision model
    if not ocr_text.strip():
        vision_desc = ollama_client.describe_image_with_vision(image_path, timeout=20)

    sections = []
    if vision_desc:
        sections.append(f"Visual Scene & Diagram Summary:\n{vision_desc.strip()}")
    if ocr_text:
        sections.append(f"Extracted Text & Data:\n{ocr_text.strip()}")
    elif not vision_desc:
        sections.append("[Image attached without readable text or visual description]")

    combined_text = "\n\n".join(sections)
    return {
        "text": combined_text,
        "ocr_text": ocr_text,
        "vision_desc": vision_desc,
        "is_ocr": bool(ocr_text),
    }


def embed_document(conversation_id: int, file_path: str, filename: Optional[str] = None) -> Dict[str, Any]:
    """
    Embeds any supported document (PDF or Image) into ChromaDB scoped to the conversation.
    Returns status metadata with chunk counts.
    """
    p = Path(file_path)
    fname = filename or p.name
    ext = p.suffix.lower()

    collection = _get_collection(conversation_id)
    documents, ids, metadatas = [], [], []

    total_pages = 1
    ocr_used = False

    if ext == ".pdf":
        pages = extract_pdf_content(str(p), fname)
        total_pages = len(pages)
        chunk_idx = 0
        for page_info in pages:
            if page_info["is_ocr"]:
                ocr_used = True
            header = f"[Document: {fname} | Page {page_info['page']}]"
            chunks = _chunk_text(page_info["text"], header=header, chunk_size=800, overlap=120)
            for c in chunks:
                chunk_id = f"c{conversation_id}-{fname}-p{page_info['page']}-{chunk_idx}"
                documents.append(c)
                ids.append(chunk_id)
                metadatas.append({
                    "source": fname,
                    "type": "pdf",
                    "page": page_info["page"],
                    "chunk_index": chunk_idx,
                    "conversation_id": conversation_id,
                })
                chunk_idx += 1

    elif ext in {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"}:
        img_info = extract_image_content(str(p), fname)
        ocr_used = img_info["is_ocr"]
        header = f"[Document: {fname} (Image)]"
        chunks = _chunk_text(img_info["text"], header=header, chunk_size=800, overlap=120)
        chunk_idx = 0
        for c in chunks:
            chunk_id = f"c{conversation_id}-{fname}-img-{chunk_idx}"
            documents.append(c)
            ids.append(chunk_id)
            metadatas.append({
                "source": fname,
                "type": "image",
                "page": 1,
                "chunk_index": chunk_idx,
                "conversation_id": conversation_id,
            })
            chunk_idx += 1

    if documents:
        batch_size = 100
        for i in range(0, len(documents), batch_size):
            collection.add(
                documents=documents[i:i + batch_size],
                ids=ids[i:i + batch_size],
                metadatas=metadatas[i:i + batch_size],
            )

    return {
        "filename": fname,
        "type": "pdf" if ext == ".pdf" else "image",
        "chunks": len(documents),
        "pages": total_pages,
        "ocr_used": ocr_used,
    }


def embed_pdf(conversation_id: int, pdf_path: str) -> int:
    """Backward-compatible helper."""
    res = embed_document(conversation_id, pdf_path)
    return res["chunks"]


def delete_conversation_documents(conversation_id: int) -> None:
    try:
        _client.delete_collection(name=f"conversation_{conversation_id}")
    except Exception:
        pass


def has_documents(conversation_id: int) -> bool:
    try:
        return _get_collection(conversation_id).count() > 0
    except Exception:
        return False


def list_documents(conversation_id: int) -> List[Dict[str, Any]]:
    """Returns list of distinct indexed files with chunk count and type."""
    collection = _get_collection(conversation_id)
    if collection.count() == 0:
        return []
    data = collection.get(include=["metadatas"])
    metadatas = data.get("metadatas", [])
    doc_stats: Dict[str, Dict[str, Any]] = {}
    for m in metadatas:
        if not m:
            continue
        src = m.get("source", "Unknown")
        if src not in doc_stats:
            doc_stats[src] = {
                "filename": src,
                "type": m.get("type", "unknown"),
                "chunks": 0,
                "pages": set(),
            }
        doc_stats[src]["chunks"] += 1
        if "page" in m:
            doc_stats[src]["pages"].add(m["page"])

    return [
        {
            "filename": v["filename"],
            "type": v["type"],
            "chunks": v["chunks"],
            "page_count": len(v["pages"]),
        }
        for v in doc_stats.values()
    ]


def query_context(
    conversation_id: int,
    query: str,
    n_results: int = 5,
) -> List[Dict[str, Any]]:
    """
    Performs vector similarity search against the conversation's documents.
    Returns ranked chunks with source citations, page numbers, and distance metrics.
    """
    collection = _get_collection(conversation_id)
    total_count = collection.count()
    if total_count == 0:
        return []

    fetch_k = min(n_results, total_count)
    results = collection.query(
        query_texts=[query],
        n_results=fetch_k,
        include=["documents", "metadatas", "distances"],
    )

    contexts = []
    if not results or not results["documents"] or not results["documents"][0]:
        return []

    docs = results["documents"][0]
    has_metas = bool(results.get("metadatas") and len(results["metadatas"]) > 0 and len(results["metadatas"][0]) == len(docs))
    has_dists = bool(results.get("distances") and len(results["distances"]) > 0 and len(results["distances"][0]) == len(docs))
    metas = results["metadatas"][0] if has_metas else [{}] * len(docs)
    dists = results["distances"][0] if has_dists else [0.0] * len(docs)

    for doc, meta, dist in zip(docs, metas, dists):
        meta_dict = meta if isinstance(meta, dict) else {}
        contexts.append({
            "text": doc,
            "source": meta_dict.get("source", "Document"),
            "page": meta_dict.get("page", 1),
            "type": meta_dict.get("type", "pdf"),
            "distance": round(float(dist), 4),
        })

    return contexts
