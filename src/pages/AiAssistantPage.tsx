import { Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IntegratedTelemetrySnapshot, MonitoredLocation } from '../types/astro';

interface ChatEntry {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  contextLocation: string;
  createdAt: string;
  groundedSources?: string[];
}

interface AiAssistantPageProps {
  selectedLocation: MonitoredLocation;
  snapshot: IntegratedTelemetrySnapshot | null;
}

const SUGGESTED_QUESTIONS = [
  'What is the current flood risk in the selected region?',
  'Are there any detected forest fire hotspots nearby?',
  'What is the available cyclone and wind pressure information?',
  'Which verified hospitals are nearby for emergency support?',
  'What are the latest available satellite observations and reports?',
];

export function AiAssistantPage({
  selectedLocation,
  snapshot,
}: AiAssistantPageProps) {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/chat')
      .then((r) => r.json())
      .then((data: { messages?: ChatEntry[] }) => {
        if (data.messages) setMessages(data.messages);
      })
      .catch(() => {});
  }, []);

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || sending) return;
    setError(null);
    setSending(true);

    const optimisticUser: ChatEntry = {
      role: 'user',
      content: clean,
      contextLocation: selectedLocation.name,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput('');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: clean,
          locationId: selectedLocation.id,
          latestSnapshot: snapshot,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        groundedSources?: string[];
        error?: string;
      };
      if (!res.ok || !data.answer) {
        throw new Error(data.error ?? 'Assistant error');
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.answer!,
          contextLocation: selectedLocation.name,
          createdAt: new Date().toISOString(),
          groundedSources: data.groundedSources,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-800 pb-4">
        <p className="font-mono text-xs text-cyan-400">
          GROUNDED INTELLIGENCE AGENT · {selectedLocation.name.toUpperCase()}
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
          AI Disaster Assistant
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Queries ASTRO&apos;s actual SQLite database, live weather/satellite feeds, ML
          risk predictions, and verified OpenStreetMap hospital records. Never invents
          emergency updates.
        </p>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => void sendQuestion(q)}
            className="rounded border border-slate-700 bg-[#0D121D] px-3 py-1.5 text-left text-xs text-slate-300 transition-colors hover:border-cyan-500 hover:text-cyan-200 disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Log */}
      <div className="flex h-[440px] flex-col justify-between rounded-lg border border-slate-800 bg-[#0D121D]">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="py-12 text-center text-xs text-slate-400">
              Ask a question about flood risk, fire hotspots, cyclone conditions, nearby
              hospitals, or stored disaster reports for {selectedLocation.name}.
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                m.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-3xl rounded-lg border px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'border-cyan-500/40 bg-cyan-950/35 text-slate-100'
                    : 'border-slate-800 bg-[#07090E] text-slate-200'
                }`}
              >
                <p className="mb-1 font-mono text-[10px] text-slate-400">
                  {m.role === 'user' ? 'OPERATOR' : 'ASTRO AGENT'} · {m.contextLocation}
                </p>
                {m.content}
                {m.groundedSources && m.groundedSources.length > 0 && (
                  <p className="mt-2 border-t border-slate-800 pt-1.5 font-mono text-[10px] text-cyan-400">
                    Grounded Sources: {m.groundedSources.join(' | ')}
                  </p>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="font-mono text-xs text-cyan-300">
              Querying ASTRO database &amp; synthesizing telemetry...
            </div>
          )}
        </div>

        {error && (
          <div className="border-t border-rose-500/30 bg-rose-950/30 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="flex gap-2 border-t border-slate-800 p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask ASTRO about ${selectedLocation.name} disaster status...`}
            className="flex-1 rounded-md border border-slate-700 bg-[#07090E] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
