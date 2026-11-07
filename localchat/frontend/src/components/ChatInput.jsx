import { useRef, useState, useEffect, forwardRef, useImperativeHandle } from "react";

const MODES = [
  { id: "general", label: "Auto", icon: "⚡", desc: "Adaptive general assistant" },
  { id: "research", label: "Research", icon: "🔬", desc: "In-depth document analysis & extraction" },
  { id: "think", label: "Deep Think", icon: "🧠", desc: "Step-by-step rigorous reasoning" },
  { id: "code", label: "Code", icon: "💻", desc: "Production code & architecture" },
  { id: "write", label: "Write", icon: "✍️", desc: "Polished creative writing & editing" },
];

const ChatInput = forwardRef(function ChatInput(
  { onSend, disabled, currentMode = "general", onSelectMode },
  ref
) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

  useImperativeHandle(ref, () => ({
    openFilePicker: () => {
      fileInputRef.current?.click();
    },
    setPrompt: (newPrompt) => {
      setText(newPrompt);
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.style.height = "auto";
        setTimeout(() => {
          if (textareaRef.current) {
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
          }
        }, 10);
      }
    },
  }));

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setPreviewUrl(null);
    }
  }, [file]);

  // Speech Recognition setup
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      };

      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
    }
  }, []);

  const toggleSpeech = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const handlePolishPrompt = () => {
    if (!text.trim()) return;
    const trimmed = text.trim();
    // Intelligent client-side prompt enhancement
    const enhanced = `Please provide a thorough, structured, and comprehensive response to the following request:

${trimmed}

Key Requirements:
- Explain core concepts with precision and clear examples.
- Highlight best practices, edge cases, or nuances.
- Maintain a structured format with headings and bullet points where helpful.`;
    setText(enhanced);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      setTimeout(() => {
        textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
      }, 10);
    }
  };

  function handleSubmit(e) {
    e?.preventDefault();
    if (!text.trim() && !file) return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
    onSend(text.trim(), file);
    setText("");
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  }

  const handleInput = (e) => {
    setText(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  };

  return (
    <form onSubmit={handleSubmit} className="border-t border-hairline/60 bg-ink/90 px-6 py-3.5 backdrop-blur-xl">
      {/* File Attachment Pill */}
      {file && (
        <div className="mx-auto mb-2.5 flex max-w-3xl items-center gap-3">
          <div className="group relative flex items-center gap-2.5 rounded-xl border border-hairline/80 bg-raised px-3 py-2 text-xs text-paper shadow-sm">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Upload preview"
                className="h-9 w-9 rounded-lg object-cover border border-hairline"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/10 text-red-400 font-bold text-sm">
                📄
              </div>
            )}
            <div className="flex flex-col">
              <span className="font-medium text-paper max-w-[220px] truncate">{file.name}</span>
              <span className="text-[10px] text-muted">{formatFileSize(file.size)} • Ready to Index</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="ml-2 flex h-6 w-6 items-center justify-center rounded-full bg-panel text-muted hover:bg-clay/20 hover:text-clay transition"
              title="Remove attachment"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main Input Box */}
      <div className="mx-auto flex max-w-3xl flex-col rounded-2xl border border-hairline/70 bg-panel/90 shadow-lg shadow-black/20 focus-within:border-amber/60 focus-within:ring-1 focus-within:ring-amber/20 transition">
        {/* Text Area */}
        <div className="relative px-4 pt-3 pb-1">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleInput}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Ask anything, analyze documents, write code, or attach files..."
            rows={1}
            className="max-h-44 w-full resize-none bg-transparent text-sm text-paper placeholder:text-muted/60 focus:outline-none leading-relaxed"
          />
        </div>

        {/* Bottom Toolbar inside the input card */}
        <div className="flex items-center justify-between px-3 pb-2.5 pt-1 border-t border-hairline/30">
          {/* Left tools: Mode Pills & Attachments */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Attachment Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach PDF Document or Image"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-paper hover:bg-raised transition"
            >
              📎
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />

            {/* Voice Dictation Button */}
            {"SpeechRecognition" in window || "webkitSpeechRecognition" in window ? (
              <button
                type="button"
                onClick={toggleSpeech}
                title={isListening ? "Listening... click to stop" : "Voice Dictation"}
                className={`flex h-8 items-center gap-1 rounded-lg px-2 text-xs transition ${
                  isListening
                    ? "bg-red-500/20 text-red-400 font-semibold animate-pulse"
                    : "text-muted hover:text-paper hover:bg-raised"
                }`}
              >
                <span>🎙️</span>
                {isListening && <span className="text-[10px]">Listening...</span>}
              </button>
            ) : null}

            {/* Prompt Polish / Magic Wand */}
            {text.trim().length > 5 && (
              <button
                type="button"
                onClick={handlePolishPrompt}
                title="Enhance & polish prompt structure"
                className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-amber/90 hover:text-amber hover:bg-amber/10 transition"
              >
                <span>✨</span>
                <span className="text-[11px] font-medium hidden sm:inline">Polish</span>
              </button>
            )}

            {/* Mode Pills */}
            <div className="flex items-center gap-1 pl-1 border-l border-hairline/40 overflow-x-auto py-0.5 max-w-full">
              {MODES.map((m) => {
                const isActive = (currentMode || "general") === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode?.(m.id)}
                    title={m.desc}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition whitespace-nowrap ${
                      isActive
                        ? "bg-amber/15 text-amber border border-amber/30"
                        : "text-muted hover:text-paper hover:bg-raised"
                    }`}
                  >
                    <span>{m.icon}</span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right tools: Character count & Send Button */}
          <div className="flex items-center gap-2">
            {text.length > 0 && (
              <span className="text-[10px] text-muted/60 font-mono hidden sm:inline">
                {text.length} chars
              </span>
            )}

            <button
              type="submit"
              disabled={disabled || (!text.trim() && !file)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-r from-amber to-[#c99538] text-ink font-bold shadow-md shadow-amber/10 hover:brightness-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition"
              title="Send message (Enter)"
            >
              {disabled ? (
                <span className="inline-block animate-spin text-xs">⏳</span>
              ) : (
                <span className="text-sm">↑</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
});

export default ChatInput;
