"""
SQLite persistence for the local chatbot.

Two tables:
- conversations: one row per chat thread (shown in the sidebar)
- messages: every user/assistant turn, in order, so the chat has real memory
"""

import json
import sqlite3
from pathlib import Path
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

DB_PATH = Path(__file__).parent / "chat.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS conversations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            conversation_id INTEGER NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            image_filename TEXT,
            sources TEXT,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (conversation_id) REFERENCES conversations (id)
        )
        """
    )
    try:
        cur.execute("ALTER TABLE messages ADD COLUMN sources TEXT")
    except Exception:
        pass
    conn.commit()
    conn.close()


def create_conversation(title: str = "New chat") -> dict:
    conn = get_connection()
    cur = conn.cursor()
    now_iso = datetime.now(timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO conversations (title, created_at) VALUES (?, ?)",
        (title, now_iso),
    )
    conn.commit()
    conversation_id = cur.lastrowid
    conn.close()
    return {"id": conversation_id, "title": title, "created_at": now_iso}


def list_conversations() -> list[dict]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM conversations ORDER BY created_at DESC")
    rows = cur.fetchall()
    conn.close()
    return [dict(row) for row in rows]


def rename_conversation(conversation_id: int, title: str) -> None:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("UPDATE conversations SET title = ? WHERE id = ?", (title, conversation_id))
    conn.commit()
    conn.close()


def add_message(
    conversation_id: int,
    role: str,
    content: str,
    image_filename: Optional[str] = None,
    sources: Optional[List[Dict[str, Any]]] = None,
) -> int:
    conn = get_connection()
    cur = conn.cursor()
    sources_json = json.dumps(sources) if sources else None
    cur.execute(
        """
        INSERT INTO messages (conversation_id, role, content, image_filename, sources, timestamp)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (conversation_id, role, content, image_filename, sources_json, datetime.now(timezone.utc).isoformat()),
    )
    conn.commit()
    message_id = cur.lastrowid
    conn.close()
    return message_id


def delete_all_conversations() -> list[int]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT id FROM conversations")
    ids = [row["id"] for row in cur.fetchall()]
    cur.execute("DELETE FROM messages")
    cur.execute("DELETE FROM conversations")
    conn.commit()
    conn.close()
    return ids


def delete_conversation(conversation_id: int) -> None:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM messages WHERE conversation_id = ?", (conversation_id,))
    cur.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
    conn.commit()
    conn.close()


def get_messages(conversation_id: int) -> list[dict]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC",
        (conversation_id,),
    )
    rows = cur.fetchall()
    conn.close()
    result = []
    for row in rows:
        d = dict(row)
        if d.get("sources"):
            try:
                d["sources"] = json.loads(d["sources"])
            except Exception:
                d["sources"] = None
        else:
            d["sources"] = None
        result.append(d)
    return result
