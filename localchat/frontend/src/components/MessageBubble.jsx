import { useMemo, useState } from "react";
import { marked } from "marked";
import { getFileUrl } from "../api/client.js";

marked.setOptions({
  breaks: true,
  gfm: true,
});

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"];

function isImageFile(filename) {
  if (!filename) return false;
  const lower = filename.toLowerCase();
  return IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export default function MessageBubble({
  role,
  content,
  imageFilename,
  sources,
  conversationId,
  onRegenerate,
}) {
  const isUser = role === "user";
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [selectedSource, setSelectedSource] = useState(null);
  const [showLightbox, setShowLightbox] = useState(false);

  const isImg = isImageFile(imageFilename);
  const fileUrl = imageFilename && conversationId ? getFileUrl(conversationId, imageFilename) : null;

  const html = useMemo(() => {
    if (isUser) return null;
    try {
      return marked.parse(content || "");
    } catch {
      return content;
    }
  }, [content, isUser]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSpeak = () => {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    // Strip markdown symbols for clean speech
    const plainText = content
      .replace(/[*_#`~\[\]]/g, "")
      .replace(/https?:\/\/\S+/g, "")
      .trim();

    if (!plainText) return;
    const utterance = new SpeechSynthesisUtterance(plainText);
    utterance.rate = 1.0;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <>
      <div className={`group flex w-full gap-3 ${isUser ? "justify-end" : "justify-start"} animate-fadeIn`}>
        {!isUser && (
          <img
            src="/icon.png"
            alt="Presy AI"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl object-contain drop-shadow-sm"
          />
        )}

        <div
          className={`relative max-w-2xl rounded-2xl px-5 py-3.5 text-sm leading-relaxed transition-all shadow-sm ${
            isUser
              ? "rounded-tr-sm bg-gradient-to-br from-amber to-[#c99538] text-ink font-medium shadow-amber/10"
              : "rounded-tl-sm border border-hairline/60 bg-raised text-paper shadow-black/20"
          }`}
        >
          {/* File Attachment Card / Image Preview */}
          {imageFilename && (
            <div className="mb-3">
              {isImg && fileUrl ? (
                <div className="relative group/img overflow-hidden rounded-xl border border-hairline bg-black/20 max-w-xs shadow-sm">
                  <img
                    src={fileUrl}
                    alt={imageFilename}
                    className="max-h-56 w-auto object-cover cursor-pointer hover:scale-[1.02] transition duration-200"
                    onClick={() => setShowLightbox(true)}
                  />
                  <div
                    onClick={() => setShowLightbox(true)}
                    className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 flex items-center justify-center cursor-pointer transition text-white text-xs font-medium gap-1"
                  >
                    <span>🔍 View Full</span>
                  </div>
                  <div className="bg-panel/90 px-2.5 py-1 text-[11px] font-mono text-muted truncate border-t border-hairline/40">
                    🖼️ {imageFilename}
                  </div>
                </div>
              ) : (
                <div
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium border ${
                    isUser
                      ? "bg-black/15 border-black/20 text-ink"
                      : "bg-panel border-hairline text-paper"
                  }`}
                >
                  <span className="text-base">{isImg ? "🖼️" : "📄"}</span>
                  <div className="flex flex-col">
                    <span className="font-mono text-[11px] truncate max-w-[240px]">{imageFilename}</span>
                    <span className="text-[10px] opacity-70">
                      {isImg ? "Image indexed" : "Document indexed"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Message Content */}
          {isUser ? (
            <div className="whitespace-pre-wrap">{content}</div>
          ) : (
            <div
              className="prose-chat text-paper"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )}

          {/* Retrieved Grounding Sources & Citations */}
          {!isUser && sources && sources.length > 0 && (
            <div className="mt-3.5 border-t border-hairline/50 pt-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber uppercase tracking-wider mb-2">
                <span>📚</span>
                <span>Sources & Grounding ({sources.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sources.map((s, idx) => {
                  const isSelected = selectedSource === idx;
                  const isPdf = s.type === "pdf";
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedSource(isSelected ? null : idx)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition cursor-pointer ${
                        isSelected
                          ? "border-amber bg-amber/15 text-amber font-semibold shadow-sm"
                          : "border-hairline/70 bg-panel/80 text-paper/90 hover:border-amber/50 hover:bg-raised"
                      }`}
                      title="Inspect context snippet"
                    >
                      <span className="text-[11px]">{isPdf ? "📄" : "🖼️"}</span>
                      <span className="truncate max-w-[150px]">{s.source}</span>
                      {s.page && <span className="text-[10px] opacity-75 font-mono">p.{s.page}</span>}
                    </button>
                  );
                })}
              </div>

              {/* Context Snippet Inspector */}
              {selectedSource !== null && sources[selectedSource] && (
                <div className="mt-2.5 rounded-xl border border-amber/30 bg-panel/95 p-3 text-xs shadow-inner animate-fadeIn">
                  <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-hairline">
                    <span className="font-semibold text-amber flex items-center gap-1.5 text-[11px]">
                      <span>{sources[selectedSource].type === "pdf" ? "📄" : "🖼️"}</span>
                      <span>{sources[selectedSource].source}</span>
                      {sources[selectedSource].page && (
                        <span className="text-muted font-normal">Page {sources[selectedSource].page}</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedSource(null)}
                      className="text-muted hover:text-paper px-1.5 py-0.5 rounded text-xs transition"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="text-[10px] text-muted mb-1 uppercase tracking-wider font-semibold">Excerpts used:</div>
                  <div className="rounded-lg bg-ink/80 p-2.5 font-mono text-[11px] leading-relaxed text-paper/90 border border-hairline/40 max-h-36 overflow-y-auto whitespace-pre-wrap select-text">
                    {sources[selectedSource].snippet}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Clean Action Toolbar (No "Local Ollama" text!) */}
          {!isUser && content && (
            <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-hairline/40 pt-2 text-xs text-muted">
              {/* Read Aloud Button */}
              {"speechSynthesis" in window && (
                <button
                  type="button"
                  onClick={handleSpeak}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition ${
                    speaking ? "bg-amber/20 text-amber font-semibold" : "hover:bg-panel hover:text-paper text-muted"
                  }`}
                  title={speaking ? "Stop speaking" : "Read aloud"}
                >
                  <span>{speaking ? "⏹️ Stop" : "🔊 Listen"}</span>
                </button>
              )}

              {/* Copy Button */}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted hover:bg-panel hover:text-paper transition"
                title="Copy message"
              >
                {copied ? (
                  <>
                    <span className="text-emerald-400">✓</span> Copied
                  </>
                ) : (
                  <>
                    <span>📋</span> Copy
                  </>
                )}
              </button>

              {/* Regenerate Button if handler provided */}
              {onRegenerate && (
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted hover:bg-panel hover:text-paper transition"
                  title="Regenerate response"
                >
                  <span>🔄</span> Retry
                </button>
              )}
            </div>
          )}
        </div>

        {isUser && (
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-panel border border-hairline/60 text-xs font-semibold text-muted">
            You
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {showLightbox && fileUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn"
          onClick={() => setShowLightbox(false)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-hairline bg-panel p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-hairline mb-2">
              <span className="font-mono text-xs text-paper truncate max-w-md">{imageFilename}</span>
              <button
                onClick={() => setShowLightbox(false)}
                className="rounded-lg bg-raised px-2.5 py-1 text-xs text-muted hover:text-paper transition"
              >
                ✕ Close
              </button>
            </div>
            <img
              src={fileUrl}
              alt={imageFilename}
              className="max-h-[75vh] w-auto max-w-full rounded-xl object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </>
  );
}
