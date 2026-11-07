import { useState, useMemo } from "react";

function groupByRecency(conversations) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);

  const groups = { Today: [], Yesterday: [], Older: [] };
  for (const c of conversations) {
    const created = new Date(c.created_at);
    if (created >= startOfToday) groups.Today.push(c);
    else if (created >= startOfYesterday) groups.Yesterday.push(c);
    else groups.Older.push(c);
  }
  return groups;
}

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRequestDelete,
  onRequestClearAll,
  onRequestQuit,
}) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter((c) => c.title && c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const groups = groupByRecency(filteredConversations);

  return (
    <div className="flex h-full w-72 flex-col border-r border-hairline/60 bg-ink select-none">
      {/* Sleek App Branding */}
      <div className="px-5 py-4 border-b border-hairline/40">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/icon.png"
              alt="Presy AI"
              className="h-9 w-9 rounded-xl object-contain drop-shadow-md transition-transform hover:scale-105"
            />
            <div>
              <h1 className="font-semibold text-base text-paper tracking-tight leading-none">
                Presy AI
              </h1>
              <p className="text-[10px] text-muted/70 tracking-wider uppercase font-medium mt-1">
                Local AI Assistant
              </p>
            </div>
          </div>
          <button
            onClick={onNewChat}
            title="Start New Chat (Ctrl+N)"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline/60 bg-panel/70 text-paper/80 hover:border-amber/50 hover:bg-raised hover:text-amber transition"
          >
            <span className="text-base font-light">+</span>
          </button>
        </div>
      </div>

      {/* New Chat & Research Buttons */}
      <div className="p-3 space-y-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onNewChat?.("general")}
            className="group flex flex-1 items-center justify-between rounded-xl border border-hairline/70 bg-panel/80 px-3 py-2 text-left text-xs font-semibold text-paper transition hover:border-amber/50 hover:bg-raised shadow-sm"
          >
            <span className="flex items-center gap-2">
              <span className="text-amber text-sm font-bold group-hover:rotate-90 transition-transform duration-200">+</span>
              <span>New Chat</span>
            </span>
            <kbd className="rounded border border-hairline/60 bg-ink/70 px-1.5 py-0.5 text-[10px] font-mono text-muted/70">
              Ctrl+N
            </kbd>
          </button>

          <button
            onClick={() => onNewChat?.("research")}
            title="Start fresh Multimodal Document & Image Research chat"
            className="flex items-center gap-1.5 rounded-xl border border-amber/40 bg-amber/10 px-2.5 py-2 text-xs font-semibold text-amber hover:bg-amber/20 hover:border-amber transition shadow-sm"
          >
            <span>🔬</span>
            <span>Research</span>
          </button>
        </div>

        {conversations.length > 3 && (
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-xs text-muted/60 pointer-events-none">🔍</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="w-full rounded-lg border border-hairline/50 bg-panel/50 py-1.5 pl-8 pr-3 text-xs text-paper placeholder:text-muted/60 focus:border-amber/60 focus:outline-none focus:bg-panel transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 text-[11px] text-muted hover:text-paper"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto px-3 py-1">
        {filteredConversations.length === 0 && (
          <div className="px-3 py-10 text-center">
            <p className="text-xs text-muted/80">
              {searchQuery ? "No matching chats found." : "No conversations yet."}
            </p>
            {!searchQuery && (
              <p className="mt-1 text-[11px] text-muted/50">Click New Chat or Research to begin</p>
            )}
          </div>
        )}

        {Object.entries(groups).map(([label, items]) =>
          items.length === 0 ? null : (
            <div key={label} className="mb-4">
              <p className="mb-1.5 px-2 text-[10px] font-semibold text-muted/70 uppercase tracking-wider">{label}</p>
              {items.map((c) => {
                const isActive = c.id === activeId;
                return (
                  <div
                    key={c.id}
                    className={`group mb-1 flex items-center rounded-xl transition ${
                      isActive
                        ? "bg-panel border border-amber/40 shadow-sm"
                        : "hover:bg-panel/50 border border-transparent"
                    }`}
                  >
                    <button
                      onClick={() => onSelect(c.id)}
                      className={`flex-1 truncate px-3 py-2 text-left text-xs font-medium transition ${
                        isActive ? "text-amber font-semibold" : "text-muted hover:text-paper"
                      }`}
                    >
                      {c.title}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRequestDelete(c);
                      }}
                      title="Delete conversation"
                      className={`mr-1.5 flex h-6 w-6 items-center justify-center rounded-lg text-xs transition ${
                        isActive
                          ? "opacity-70 hover:opacity-100 text-muted hover:text-clay hover:bg-clay/15"
                          : "opacity-0 group-hover:opacity-80 hover:!opacity-100 text-muted hover:text-clay hover:bg-clay/15"
                      }`}
                    >
                      🗑️
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Clean Minimalist Footer */}
      <div className="border-t border-hairline/60 bg-panel/30 px-4 py-3">
        <div className="flex items-center justify-between text-xs">
          {conversations.length > 0 ? (
            <button
              onClick={onRequestClearAll}
              className="text-muted/70 hover:text-clay transition text-xs font-medium flex items-center gap-1"
              title="Delete all conversations and start fresh"
            >
              <span>🗑️</span>
              <span>Clear chats</span>
            </button>
          ) : <span />}

          <button
            onClick={onRequestQuit}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-muted hover:bg-clay/15 hover:text-clay transition text-xs font-medium"
            title="Exit Application"
          >
            <span>⏻</span> Exit App
          </button>
        </div>
      </div>
    </div>
  );
}
