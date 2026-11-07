"""
Wrapper around the local Ollama server's /api/chat endpoint.

Unlike /api/generate (used in single-shot tools), /api/chat natively
understands a list of {role, content} turns -- which is exactly what a
chatbot with memory needs -- and lets any individual message carry an
attached image.

Sized for a 6GB laptop GPU (RTX 4050): qwen2.5vl:7b at 4-bit quantization
fits comfortably. If VRAM ever runs out, switch DEFAULT_MODEL below to
"qwen2.5vl:3b" -- no other code changes needed.
"""

import base64
import json
from typing import Generator, List, Dict, Any, Optional

import requests

OLLAMA_BASE_URL = "http://127.0.0.1:11434"
DEFAULT_MODEL = "qwen2.5vl:7b"


def get_default_model() -> str:
    models = list_local_models()
    if DEFAULT_MODEL in models:
        return DEFAULT_MODEL
    for m in models:
        if m.startswith(DEFAULT_MODEL):
            return m
    return models[0] if models else DEFAULT_MODEL


def _encode_image(image_path: str) -> str:
    with open(image_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def chat_stream(
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
) -> Generator[str, None, None]:
    """
    messages: a list like
        [{"role": "system", "content": "..."},
         {"role": "user", "content": "...", "images": ["<base64>"]},  # images optional
         {"role": "assistant", "content": "..."}]

    Yields text chunks as they stream in from the model.
    """
    target_model = model or get_default_model()
    payload = {
        "model": target_model,
        "messages": messages,
        "stream": True,
    }

    with requests.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload, stream=True, timeout=300) as response:
        response.raise_for_status()
        for line in response.iter_lines():
            if not line:
                continue
            try:
                chunk = json.loads(line.decode("utf-8", errors="replace"))
            except Exception:
                continue
            text = chunk.get("message", {}).get("content", "")
            if text:
                yield text
            if chunk.get("done"):
                break


def check_ollama_available() -> bool:
    try:
        response = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
        return response.status_code == 200
    except requests.RequestException:
        return False


def list_local_models() -> List[str]:
    try:
        response = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
        if response.status_code == 200:
            models = [m.get("name") for m in response.json().get("models", [])]
            if models:
                return models
    except Exception:
        pass
    return [DEFAULT_MODEL]


def describe_image_with_vision(image_path: str, model: str = None, timeout: int = 35) -> Optional[str]:
    """
    Calls the local vision model to generate a rich visual description of the image.
    Used for multimodal RAG indexing alongside RapidOCR.
    """
    try:
        b64 = _encode_image(image_path)
        target_model = model or DEFAULT_MODEL
        payload = {
            "model": target_model,
            "messages": [
                {
                    "role": "user",
                    "content": (
                        "Analyze this image in detail for document and knowledge indexing. "
                        "Describe key visual contents, diagrams, charts, graphs, tables, "
                        "structured values, and labels present. Be concise, factual, and accurate."
                    ),
                    "images": [b64],
                }
            ],
            "stream": False,
        }
        res = requests.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload, timeout=timeout)
        if res.status_code == 200:
            content = res.json().get("message", {}).get("content", "").strip()
            return content if content else None
    except Exception:
        pass
    return None


