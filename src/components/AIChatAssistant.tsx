'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  User,
  RotateCcw,
  ShieldCheck,
  Copy,
  Check,
  AlertCircle,
  RefreshCw,
  HelpCircle,
  Calculator,
  FileCheck2,
  Lock,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  isError?: boolean;
  failedQuery?: string;
}

const INITIAL_WELCOME_MESSAGE: Message = {
  id: 'welcome_1',
  sender: 'ai',
  text: `Hello! I am **BidRakshak AI Copilot**, your intelligent conversational assistant for procurement compliance, tender analysis, and bid verification.

I can help you with:
- **Evidence-based calculations** (e.g. 1 year vs 2 years experience matching)
- **Mandatory clauses & disqualification rules** (why a high score never hides a mandatory failure)
- **Document audit logic** (distinguishing missing evidence from non-compliance)
- **OCR accuracy, conflicting documents, & data protection**
- **GeM guidelines, MSME/Udyam exemptions, & GFR 2017 rules**

Feel free to ask in **English, Hindi, or Hinglish**! How can I assist you today?`,
  timestamp: 'Just now',
};

interface SuggestedQuestion {
  label: string;
  query: string;
  icon?: string;
}

const SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  {
    label: '1 yr vs 2 yrs experience?',
    query: 'How do you calculate compliance if a bidder has 1 year of experience but 2 years are required?',
  },
  {
    label: 'Can high score hide mandatory fail?',
    query: 'Can a high overall score hide a failed mandatory requirement?',
  },
  {
    label: 'Missing vs Non-compliant?',
    query: 'How do you distinguish missing evidence from non-compliance?',
  },
  {
    label: 'What if OCR extracts wrong data?',
    query: 'What happens if OCR extracts incorrect information?',
  },
  {
    label: 'Can AI guarantee genuine doc?',
    query: 'Can AI guarantee that a document is genuine?',
  },
  {
    label: 'Conflicting documents?',
    query: 'What if two documents contain conflicting information?',
  },
  {
    label: 'Compliance vs AI Confidence?',
    query: 'Is the compliance score the same as AI confidence?',
  },
  {
    label: 'Can AI auto-reject bidder?',
    query: 'Can BidRakshak automatically approve or reject a bidder?',
  },
  {
    label: 'How is bidder data protected?',
    query: 'How is bidder data protected?',
  },
  {
    label: 'GST & Checksum verification?',
    query: 'How does BidRakshak verify GST registration and checksums?',
  },
  {
    label: 'MSME EMD waiver rules?',
    query: 'What are the rules for MSME/Udyam EMD exemption in tenders?',
  },
];

/**
 * Lightweight parser for markdown-like text formatting:
 * Supports **bold**, *italic*, `code`, bullet points, and headers.
 */
function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split('\n');

  return (
    <div className="space-y-1.5 leading-relaxed text-[12.5px]">
      {lines.map((line, lineIdx) => {
        const trimmed = line.trim();

        // Empty line
        if (!trimmed) {
          return <div key={lineIdx} className="h-1.5" />;
        }

        // Header ###
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={lineIdx} className="font-bold text-[13px] text-cyan-400 dark:text-cyan-300 mt-2 mb-1">
              {renderInlineStyles(trimmed.slice(4))}
            </h4>
          );
        }

        // Header ## or #
        if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
          const content = trimmed.replace(/^#+\s*/, '');
          return (
            <h3 key={lineIdx} className="font-bold text-[13.5px] text-blue-500 dark:text-blue-300 mt-2 mb-1">
              {renderInlineStyles(content)}
            </h3>
          );
        }

        // Bullet point - or *
        if (/^[-*]\s+/.test(trimmed)) {
          const content = trimmed.replace(/^[-*]\s+/, '');
          return (
            <div key={lineIdx} className="flex items-start gap-2 pl-1.5">
              <span className="text-cyan-500 dark:text-cyan-400 font-bold shrink-0 leading-5">•</span>
              <div className="flex-1">{renderInlineStyles(content)}</div>
            </div>
          );
        }

        // Numbered list 1. 2.
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={lineIdx} className="flex items-start gap-2 pl-1.5">
              <span className="font-mono text-[11px] font-semibold text-blue-500 dark:text-cyan-400 shrink-0 leading-5">
                {numMatch[1]}.
              </span>
              <div className="flex-1">{renderInlineStyles(numMatch[2])}</div>
            </div>
          );
        }

        // Standard paragraph
        return <p key={lineIdx}>{renderInlineStyles(line)}</p>;
      })}
    </div>
  );
}

function renderInlineStyles(text: string): React.ReactNode {
  // Split on bold, code, and links
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="px-1 py-0.5 rounded text-[11px] font-mono bg-blue-500/10 dark:bg-cyan-950/50 text-blue-700 dark:text-cyan-300 border border-blue-500/20"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={match.index} className="italic text-slate-700 dark:text-slate-300">
          {token.slice(1, -1)}
        </em>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

export function AIChatAssistant() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([INITIAL_WELCOME_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      // Focus input when opened
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [messages, isOpen, isTyping]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputValue).trim();
    if (!text || isTyping) return;

    const userMsg: Message = {
      id: 'usr_' + Date.now(),
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    if (!textToSend) setInputValue('');
    setIsTyping(true);

    try {
      // Connect to the BidRakshak AI Chat API backend
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages.map((m) => ({
            sender: m.sender,
            text: m.text,
          })),
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}`);
      }

      const data = await res.json();
      const aiReply = data.reply || 'I processed your request, but received an empty response. Please try again.';

      const aiMsg: Message = {
        id: 'ai_' + Date.now(),
        sender: 'ai',
        text: aiReply,
        timestamp: data.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (error) {
      console.error('[AIChatAssistant] Communication error:', error);
      const errorMsg: Message = {
        id: 'err_' + Date.now(),
        sender: 'ai',
        text: 'I encountered an issue connecting to the verification engine. You can retry your request below.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
        failedQuery: text,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleRetry = (failedQuery?: string) => {
    if (!failedQuery) return;
    // Remove the last error message and re-send
    setMessages((prev) => prev.filter((m) => !m.isError));
    handleSend(failedQuery);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleReset = () => {
    setMessages([INITIAL_WELCOME_MESSAGE]);
  };

  return (
    <>
      {/* Floating Launcher Button */}
      <div className="fixed bottom-6 right-6 z-50">
        {!isOpen && (
          <button
            onClick={() => setIsOpen(true)}
            className="group relative flex items-center gap-3 px-4 py-3 rounded-full bg-gradient-to-r from-blue-700 via-indigo-600 to-cyan-600 text-white shadow-[0_8px_25px_rgba(37,99,235,0.4)] hover:shadow-[0_12px_32px_rgba(6,182,212,0.5)] transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer border border-cyan-400/30"
            aria-label="Open BidRakshak AI Assistant"
          >
            {/* Custom Logo in Launcher */}
            <div className="relative w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center bg-black/40 border border-cyan-400/40 p-0.5 shadow-inner">
              <img
                src="/bidrakshak-chat-logo.png"
                alt="BidRakshak AI Logo"
                className="w-full h-full object-contain filter drop-shadow-[0_0_6px_rgba(6,182,212,0.8)]"
              />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full border-2 border-blue-900 animate-ping" />
            </div>

            <div className="flex flex-col items-start text-left">
              <span className="font-bold text-xs tracking-wide flex items-center gap-1.5 text-white">
                BidRakshak AI
                <Sparkles className="w-3 h-3 text-cyan-300 animate-pulse" />
              </span>
              <span className="text-[10px] text-cyan-200/90 font-medium">Copilot • SIH 2026</span>
            </div>

            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full font-mono font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Online
            </span>
          </button>
        )}
      </div>

      {/* Floating Chat Drawer Panel */}
      {isOpen && (
        <div
          className={`fixed bottom-5 right-3 sm:right-6 z-50 w-[calc(100vw-24px)] sm:w-[440px] h-[640px] max-h-[88vh] rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.4)] border flex flex-col overflow-hidden transition-all duration-300 animate-fade-up ${
            isDark
              ? 'bg-[#071326]/95 border-blue-500/30 backdrop-blur-2xl text-slate-100 shadow-[0_0_35px_rgba(6,182,212,0.15)]'
              : 'bg-white/95 border-slate-200/90 backdrop-blur-2xl text-slate-800 shadow-2xl'
          }`}
        >
          {/* Header with High-Definition Logo */}
          <div
            className={`px-4 py-3 border-b flex items-center justify-between shrink-0 ${
              isDark
                ? 'bg-[#050e1d] border-blue-500/20'
                : 'bg-gradient-to-r from-slate-50 to-blue-50/50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-3">
              {/* Preserved High-Resolution Attached Logo */}
              <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-gradient-to-br from-[#0c1c38] to-[#040c18] border border-cyan-500/40 p-1 flex items-center justify-center shadow-[0_0_12px_rgba(6,182,212,0.35)] shrink-0">
                <img
                  src="/bidrakshak-chat-logo.png"
                  alt="BidRakshak AI Chatbox Logo"
                  className="w-full h-full object-contain filter drop-shadow-[0_0_4px_rgba(6,182,212,0.9)]"
                />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-[#050e1d]" />
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                    BidRakshak AI
                  </h3>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold border border-cyan-500/25">
                    Copilot
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>SIH 2026 Procurement Intelligence</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={handleReset}
                title="Reset conversation"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                aria-label="Reset chat"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Close chat"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                aria-label="Close chat drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Suggested Question Chips Carousel */}
          <div
            className={`px-3 py-2 border-b overflow-x-auto scrollbar-none flex items-center gap-1.5 shrink-0 text-xs ${
              isDark ? 'bg-[#040b17] border-blue-500/15' : 'bg-slate-100/70 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider shrink-0 pl-1">
              <Sparkles className="w-3 h-3 text-cyan-500" />
              <span>Explore:</span>
            </div>
            {SUGGESTED_QUESTIONS.map((item, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(item.query)}
                disabled={isTyping}
                className={`whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
                  isDark
                    ? 'bg-blue-950/40 hover:bg-blue-900/60 border-blue-500/30 text-cyan-300 hover:text-white shadow-2xs'
                    : 'bg-white hover:bg-blue-50 border-slate-200 text-slate-700 hover:text-blue-700 shadow-2xs'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Chat Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs scrollbar-thin">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-2.5 ${m.sender === 'user' ? 'justify-end' : 'justify-start'} group`}
              >
                {m.sender === 'ai' && (
                  <div className="w-7 h-7 rounded-lg overflow-hidden bg-[#0c1c38] border border-cyan-500/30 p-0.5 flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                    <img
                      src="/bidrakshak-chat-logo.png"
                      alt="BidRakshak AI"
                      className="w-full h-full object-contain filter drop-shadow-[0_0_3px_rgba(6,182,212,0.9)]"
                    />
                  </div>
                )}

                <div className={`max-w-[85%] flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 shadow-xs transition-all ${
                      m.sender === 'user'
                        ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white rounded-br-xs'
                        : m.isError
                        ? 'bg-red-950/40 border border-red-500/40 text-red-200 rounded-bl-xs'
                        : isDark
                        ? 'bg-[#0e1b30] text-slate-200 border border-blue-500/25 rounded-bl-xs shadow-inner'
                        : 'bg-slate-100 text-slate-800 border border-slate-200/90 rounded-bl-xs shadow-2xs'
                    }`}
                  >
                    {m.isError ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-red-400 font-semibold text-xs">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>Verification Request Notice</span>
                        </div>
                        <p className="text-[12px]">{m.text}</p>
                        {m.failedQuery && (
                          <button
                            onClick={() => handleRetry(m.failedQuery)}
                            className="mt-1 flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-medium text-xs transition-colors cursor-pointer shadow-2xs"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Retry Query
                          </button>
                        )}
                      </div>
                    ) : (
                      <FormattedMessageText text={m.text} />
                    )}
                  </div>

                  {/* Message Footer (Timestamp & Copy Action) */}
                  <div className="flex items-center gap-2 mt-1 px-1">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500">
                      {m.timestamp}
                    </span>

                    {m.sender === 'ai' && !m.isError && (
                      <button
                        onClick={() => handleCopy(m.id, m.text)}
                        title="Copy response"
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-slate-600 dark:hover:text-cyan-300 p-0.5 rounded cursor-pointer"
                        aria-label="Copy message text"
                      >
                        {copiedId === m.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {m.sender === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-slate-600 to-slate-700 text-white flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}

            {/* Typing / Reasoning Indicator */}
            {isTyping && (
              <div className="flex items-start gap-2.5 text-slate-400 animate-fade-in">
                <div className="w-7 h-7 rounded-lg overflow-hidden bg-[#0c1c38] border border-cyan-500/40 p-0.5 flex items-center justify-center shrink-0 animate-pulse">
                  <img
                    src="/bidrakshak-chat-logo.png"
                    alt="BidRakshak AI"
                    className="w-full h-full object-contain filter drop-shadow-[0_0_3px_rgba(6,182,212,0.9)]"
                  />
                </div>
                <div
                  className={`px-3.5 py-2.5 rounded-2xl rounded-bl-xs flex items-center gap-2.5 ${
                    isDark ? 'bg-[#0e1b30] border border-blue-500/25' : 'bg-slate-100 border border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce" />
                    <div
                      className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce"
                      style={{ animationDelay: '150ms' }}
                    />
                    <div
                      className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce"
                      style={{ animationDelay: '300ms' }}
                    />
                  </div>
                  <span className="text-[11px] text-cyan-500/90 font-medium">
                    Analyzing verification logic...
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Footer */}
          <div
            className={`p-3 border-t flex flex-col gap-1.5 ${
              isDark ? 'bg-[#050e1d] border-blue-500/20' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isTyping}
                placeholder="Ask about 1 yr vs 2 yrs exp, mandatory rules, OCR, GST..."
                className={`flex-1 px-3.5 py-2.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500 transition-all ${
                  isDark
                    ? 'bg-[#040b17] border border-blue-500/30 text-white placeholder-slate-500'
                    : 'bg-white border border-slate-300 text-slate-900 placeholder-slate-400'
                }`}
              />
              <button
                onClick={() => handleSend()}
                disabled={!inputValue.trim() || isTyping}
                className="p-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white shadow-xs hover:opacity-95 disabled:opacity-40 transition-opacity cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 px-1">
              <span>Supports English, हिन्दी & Hinglish</span>
              <span className="flex items-center gap-1 font-mono">
                <Lock className="w-2.5 h-2.5 text-emerald-500" />
                SIH 2026 GovTech Shield
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
