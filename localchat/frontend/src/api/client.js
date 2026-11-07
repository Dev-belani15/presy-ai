const API_BASE = window.location.port === "5173" ? "http://localhost:8000" : "";

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  return res.json();
}

export async function getModels() {
  try {
    const res = await fetch(`${API_BASE}/api/models`);
    if (res.ok) return res.json();
  } catch {
    // fallback
  }
  return { models: ["qwen2.5vl:7b"], default: "qwen2.5vl:7b" };
}

export async function quitApp() {
  try {
    await fetch(`${API_BASE}/api/system/quit`, { method: "POST" });
  } catch {
    // ignore
  }
}

export async function createConversation() {
  const res = await fetch(`${API_BASE}/api/conversations`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to create conversation");
  return res.json();
}

export async function listConversations() {
  const res = await fetch(`${API_BASE}/api/conversations`);
  if (!res.ok) throw new Error("Failed to list conversations");
  return res.json();
}

export async function clearAllConversations() {
  const res = await fetch(`${API_BASE}/api/conversations`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to clear conversations");
  return res.json();
}

export async function deleteConversation(conversationId) {
  const res = await fetch(`${API_BASE}/api/conversations/${conversationId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete conversation");
  return res.json();
}

export async function getMessages(conversationId) {
  const res = await fetch(`${API_BASE}/api/conversations/${conversationId}/messages`);
  if (!res.ok) throw new Error("Failed to load messages");
  return res.json();
}

export async function getDocuments(conversationId) {
  try {
    const res = await fetch(`${API_BASE}/api/conversations/${conversationId}/documents`);
    if (res.ok) {
      const data = await res.json();
      return data.documents || [];
    }
  } catch {
    // fallback
  }
  return [];
}

export function getFileUrl(conversationId, filename) {
  if (!conversationId || !filename) return "";
  return `${API_BASE}/api/uploads/${conversationId}/${encodeURIComponent(filename)}`;
}

/**
 * Sends a chat message (with an optional file) and streams the reply.
 * onNote(text)     -- fires for system notes like "Document indexed"
 * onSources(list)  -- fires when RAG retrieves relevant document sources
 * onChunk(text)    -- fires per streamed token
 * onDone()         -- fires when the stream completes
 * onError(text)    -- fires on failure
 */
export function sendMessage(conversationId, message, file, { onNote, onSources, onChunk, onDone, onError, model, mode }) {
  const formData = new FormData();
  formData.append("conversation_id", conversationId);
  formData.append("message", message);
  if (model) formData.append("model", model);
  if (mode) formData.append("mode", mode);
  if (file) formData.append("file", file);

  fetch(`${API_BASE}/api/chat`, { method: "POST", body: formData })
    .then((res) => {
      if (!res.ok || !res.body) throw new Error("Chat request failed");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      function read() {
        reader.read().then(({ done, value }) => {
          if (done) return;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop();

          for (const evt of events) {
            const lines = evt.split("\n");
            let eventType = "message";
            let data = "";
            for (const line of lines) {
              if (line.startsWith("event:")) eventType = line.replace("event:", "").trim();
              if (line.startsWith("data:")) data += line.replace("data:", "");
            }
            if (eventType === "note") onNote?.(data.trim());
            else if (eventType === "sources") {
              try {
                onSources?.(JSON.parse(data.trim()));
              } catch {
                // ignore
              }
            }
            else if (eventType === "done") onDone?.();
            else if (eventType === "error") onError?.(data.trim());
            else {
              let chunkText = data;
              try {
                const parsed = JSON.parse(data);
                chunkText = typeof parsed === "string" ? parsed : (parsed.chunk || parsed.text || data);
              } catch {
                chunkText = data;
              }
              onChunk?.(chunkText);
            }
          }
          read();
        });
      }
      read();
    })
    .catch((err) => onError?.(err.message));
}
