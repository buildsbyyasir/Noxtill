"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import type { DisplayMessage } from "./chat-panel";

const GREETING = "Hi, I'm the Noxtill assistant. Ask me anything about the product, pricing or features — I'll do my best to help.";

/**
 * PERF-11: the chat panel is loaded on demand, not in the initial bundle. Only this launcher
 * button ships on every page; the panel (`chat-panel.tsx` — panel JSX, `lucide-react` icons,
 * robot art and the `@/lib/marketing/chat-api` client) is dynamically imported with `ssr: false`
 * the first time the visitor opens the chat. The conversation history lives here in the parent,
 * so closing the panel (which unmounts it) does not lose the messages.
 * CLS (snap-audit-c, 24 Nov 2026): the launcher icon was `priority`, which forced a preload
 * link for a 26x18 icon; `loading="eager"` keeps it rendering on first paint without the
 * preload. No space is reserved for this widget, deliberately: the whole widget is
 * `position: fixed` (bottom-right, z-70), i.e. out of flow — it cannot shift layout, so a
 * min-height placeholder would add dead space instead of preventing shift.
 */
const ChatPanel = dynamic(() => import("./chat-panel").then((m) => m.ChatPanel), { ssr: false });

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([{ id: "greeting", role: "assistant", content: GREETING }]);

  return (
    // z-[70]: above the sticky site header (zIndex 60), which otherwise covered the panel's own header.
    <div className="nx-chat-root fixed bottom-4 right-4 z-70 flex flex-col items-end sm:bottom-7 sm:right-7">
      {open ? <ChatPanel messages={messages} setMessages={setMessages} onClose={() => setOpen(false)} /> : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close chat" : "Ask Noxtill AI"}
        aria-expanded={open}
        className="flex items-center gap-3 rounded-full bg-[#0C4B3B] py-2.5 pl-3 pr-6 text-left shadow-[0_14px_32px_-8px_rgba(7,51,40,0.55)] ring-1 ring-white/10 transition-transform hover:scale-[1.03] hover:bg-[#0F5A47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35D492]"
      >
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-white sm:h-11 sm:w-11">
          <Image src="/brand/noxtill-n.png" alt="Noxtill logo mark" width={26} height={18} loading="eager" className="h-auto w-[24px] object-contain" />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="font-display text-[15px] font-bold text-white sm:text-[16px]">Ask Noxtill AI</span>
          <span className="text-[12px] text-white/75 sm:text-[12.5px]">Sales &amp; support</span>
        </span>
      </button>
    </div>
  );
}
