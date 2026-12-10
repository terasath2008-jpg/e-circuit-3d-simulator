import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import type { ChatMessage } from '../types/circuit';

interface LabAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  circuitSummary: string;
}

const QUICK_PROMPTS = [
  'Diagnose my current circuit',
  'How do I wire a DPDT two-way fan?',
  'Why did my LED burn out?',
  'Calculate resistor for 12V LED',
];

export const LabAssistantDrawer: React.FC<LabAssistantDrawerProps> = ({
  isOpen,
  onClose,
  circuitSummary,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Hello Engineer! I am your E-CIRCUIT Lab Engineer. Ask me to diagnose wiring faults, calculate Ohm’s Law values, or design any circuit on your 3D workbench.',
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setLoading(true);
    setError(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 22000);
    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: apiMessages,
          circuitSummary,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error ?? `Request failed (${res.status})`);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.reply!,
          timestamp: Date.now(),
        },
      ]);
    } catch (err: unknown) {
      const msg =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Request timed out. Please try again.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI Lab Engineer.';
      setError(msg);
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <aside
      aria-label="AI Lab Engineer Chat"
      className="pointer-events-auto w-80 max-w-[90vw] h-full flex flex-col rounded-xl border border-sky-500/35 bg-[#090e1a]/95 shadow-[0_14px_45px_rgba(0,0,0,0.75)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/70">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-display font-bold text-white">AI Lab Engineer</h3>
            <p className="text-[10px] text-sky-400 font-mono-tech">Live Circuit Diagnostics</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI Assistant"
          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Conversation Thread */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto lab-scroll p-3 space-y-2.5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-6 bg-sky-500/20 border border-sky-500/40 text-sky-100'
                : 'mr-4 bg-slate-900 border border-slate-800 text-slate-200'
            }`}
          >
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="mr-4 rounded-lg px-3 py-2 bg-slate-900 border border-slate-800 text-xs text-sky-300 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            Analyzing circuit telemetry...
          </div>
        )}
        {error && (
          <div className="rounded-lg px-3 py-2 bg-red-500/15 border border-red-500/45 text-[11px] text-red-200">
            {error}
          </div>
        )}
      </div>

      {/* Quick Prompt Chips */}
      <div className="px-2.5 py-2 border-t border-slate-800/80 flex flex-wrap gap-1 bg-slate-950/50">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(q)}
            className="px-2 py-1 rounded text-[10px] bg-slate-800/90 hover:bg-sky-500/20 text-slate-300 hover:text-sky-200 border border-slate-700/80 transition cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-2.5 border-t border-slate-800 flex items-center gap-2 bg-slate-900/70"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about wiring, Ohm's law..."
          aria-label="Ask AI Lab Engineer"
          className="flex-1 px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="p-2 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};
