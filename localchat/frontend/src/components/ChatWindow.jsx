import { useEffect, useRef, useState, useCallback } from "react";
import { getMessages, sendMessage, getDocuments } from "../api/client.js";
import MessageBubble from "./MessageBubble.jsx";
import ChatInput from "./ChatInput.jsx";

const SUGGESTIONS = [
  { icon: "🔬", title: "Document & Image Research", prompt: "Summarize the key findings, data points, and tables from the attached file with citations.", mode: "research", isResearch: true },
  { icon: "🧠", title: "Deep Reasoning", prompt: "Explain how transformer neural networks process attention step by step with an intuitive analogy.", mode: "think" },
  { icon: "💻", title: "Write Architecture Code", prompt: "Write a high-performance Python async worker pool with graceful shutdown and error handling.", mode: "code" },
  { icon: "✍️", title: "Creative & Editorial", prompt: "Draft a compelling executive pitch for an offline, private on-device AI system.", mode: "write" },
];

export default function ChatWindow({
  conversationId,
  conversationTitle,
  onFirstMessageSent,
  selectedModel,
  initialMode = "general",
  onRequestDelete,
}) {
  const [messages, setMessages] = useState([]);
  const [streaming, setStreaming] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [showDocsPanel, setShowDocsPanel] = useState(false);
  const [currentMode, setCurrentMode] = useState(initialMode || "general");
  const [isDragging, setIsDragging] = useState(false);
  const bottomRef = useRef(null);
  const chatInputRef = useRef(null);

  const refreshDocs = useCallback(() => {
    if (!conversationId) return;
    getDocuments(conversationId).then(setDocuments);
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    setMessages([]);
    setDocuments([]);
    setShowDocsPanel(false);
    setCurrentMode(initialMode || "general");
    getMessages(conversationId).then(setMessages);
    refreshDocs();
  }, [conversationId, refreshDocs, initialMode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function handleSend(text, file, overrideMode) {
    const wasFirstMessage = messages.length === 0;
    const modeToUse = overrideMode || currentMode;

    setMessages((m) => [
      ...m,
      {
        role: "user",
        content: text || (file ? `[Uploaded ${file.name}]` : ""),
        image_filename: file?.name,
      },
    ]);
    setStreaming(true);

    sendMessage(conversationId, text, file, {
      model: selectedModel,
      mode: modeToUse,
      onNote: (note) => {
        setMessages((m) => [...m, { role: "assistant", content: note }]);
        refreshDocs();
      },
      onSources: (sourcesList) => {
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last && last.role === "assistant") {
            return [...m.slice(0, -1), { ...last, sources: sourcesList }];
          }
          return [...m, { role: "assistant", content: "", sources: sourcesList, _streaming: true }];
        });
      },
      onChunk: (chunk) => {
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last && last.role === "assistant" && last._streaming) {
            return [...m.slice(0, -1), { ...last, content: last.content + chunk }];
          }
          return [...m, { role: "assistant", content: chunk, _streaming: true }];
        });
      },
      onDone: () => {
        setStreaming(false);
        refreshDocs();
        if (wasFirstMessage) onFirstMessageSent?.();
      },
      onError: (err) => {
        setStreaming(false);
        setMessages((m) => [
          ...m,
          { role: "assistant", content: `⚠️ ${err || "Error communicating with local model."}` },
        ]);
      },
    });
  }

  const handleRegenerate = () => {
    if (messages.length === 0 || streaming) return;
    // Find the last user message
    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUserMsg) return;
    handleSend(lastUserMsg.content, null);
  };

  const exportChatAsMarkdown = () => {
    if (messages.length === 0) return;
    let md = `# ${conversationTitle || "Chat Export"}\n*Exported on ${new Date().toLocaleString()}*\n\n---\n\n`;
    for (const m of messages) {
      const author = m.role === "user" ? "### You" : "### Presy AI";
      md += `${author}\n\n${m.content}\n\n`;
      if (m.sources && m.sources.length > 0) {
        md += `*Sources cited:*\n`;
        m.sources.forEach((s) => {
          md += `- ${s.source}${s.page ? ` (Page ${s.page})` : ""}\n`;
        });
        md += `\n`;
      }
      md += `---\n\n`;
    }

    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(conversationTitle || "chat").replace(/[^a-z0-9]/gi, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      handleSend("", droppedFile);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full flex-1 flex-col bg-ink"
    >
      {/* Drag and drop overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md border-2 border-dashed border-amber/80 m-4 rounded-3xl animate-fadeIn">
          <div className="text-center p-6 bg-panel/90 rounded-2xl border border-hairline shadow-2xl">
            <span className="text-4xl mb-2 block">📄</span>
            <p className="text-sm font-semibold text-paper">Drop file here to index</p>
            <p className="text-xs text-muted mt-1">Supports PDF, PNG, JPG, WEBP, BMP</p>
          </div>
        </div>
      )}

      {/* Sleek Top Header */}
      <div className="flex h-14 items-center justify-between border-b border-hairline/60 bg-ink/90 px-6 backdrop-blur-md relative z-10 select-none">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-paper text-sm truncate max-w-sm">
            {conversationTitle || "Chat"}
          </span>

          {streaming && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/10 px-2.5 py-0.5 text-[11px] font-medium text-amber animate-pulse">
              <span className="h-1.5 w-1.5 rounded-full bg-amber" />
              Thinking...
            </span>
          )}
        </div>

        {/* Clean Header Actions */}
        <div className="flex items-center gap-2">
          {/* Indexed Documents Indicator */}
          {documents.length > 0 && (
            <button
              onClick={() => setShowDocsPanel(!showDocsPanel)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber/30 bg-amber/10 px-2.5 py-1 text-xs font-medium text-amber hover:bg-amber/20 transition"
              title="View indexed knowledge documents"
            >
              <span>📚</span>
              <span>{documents.length} {documents.length === 1 ? "File" : "Files"}</span>
            </button>
          )}

          {/* Export Chat Button */}
          {messages.length > 0 && (
            <button
              onClick={exportChatAsMarkdown}
              title="Export chat as Markdown (.md)"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-panel/70 px-2.5 text-xs text-muted hover:text-paper hover:bg-raised transition"
            >
              <span>📥</span>
              <span className="hidden sm:inline">Export</span>
            </button>
          )}

          {/* Delete Current Chat Button */}
          {onRequestDelete && (
            <button
              onClick={() => onRequestDelete({ id: conversationId, title: conversationTitle })}
              title="Delete this chat"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline/60 bg-panel/70 text-muted hover:text-clay hover:border-clay/40 hover:bg-clay/10 transition"
            >
              <span>🗑️</span>
            </button>
          )}
        </div>
      </div>

      {/* Indexed Documents Dropdown Drawer */}
      {showDocsPanel && documents.length > 0 && (
        <div className="border-b border-hairline/60 bg-panel/95 px-6 py-3.5 backdrop-blur-md shadow-xl animate-fadeIn z-10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber flex items-center gap-1.5">
              <span>📚</span> Knowledge Base Documents
            </span>
            <button
              onClick={() => setShowDocsPanel(false)}
              className="text-xs text-muted hover:text-paper px-1.5 py-0.5 rounded"
            >
              ✕ Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {documents.map((d, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2.5 rounded-xl border border-hairline/70 bg-raised/70 p-2.5 text-xs shadow-sm"
              >
                <span className="text-lg">{d.type === "pdf" ? "📄" : "🖼️"}</span>
                <div className="flex flex-col truncate">
                  <span className="font-semibold text-paper truncate">{d.filename}</span>
                  <span className="text-[10px] text-muted font-mono">
                    {d.type === "pdf" ? `${d.page_count} pages • ` : "Image • "}
                    {d.chunks} chunks
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
        {messages.length === 0 && (
          <div className="mx-auto mt-8 max-w-xl text-center animate-fadeIn select-none">
            {/* Dedicated Fresh Research Hero Banner */}
            {currentMode === "research" ? (
              <div className="mb-6 rounded-2xl border border-amber/40 bg-gradient-to-br from-amber/15 via-panel to-panel p-5 text-left shadow-xl animate-fadeIn">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber/20 text-2xl text-amber shadow-sm">
                      🔬
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-paper">Fresh Document & Image Research</h3>
                      <p className="mt-1 text-xs text-muted leading-relaxed">
                        Attach a PDF or image to index into the Multimodal RAG pipeline. Ask deep questions, extract tables, and receive verbatim source citations.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => chatInputRef.current?.openFilePicker()}
                    className="shrink-0 flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber to-[#c99538] px-4 py-2.5 text-xs font-semibold text-ink shadow-md shadow-amber/20 hover:brightness-105 active:scale-95 transition"
                  >
                    <span>📎</span>
                    <span>Upload Document</span>
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex justify-center mb-5">
              <img
                src="/logo-transparent.png"
                alt="Presy AI"
                className="h-16 w-auto max-w-[280px] sm:max-w-[340px] object-contain drop-shadow-xl transition-transform hover:scale-105 duration-300"
              />
            </div>
            <h2 className="text-xl font-bold text-paper tracking-tight">How can I assist you today?</h2>
            <p className="mt-2 text-xs text-muted max-w-md mx-auto leading-relaxed">
              Your private on-device intelligence. Ask questions, analyze documents, write code, or attach PDFs and images for Multimodal RAG.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              {SUGGESTIONS.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setCurrentMode(s.mode);
                    if (s.isResearch) {
                      chatInputRef.current?.openFilePicker();
                    } else {
                      chatInputRef.current?.setPrompt(s.prompt);
                    }
                  }}
                  className={`group flex flex-col rounded-xl border p-3.5 text-left transition-all hover:scale-[1.01] ${
                    s.isResearch
                      ? "border-amber/40 bg-amber/5 hover:border-amber hover:bg-amber/10"
                      : "border-hairline/60 bg-panel/60 hover:border-amber/50 hover:bg-raised"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">{s.icon}</span>
                    <span className="text-xs font-semibold text-paper group-hover:text-amber transition">
                      {s.title}
                    </span>
                    {s.isResearch && (
                      <span className="rounded bg-amber/20 px-1.5 py-0.5 text-[9px] font-bold text-amber ml-auto">
                        + File
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted line-clamp-2 leading-relaxed">
                    {s.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <MessageBubble
            key={i}
            role={m.role}
            content={m.content}
            imageFilename={m.image_filename}
            sources={m.sources}
            conversationId={conversationId}
            onRegenerate={i === messages.length - 1 && m.role === "assistant" && !streaming ? handleRegenerate : null}
          />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Chat Input */}
      <ChatInput
        ref={chatInputRef}
        onSend={(text, file) => handleSend(text, file)}
        disabled={streaming}
        currentMode={currentMode}
        onSelectMode={setCurrentMode}
      />
    </div>
  );
}
