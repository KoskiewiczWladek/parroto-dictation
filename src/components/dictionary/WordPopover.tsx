import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Loader2,
  Settings,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { AiServiceError, lookupWordInContext } from '../../lib/aiService';
import { getWordPhonetic, playWordAudio } from '../../lib/audioTts';
import { storage } from '../../storage';
import type { WordLookupResult } from '../../storage/types';

export interface WordPopoverProps {
  word: string;
  sentence: string;
  lessonId?: string;
  lessonTitle?: string;
  anchorRect: DOMRect | null;
  onClose: () => void;
  onOpenSettings: () => void;
  onVocabChange?: () => void;
}

export function WordPopover({
  word,
  sentence,
  lessonId,
  lessonTitle,
  anchorRect,
  onClose,
  onOpenSettings,
  onVocabChange,
}: WordPopoverProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [ipa, setIpa] = useState<string>('');
  const [aiResult, setAiResult] = useState<WordLookupResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [missingKey, setMissingKey] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState<boolean>(() => storage.isWordSaved(word));
  const [playingAccent, setPlayingAccent] = useState<'US' | 'UK' | null>(null);

  // Sync saved status when word changes
  useEffect(() => {
    setSaved(storage.isWordSaved(word));
  }, [word]);

  // Fetch phonetic + AI contextual explanation
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMissingKey(false);
    setErrorMsg(null);
    setAiResult(null);
    setIpa('');

    void getWordPhonetic(word).then((phonetic) => {
      if (!cancelled && phonetic) {
        setIpa(phonetic);
      }
    });

    void lookupWordInContext(word, sentence)
      .then((res) => {
        if (cancelled) return;
        setAiResult(res);
        if (res.ipa) setIpa(res.ipa);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoading(false);
        if (err instanceof AiServiceError && err.code === 'MISSING_API_KEY') {
          setMissingKey(true);
        } else if (err instanceof Error) {
          setErrorMsg(err.message);
        } else {
          setErrorMsg('Không thể tra từ bằng AI lúc này.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [word, sentence]);

  // Close on Escape or outside click
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [onClose]);

  const handlePlayAudio = async (accent: 'US' | 'UK') => {
    setPlayingAccent(accent);
    try {
      await playWordAudio(word, accent);
    } finally {
      setTimeout(() => setPlayingAccent(null), 400);
    }
  };

  const hasMeaning = Boolean(
    !loading && !missingKey && !errorMsg && aiResult?.meaningVi?.trim()
  );

  const handleToggleSave = () => {
    if (saved) {
      storage.removeVocabItem(word);
      setSaved(false);
      onVocabChange?.();
    } else {
      if (!hasMeaning || !aiResult) return;
      storage.saveVocabItem({
        word,
        ipa: ipa || aiResult.ipa || '',
        pos: aiResult.pos || '',
        meaningVi: aiResult.meaningVi.trim(),
        otherMeanings: aiResult.otherMeanings ?? [],
        contextExplanation: aiResult.contextExplanation || '',
        examples: aiResult.examples || [],
        sourceLessonId: lessonId,
        sourceLessonTitle: lessonTitle,
        sourceSentence: sentence,
      });
      setSaved(true);
      onVocabChange?.();
    }
  };

  // Compute safe viewport position
  const panelWidth = 340;
  const padding = 12;
  let top = 120;
  let left = 24;

  if (typeof window !== 'undefined') {
    if (anchorRect) {
      const spaceBelow = window.innerHeight - anchorRect.bottom;
      top =
        spaceBelow >= 280
          ? anchorRect.bottom + 8
          : Math.max(padding, anchorRect.top - 290);
      left = Math.min(
        Math.max(padding, anchorRect.left),
        window.innerWidth - panelWidth - padding
      );
    } else {
      left = Math.max(padding, (window.innerWidth - panelWidth) / 2);
    }
  }

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={`Tra từ ${word}`}
      style={{ top: `${top}px`, left: `${left}px`, width: `${panelWidth}px` }}
      className="fixed z-50 max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-secondary)] p-4 shadow-2xl text-[var(--text-primary)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg font-bold text-[var(--accent-primary)]">
              {word}
            </h3>
            {aiResult?.pos && (
              <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                {aiResult.pos}
              </span>
            )}
          </div>
          {ipa && (
            <p className="text-xs font-mono text-[var(--text-secondary)] mt-0.5">
              {ipa}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ tra từ"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* US / UK Audio + Save */}
      <div className="flex items-center justify-between gap-2 mt-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handlePlayAudio('US')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              playingAccent === 'US'
                ? 'bg-[var(--accent-primary)] text-slate-950 border-[var(--accent-primary)]'
                : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border-[var(--border-subtle)]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>US</span>
          </button>

          <button
            type="button"
            onClick={() => void handlePlayAudio('UK')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              playingAccent === 'UK'
                ? 'bg-[var(--accent-primary)] text-slate-950 border-[var(--accent-primary)]'
                : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border-[var(--border-subtle)]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>UK</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!saved && !hasMeaning}
          onClick={handleToggleSave}
          title={
            saved
              ? 'Bỏ lưu từ này'
              : loading
                ? 'Đang tra nghĩa...'
                : !hasMeaning
                  ? 'Cần có nghĩa trước khi lưu'
                  : 'Lưu từ vào kho từ vựng'
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            saved
              ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)] border border-[var(--accent-emerald)]/40'
              : 'bg-[var(--accent-secondary)] hover:bg-[var(--accent-primary)] text-white disabled:hover:bg-[var(--accent-secondary)]'
          }`}
        >
          {saved ? (
            <>
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>Đã lưu</span>
            </>
          ) : (
            <>
              <Bookmark className="w-3.5 h-3.5" />
              <span>{loading ? 'Đang tra...' : '+ Lưu từ'}</span>
            </>
          )}
        </button>
      </div>

      {/* AI Contextual Meaning */}
      <div className="mt-3 text-xs space-y-2 max-h-60 overflow-y-auto pr-1">
        {loading && (
          <div className="flex items-center gap-2 py-3 text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
            <span>Đang phân tích nghĩa theo ngữ cảnh...</span>
          </div>
        )}

        {!loading && missingKey && (
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 font-medium text-[var(--accent-warning)]">
              <Sparkles className="w-4 h-4" />
              <span>Chưa cấu hình AI API Key</span>
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Thêm Gemini hoặc OpenAI API Key trong Cài đặt để xem giải thích
              nghĩa theo ngữ cảnh và ví dụ.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-secondary)] hover:bg-[var(--accent-primary)] text-white font-medium transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Mở Cài đặt</span>
            </button>
          </div>
        )}

        {!loading && errorMsg && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-red-400">
            {errorMsg}
          </div>
        )}

        {!loading && aiResult && (
          <div className="space-y-2.5">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {aiResult.meaningVi}
              </p>
              {aiResult.contextExplanation && (
                <p className="text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {aiResult.contextExplanation}
                </p>
              )}
              {aiResult.otherMeanings && aiResult.otherMeanings.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Nghĩa khác:
                  </span>
                  {aiResult.otherMeanings.map((m, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {aiResult.examples.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Ví dụ
                </p>
                <ul className="space-y-1 text-[var(--text-secondary)]">
                  {aiResult.examples.map((ex, i) => (
                    <li key={i} className="leading-snug">
                      • {ex}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
