import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Mic, MicOff } from 'lucide-react';
import {
  getWordCharMatches,
  matchHardModeDetailed,
  type WordToken,
} from '../../lib/matcher';

export interface HardInputProps {
  segmentId?: string;
  tokens: WordToken[];
  value: string;
  matchedIndices: Set<number>;
  revealedIndices: Set<number>;
  completed: boolean;
  onChange: (value: string) => void;
  onRevealWord: (tokenIndex: number) => void;
  onWordClick: (word: string, rect: DOMRect) => void;
  onCheck: () => void;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor():
  | (new () => SpeechRecognitionLike)
  | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function HardInput({
  segmentId,
  tokens,
  value,
  matchedIndices,
  revealedIndices,
  completed,
  onChange,
  onRevealWord,
  onWordClick,
  onCheck,
}: HardInputProps) {
  const [isListening, setIsListening] = useState(false);
  const [cursorPos, setCursorPos] = useState<number | undefined>(undefined);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    setCursorPos(undefined);
  }, [segmentId]);

  const hardMatch = useMemo(
    () => matchHardModeDetailed(tokens, value, cursorPos),
    [tokens, value, cursorPos]
  );

  useEffect(() => {
    if (completed) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [segmentId, tokens, completed]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  const toggleMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = true;

    const baseText = value.trim();

    recognition.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        parts.push(event.results[i][0].transcript);
      }
      const spoken = parts.join(' ').trim();
      onChange(baseText ? `${baseText} ${spoken}` : spoken);
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  return (
    <div className="space-y-4">
      {/* Multi-line Textarea + Mic Button */}
      <div className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 shadow-sm focus-within:border-[var(--accent-primary)] transition-colors">
        <textarea
          ref={textareaRef}
          rows={3}
          value={value}
          disabled={completed}
          onChange={(e) => {
            setCursorPos(e.target.selectionStart ?? undefined);
            onChange(e.target.value);
          }}
          onClick={(e) => {
            setCursorPos(e.currentTarget.selectionStart ?? undefined);
          }}
          onKeyUp={(e) => {
            setCursorPos(e.currentTarget.selectionStart ?? undefined);
          }}
          onSelect={(e) => {
            setCursorPos(e.currentTarget.selectionStart ?? undefined);
          }}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              onCheck();
            }
          }}
          placeholder="Nghe và gõ lại toàn bộ câu bạn nghe được..."
          aria-label="Nhập câu bạn nghe được"
          className="w-full resize-none bg-transparent pr-12 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none leading-relaxed"
        />

        <button
          type="button"
          disabled={!speechSupported || completed}
          onClick={toggleMic}
          title={
            !speechSupported
              ? 'Trình duyệt không hỗ trợ nhận diện giọng nói'
              : isListening
                ? 'Dừng thu âm'
                : 'Đọc bằng micro (Web Speech API)'
          }
          aria-label={isListening ? 'Dừng thu âm' : 'Đọc bằng micro'}
          className={`absolute right-3 bottom-3 p-2.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            isListening
              ? 'bg-[var(--accent-danger)] text-white border-[var(--accent-danger)] animate-pulse'
              : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] border-[var(--border-subtle)]'
          }`}
        >
          {isListening ? (
            <MicOff className="w-4 h-4" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Real-time Asterisk Word-Length Tiles */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/80 p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Gõ đúng chữ nào hiện chữ đó · Bấm Space để sang từ tiếp theo ({matchedIndices.size}/{tokens.length} từ khớp)
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {tokens.map((token) => {
            const isMatched = matchedIndices.has(token.index);
            const isRevealed = revealedIndices.has(token.index);
            const showWord = isMatched || isRevealed || completed;

            if (showWord) {
              const isHinted = isRevealed && !isMatched && !completed;
              return (
                <button
                  key={token.index}
                  type="button"
                  onClick={(e) =>
                    onWordClick(
                      token.core,
                      e.currentTarget.getBoundingClientRect()
                    )
                  }
                  title="Nhấn để tra từ & phát âm"
                  className={`px-2.5 py-1 rounded-lg text-sm font-medium border transition-colors cursor-pointer hover:underline ${
                    isHinted
                      ? 'bg-[var(--accent-warning)]/15 text-[var(--accent-warning)] border-[var(--accent-warning)]/40'
                      : 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)] border-[var(--accent-emerald)]/40'
                  }`}
                >
                  {token.raw}
                </button>
              );
            }

            const isActive =
              !completed && hardMatch.activeTokenIndex === token.index;
            const cells = getWordCharMatches(
              hardMatch.slotInputs[token.index] ?? '',
              token
            );

            return (
              <div
                key={token.index}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border text-sm font-mono transition-colors ${
                  isActive
                    ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/25'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <span>
                  {token.leadingPunct && (
                    <span className="text-[var(--text-secondary)]">
                      {token.leadingPunct}
                    </span>
                  )}
                  {cells.map((cell, idx) =>
                    cell.isPunctuation ? (
                      <span
                        key={idx}
                        className="text-[var(--text-secondary)]"
                      >
                        {cell.char}
                      </span>
                    ) : cell.matched ? (
                      <span
                        key={idx}
                        className="text-[var(--accent-emerald)] font-bold"
                      >
                        {cell.char}
                      </span>
                    ) : (
                      <span
                        key={idx}
                        className="text-[var(--text-muted)]"
                      >
                        *
                      </span>
                    )
                  )}
                  {token.trailingPunct && (
                    <span className="text-[var(--text-secondary)]">
                      {token.trailingPunct}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onRevealWord(token.index)}
                  aria-label={`Hiện từ thứ ${token.index + 1}`}
                  title="Hiện từ này (trừ điểm)"
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
