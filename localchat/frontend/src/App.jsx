import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import ChatWindow from "./components/ChatWindow.jsx";
import ConfirmModal from "./components/ConfirmModal.jsx";
import {
  checkHealth,
  getModels,
  createConversation,
  listConversations,
  deleteConversation,
  clearAllConversations,
  quitApp,
} from "./api/client.js";

export default function App() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [ollamaUp, setOllamaUp] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null); // conversation object or "ALL" or "QUIT"
  const [availableModels, setAvailableModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState("qwen2.5vl:7b");
  const [initialMode, setInitialMode] = useState("general");

  useEffect(() => {
    refreshConversations();
    checkHealth()
      .then((data) => setOllamaUp(data.ollama_available))
      .catch(() => setOllamaUp(false));
    getModels()
      .then((data) => {
        if (data.models && data.models.length > 0) {
          setAvailableModels(data.models);
          setSelectedModel(data.default || data.models[0]);
        }
      })
      .catch(() => {});
  }, []);

  // Global keyboard shortcuts (Ctrl+N for new chat)
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        handleNewChat("general");
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [conversations, activeId]);

  async function refreshConversations() {
    try {
      const list = await listConversations();
      if (!list || list.length === 0) {
        // Automatically create a clean, fresh chat on first run or empty state
        const conv = await createConversation();
        setConversations([conv]);
        setActiveId(conv.id);
      } else {
        setConversations(list);
        if (!activeId || !list.some((c) => c.id === activeId)) {
          setActiveId(list[0].id);
        }
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
    }
  }

  async function handleNewChat(mode = "general") {
    try {
      setInitialMode(mode);
      const conv = await createConversation();
      setConversations((c) => [conv, ...c]);
      setActiveId(conv.id);
    } catch (err) {
      console.error("Failed to create new chat:", err);
    }
  }

  async function confirmDelete() {
    try {
      if (pendingDelete === "QUIT") {
        await quitApp();
        window.close();
        return;
      }
      if (pendingDelete === "ALL") {
        await clearAllConversations();
        const fresh = await createConversation();
        setConversations([fresh]);
        setActiveId(fresh.id);
        setInitialMode("general");
      } else if (pendingDelete && pendingDelete.id) {
        await deleteConversation(pendingDelete.id);
        const remaining = conversations.filter((conv) => conv.id !== pendingDelete.id);
        if (remaining.length === 0) {
          const fresh = await createConversation();
          setConversations([fresh]);
          setActiveId(fresh.id);
          setInitialMode("general");
        } else {
          setConversations(remaining);
          if (pendingDelete.id === activeId) {
            setActiveId(remaining[0].id);
          }
        }
      }
    } catch (err) {
      console.error("Deletion failed:", err);
    } finally {
      setPendingDelete(null);
    }
  }

  const activeConversation = conversations.find((c) => c.id === activeId);

  return (
    <div className="flex h-screen bg-ink">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={(id) => {
          setActiveId(id);
          setInitialMode("general");
        }}
        onNewChat={handleNewChat}
        onRequestDelete={(conv) => setPendingDelete(conv)}
        onRequestClearAll={() => setPendingDelete("ALL")}
        onRequestQuit={() => setPendingDelete("QUIT")}
      />
      {activeId ? (
        <ChatWindow
          key={activeId}
          conversationId={activeId}
          conversationTitle={activeConversation?.title}
          onFirstMessageSent={refreshConversations}
          selectedModel={selectedModel}
          initialMode={initialMode}
          onRequestDelete={(conv) => setPendingDelete(conv || activeConversation)}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <button
            onClick={() => handleNewChat("general")}
            className="rounded-xl bg-gradient-to-r from-amber to-[#c99538] px-6 py-3 text-sm font-semibold text-ink shadow-lg shadow-amber/15 hover:brightness-105 transition"
          >
            Start your first chat
          </button>
        </div>
      )}

      <ConfirmModal
        open={pendingDelete !== null}
        title={
          pendingDelete === "QUIT"
            ? "Close Presy AI?"
            : pendingDelete === "ALL"
            ? "Clear all conversations?"
            : `Delete "${pendingDelete?.title}"?`
        }
        description={
          pendingDelete === "QUIT"
            ? "This will safely stop the local background server and close the application."
            : pendingDelete === "ALL"
            ? "This permanently deletes every conversation and any documents you've uploaded. This can't be undone."
            : "This permanently deletes this conversation and anything it learned from uploaded files. This can't be undone."
        }
        confirmLabel={
          pendingDelete === "QUIT" ? "Close App" : pendingDelete === "ALL" ? "Clear everything" : "Delete"
        }
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
