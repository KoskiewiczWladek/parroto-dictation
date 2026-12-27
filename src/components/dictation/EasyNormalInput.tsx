import { useEffect, useRef } from 'react';
import { Eye } from 'lucide-react';
import {
  getWordCharMatches,
  isWordMatch,
  type WordToken,
} from '../../lib/matcher';

export interface EasyNormalInputProps {
  segmentId?: string;
  tokens: WordToken[];
  prefilledIndices: Set<number>;
  revealedIndices: Set<number>;
  blankValues: Record<number, string>;
  wrongIndices: Set<number>;
  completed: boolean;
  onBlankChange: (tokenIndex: number, value: string) => void;
  onRevealWord: (tokenIndex: number) => void;
  onWordClick: (word: string, rect: DOMRect) => void;
  onCheck: () => void;
}

export function EasyNormalInput({
  segmentId,
  tokens,
  prefilledIndices,
  revealedIndices,
  blankValues,
  wrongIndices,
  completed,
  onBlankChange,
  onRevealWord,
  onWordClick,
  onCheck,
}: EasyNormalInputProps) {
  const inputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const blankIndices = tokens
    .filter(
      (t) =>
        !prefilledIndices.has(t.index) &&
        !revealedIndices.has(t.index) &&
        !completed
    )
    .map((t) => t.index);

  useEffect(() => {
    if (completed || blankIndices.length === 0) return;
    const firstIdx = blankIndices[0];
    const timer = window.setTimeout(() => {
      inputRefs.current[firstIdx]?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [segmentId, tokens, completed]);

  const focusAdjacentBlank = (currentIndex: number, direction: -1 | 1) => {
    const pos = blankIndices.indexOf(currentIndex);
    if (pos === -1) return;
    const nextIdx = blankIndices[pos + direction];
    if (nextIdx !== undefined) {
      inputRefs.current[nextIdx]?.focus();
      return;
    }

    if (direction === 1) {
      const firstUnmatched = blankIndices.find((idx) => {
        if (idx === currentIndex) return false;
        const tok = tokens[idx];
        return tok ? !isWordMatch(blankValues[idx] ?? '', tok) : false;
      });
      if (firstUnmatched !== undefined) {
        inputRefs.current[firstUnmatched]?.focus();
      }
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3.5 leading-loose text-lg">
        {tokens.map((token) => {
          const isPrefilled = prefilledIndices.has(token.index);
          const isRevealed = revealedIndices.has(token.index);
          const val = blankValues[token.index] ?? '';
          const isMatched = isWordMatch(val, token);
          const isWrong = wrongIndices.has(token.index);

          if (isPrefilled || isRevealed || completed) {
            const isHinted = isRevealed && !isPrefilled && !isMatched;
            return (
              <span
                key={token.index}
                className="inline-flex items-baseline"
              >
                {token.leadingPunct && (
                  <span className="text-[var(--text-secondary)]">
                    {token.leadingPunct}
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) =>
                    onWordClick(
                      token.core,
                      e.currentTarget.getBoundingClientRect()
                    )
                  }
                  title="Nhấn để tra từ & phát âm"
                  className={`px-1.5 py-0.5 rounded-md font-medium transition-colors cursor-pointer hover:underline ${
                    isHinted
                      ? 'text-[var(--accent-warning)] bg-[var(--accent-warning)]/10 hover:bg-[var(--accent-warning)]/20'
                      : 'text-[var(--accent-emerald)] bg-[var(--accent-emerald)]/10 hover:bg-[var(--accent-emerald)]/20'
                  }`}
                >
                  {token.core}
                </button>
                {token.trailingPunct && (
                  <span className="text-[var(--text-secondary)]">
                    {token.trailingPunct}
                  </span>
                )}
              </span>
            );
          }

          const widthCh = Math.max(3, token.core.length + 1.5);
          const cells = getWordCharMatches(val, token);

          return (
            <span
              key={token.index}
              className="inline-flex items-center gap-0.5"
            >
              {token.leadingPunct && (
                <span className="text-[var(--text-secondary)]">
                  {token.leadingPunct}
                </span>
              )}
              <span className="inline-flex flex-col items-center rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-1.5 py-0.5 focus-within:border-[var(--accent-primary)]">
                <span className="inline-flex items-center">
                  <input
                    ref={(el) => {
                      inputRefs.current[token.index] = el;
                    }}
                    type="text"
                    value={val}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-label={`Từ thứ ${token.index + 1}`}
                    style={{ width: `${widthCh}ch` }}
                    onChange={(e) => {
                      const nextVal = e.target.value.replace(/\s+/g, '');
                      onBlankChange(token.index, nextVal);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === ' ') {
                        e.preventDefault();
                        focusAdjacentBlank(token.index, 1);
                      } else if (e.key === 'Backspace' && val === '') {
                        e.preventDefault();
                        focusAdjacentBlank(token.index, -1);
                      } else if (
                        e.key === 'Enter' &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        onCheck();
                      }
                    }}
                    className={`bg-transparent text-center font-mono text-base focus:outline-none border-b-2 transition-colors ${
                      isWrong
                        ? 'border-[var(--accent-danger)] text-[var(--accent-danger)]'
                        : isMatched
                          ? 'border-[var(--accent-emerald)] text-[var(--accent-emerald)]'
                          : 'border-transparent text-[var(--text-primary)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => onRevealWord(token.index)}
                    aria-label={`Hiện từ thứ ${token.index + 1}`}
                    title="Hiện từ này (trừ điểm)"
                    className="ml-0.5 p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </span>
                <span
                  aria-hidden="true"
                  className="text-xs font-mono tracking-wider leading-none pb-0.5 select-none"
                >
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
                </span>
              </span>
              {token.trailingPunct && (
                <span className="text-[var(--text-secondary)]">
                  {token.trailingPunct}
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
