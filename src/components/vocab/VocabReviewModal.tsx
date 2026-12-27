import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  HelpCircle,
  Layers,
  RotateCcw,
  Type,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { playWordAudio } from '../../lib/audioTts';
import type { VocabItem } from '../../storage/types';

export type VocabReviewMode = 'quiz' | 'flashcard' | 'typing';

export interface VocabReviewModalProps {
  open: boolean;
  reviewItems: VocabItem[];
  allItems: VocabItem[];
  initialMode?: VocabReviewMode;
  onClose: () => void;
}

function normalizeMeaning(meaning: string): string {
  return meaning.trim().toLowerCase();
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskTargetWord(sentence: string, word: string): string {
  const clean = word.trim();
  if (!clean) return sentence;
  const regex = new RegExp(`\\b${escapeRegExp(clean)}\\b`, 'gi');
  if (regex.test(sentence)) {
    return sentence.replace(regex, '____');
  }
  const fallback = new RegExp(escapeRegExp(clean), 'gi');
  return sentence.replace(fallback, '____');
}

function renderHighlightedSentence(sentence: string, word: string) {
  const clean = word.trim();
  if (!clean) return sentence;
  const regex = new RegExp(`(\\b${escapeRegExp(clean)}\\b)`, 'gi');
  const parts = sentence.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <strong
        key={idx}
        className="not-italic font-bold text-sky-400 underline underline-offset-2"
      >
        {part}
      </strong>
    ) : (
      part
    )
  );
}

function buildQuizOptions(item: VocabItem, allItems: VocabItem[]): string[] {
  const correctNorm = normalizeMeaning(item.meaningVi);
  const seen = new Set<string>([correctNorm]);
  const distractors: string[] = [];

  for (const candidate of shuffleArray(allItems)) {
    if (candidate.id === item.id) continue;
    const norm = normalizeMeaning(candidate.meaningVi);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    distractors.push(candidate.meaningVi.trim());
    if (distractors.length === 3) break;
  }

  return shuffleArray([item.meaningVi.trim(), ...distractors]);
}

export function VocabReviewModal({
  open,
  reviewItems,
  allItems,
  initialMode = 'quiz',
  onClose,
}: VocabReviewModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const typingInputRef = useRef<HTMLInputElement | null>(null);

  const uniqueMeaningsCount = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) {
      const norm = normalizeMeaning(item.meaningVi);
      if (norm) set.add(norm);
    }
    return set.size;
  }, [allItems]);

  const canUseQuiz = allItems.length >= 4 && uniqueMeaningsCount >= 4;

  const [mode, setMode] = useState<VocabReviewMode>(() =>
    initialMode === 'quiz' && !canUseQuiz ? 'flashcard' : initialMode
  );
  const [sessionItems, setSessionItems] = useState<VocabItem[]>(reviewItems);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [wrongIds, setWrongIds] = useState<Set<string>>(new Set());
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [isFinished, setIsFinished] = useState<boolean>(false);

  // Quiz state
  const [selectedOption, setSelectedOption] = useState<string | null>(null);

  // Flashcard state
  const [isFlipped, setIsFlipped] = useState<boolean>(false);

  // Typing state
  const [typedWord, setTypedWord] = useState<string>('');
  const [typingStatus, setTypingStatus] = useState<
    'idle' | 'correct' | 'wrong' | 'revealed'
  >('idle');

  // Sync <dialog> open/close
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const resetSession = (items: VocabItem[], nextMode: VocabReviewMode) => {
    setSessionItems(items);
    setMode(nextMode);
    setCurrentIndex(0);
    setWrongIds(new Set());
    setCorrectCount(0);
    setIsFinished(false);
    setSelectedOption(null);
    setIsFlipped(false);
    setTypedWord('');
    setTypingStatus('idle');
  };

  // Reset session when modal opens or reviewItems/allItems/initialMode change
  useEffect(() => {
    if (!open) return;
    const resolvedMode =
      initialMode === 'quiz' && !canUseQuiz ? 'flashcard' : initialMode;
    resetSession(reviewItems, resolvedMode);
  }, [open, reviewItems, allItems, initialMode, canUseQuiz]);

  // If mode is quiz while !canUseQuiz, auto-switch to flashcard
  useEffect(() => {
    if (mode === 'quiz' && !canUseQuiz) {
      setMode('flashcard');
    }
  }, [mode, canUseQuiz]);

  const currentItem = sessionItems[currentIndex] ?? null;

  const quizOptions = useMemo(() => {
    if (!currentItem || mode !== 'quiz' || !canUseQuiz) return [];
    return buildQuizOptions(currentItem, allItems);
  }, [currentItem, mode, canUseQuiz, allItems]);

  useEffect(() => {
    if (open && mode === 'typing' && !isFinished && typingStatus === 'idle') {
      const timer = window.setTimeout(() => {
        typingInputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [open, mode, currentIndex, isFinished, typingStatus]);

  const advanceNext = () => {
    if (currentIndex + 1 >= sessionItems.length) {
      setIsFinished(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setIsFlipped(false);
      setTypedWord('');
      setTypingStatus('idle');
    }
  };

  const handleModeChange = (nextMode: VocabReviewMode) => {
    if (nextMode === 'quiz' && !canUseQuiz) return;
    resetSession(sessionItems.length > 0 ? sessionItems : reviewItems, nextMode);
  };

  const handleSelectQuizOption = (option: string) => {
    if (!currentItem || selectedOption !== null) return;
    setSelectedOption(option);
    const isCorrect =
      normalizeMeaning(option) === normalizeMeaning(currentItem.meaningVi);
    if (isCorrect) {
      setCorrectCount((prev) => prev + 1);
    } else {
      setWrongIds((prev) => new Set(prev).add(currentItem.id));
    }
  };

  const handleFlashcardResult = (known: boolean) => {
    if (!currentItem) return;
    if (known) {
      setCorrectCount((prev) => prev + 1);
    } else {
      setWrongIds((prev) => new Set(prev).add(currentItem.id));
    }
    advanceNext();
  };

  const handleTypingSubmit = () => {
    if (!currentItem) return;
    if (typingStatus !== 'idle') {
      advanceNext();
      return;
    }

    const userClean = typedWord.trim().toLowerCase();
    const targetClean = currentItem.word.trim().toLowerCase();
    if (!userClean) return;

    if (userClean === targetClean) {
      setTypingStatus('correct');
      setCorrectCount((prev) => prev + 1);
    } else {
      setTypingStatus('wrong');
      setWrongIds((prev) => new Set(prev).add(currentItem.id));
    }
  };

  const handleTypingReveal = () => {
    if (!currentItem || typingStatus !== 'idle') return;
    setTypingStatus('revealed');
    setWrongIds((prev) => new Set(prev).add(currentItem.id));
  };

  const wrongItems = useMemo(
    () => sessionItems.filter((item) => wrongIds.has(item.id)),
    [sessionItems, wrongIds]
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="vocab-review-title"
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        if (open) onClose();
      }}
      className="rounded-2xl max-w-xl w-[calc(100vw-32px)] m-auto p-0 shadow-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
        <div>
          <h2 id="vocab-review-title" className="text-base font-bold">
            Ôn tập từ vựng
          </h2>
          {!isFinished && sessionItems.length > 0 && (
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Từ {currentIndex + 1} / {sessionItems.length}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng ôn tập"
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="px-5 pt-4 space-y-2">
        <div
          role="group"
          aria-label="Chế độ ôn tập"
          className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
        >
          <button
            type="button"
            disabled={!canUseQuiz}
            onClick={() => handleModeChange('quiz')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              mode === 'quiz'
                ? 'bg-sky-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Trắc nghiệm</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeChange('flashcard')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'flashcard'
                ? 'bg-sky-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Flashcard</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeChange('typing')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'typing'
                ? 'bg-sky-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Gõ từ</span>
          </button>
        </div>

        {!canUseQuiz && (
          <p className="text-xs text-amber-400 text-center">
            {allItems.length < 4
              ? 'Cần ít nhất 4 từ trong kho để ôn Trắc nghiệm'
              : `Cần ít nhất 4 nghĩa tiếng Việt khác nhau để tạo câu Trắc nghiệm (hiện có ${uniqueMeaningsCount}/${allItems.length} nghĩa phân biệt)`}
          </p>
        )}
      </div>

      {/* Body */}
      <div className="p-5">
        {sessionItems.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              Chưa có từ vựng nào để ôn tập.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-sm font-medium cursor-pointer"
            >
              Đóng
            </button>
          </div>
        ) : isFinished ? (
          /* Summary Screen */
          <div className="py-4 text-center space-y-5">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold">Hoàn thành phiên ôn tập!</h3>
              <p className="text-sm text-[var(--text-secondary)]">
                Bạn trả lời đúng{' '}
                <strong className="text-emerald-400">
                  {correctCount}/{sessionItems.length}
                </strong>{' '}
                từ
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {wrongItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => resetSession(wrongItems, mode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Ôn lại các từ sai ({wrongItems.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => resetSession(reviewItems, mode)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ôn lại tất cả</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-sm font-medium transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : currentItem && mode === 'quiz' ? (
          /* Quiz Mode */
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-5 text-center space-y-2">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span className="text-2xl font-bold text-sky-400">
                  {currentItem.word}
                </span>
                {currentItem.pos && (
                  <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                    {currentItem.pos}
                  </span>
                )}
              </div>

              {currentItem.ipa && (
                <p className="text-xs font-mono text-[var(--text-secondary)]">
                  {currentItem.ipa}
                </p>
              )}

              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void playWordAudio(currentItem.word, 'US')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>US</span>
                </button>
                <button
                  type="button"
                  onClick={() => void playWordAudio(currentItem.word, 'UK')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>UK</span>
                </button>
              </div>

              {currentItem.sourceSentence && (
                <div className="mt-3 text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/70 p-3 text-sm italic text-[var(--text-secondary)]">
                  <span className="not-italic text-xs font-semibold text-[var(--text-primary)] mr-1.5">
                    Ngữ cảnh:
                  </span>
                  “{renderHighlightedSentence(currentItem.sourceSentence, currentItem.word)}”
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {quizOptions.map((option, idx) => {
                const isSelected = selectedOption === option;
                const isCorrectOption =
                  normalizeMeaning(option) ===
                  normalizeMeaning(currentItem.meaningVi);
                const showResult = selectedOption !== null;

                let btnClass =
                  'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-primary)]';
                if (showResult) {
                  if (isCorrectOption) {
                    btnClass =
                      'bg-emerald-500/15 border-emerald-400 text-emerald-400';
                  } else if (isSelected) {
                    btnClass = 'bg-rose-500/15 border-rose-400 text-rose-400';
                  } else {
                    btnClass =
                      'bg-[var(--bg-elevated)]/60 border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-60';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={showResult}
                    onClick={() => handleSelectQuizOption(option)}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer disabled:cursor-default flex items-center justify-between gap-2 ${btnClass}`}
                  >
                    <span>{option}</span>
                    {showResult && isCorrectOption && (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    )}
                    {showResult && isSelected && !isCorrectOption && (
                      <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOption !== null && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={advanceNext}
                  className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold cursor-pointer"
                >
                  {currentIndex + 1 >= sessionItems.length
                    ? 'Xem kết quả'
                    : 'Câu tiếp theo'}
                </button>
              </div>
            )}
          </div>
        ) : currentItem && mode === 'flashcard' ? (
          /* Flashcard Mode */
          <div className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsFlipped((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsFlipped((prev) => !prev);
                }
              }}
              aria-label={isFlipped ? 'Lật lại mặt trước' : 'Lật xem nghĩa'}
              className="min-h-56 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-6 flex flex-col items-center justify-center text-center gap-3 cursor-pointer hover:border-sky-400/50 transition-colors"
            >
              {!isFlipped ? (
                <>
                  <div className="flex items-center gap-2 flex-wrap justify-center">
                    <span className="text-3xl font-bold text-sky-400">
                      {currentItem.word}
                    </span>
                    {currentItem.pos && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                        {currentItem.pos}
                      </span>
                    )}
                  </div>
                  {currentItem.ipa && (
                    <p className="text-sm font-mono text-[var(--text-secondary)]">
                      {currentItem.ipa}
                    </p>
                  )}
                  <div
                    className="flex items-center gap-2 mt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => void playWordAudio(currentItem.word, 'US')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>US</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void playWordAudio(currentItem.word, 'UK')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>UK</span>
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-2">
                    Nhấn vào thẻ để xem nghĩa
                  </p>
                </>
              ) : (
                <div className="space-y-2.5 max-w-md">
                  <p className="text-xl font-bold text-emerald-400">
                    {currentItem.meaningVi}
                  </p>
                  {currentItem.contextExplanation && (
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {currentItem.contextExplanation}
                    </p>
                  )}
                  {currentItem.sourceSentence && (
                    <p className="text-xs italic text-[var(--text-secondary)] pt-2 border-t border-[var(--border-subtle)]">
                      “{currentItem.sourceSentence}”
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleFlashcardResult(false)}
                className="py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-sm font-semibold transition-colors cursor-pointer"
              >
                Cần ôn lại
              </button>
              <button
                type="button"
                onClick={() => handleFlashcardResult(true)}
                className="py-2.5 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-sm font-semibold transition-colors cursor-pointer"
              >
                Đã thuộc
              </button>
            </div>
          </div>
        ) : currentItem ? (
          /* Typing Mode */
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-lg font-bold text-[var(--text-primary)]">
                    {currentItem.meaningVi}
                  </span>
                  {currentItem.pos && (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                      {currentItem.pos}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void playWordAudio(currentItem.word, 'US')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>US</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void playWordAudio(currentItem.word, 'UK')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>UK</span>
                  </button>
                </div>
              </div>

              {currentItem.sourceSentence && (
                <p className="text-sm text-[var(--text-secondary)] italic">
                  “{maskTargetWord(currentItem.sourceSentence, currentItem.word)}”
                </p>
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={typingInputRef}
                type="text"
                value={typedWord}
                disabled={typingStatus !== 'idle'}
                onChange={(e) => setTypedWord(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleTypingSubmit();
                  }
                }}
                placeholder="Gõ từ tiếng Anh tương ứng..."
                aria-label="Gõ từ tiếng Anh"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className={`w-full rounded-xl bg-[var(--bg-elevated)] border px-4 py-3 text-base font-mono focus:outline-none transition-colors ${
                  typingStatus === 'correct'
                    ? 'border-emerald-400 text-emerald-400'
                    : typingStatus === 'wrong' || typingStatus === 'revealed'
                      ? 'border-rose-400 text-rose-400'
                      : 'border-[var(--border-subtle)] focus:border-sky-400 text-[var(--text-primary)]'
                }`}
              />

              {typingStatus !== 'idle' && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-sm flex items-center justify-between ${
                    typingStatus === 'correct'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  <span>
                    {typingStatus === 'correct'
                      ? `Chính xác! (${currentItem.word})`
                      : `Đáp án đúng: ${currentItem.word}`}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={typingStatus !== 'idle'}
                onClick={handleTypingReveal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-subtle)] text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Hiện đáp án</span>
              </button>

              <button
                type="button"
                onClick={handleTypingSubmit}
                className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold cursor-pointer"
              >
                {typingStatus === 'idle'
                  ? 'Kiểm tra'
                  : currentIndex + 1 >= sessionItems.length
                    ? 'Xem kết quả'
                    : 'Tiếp theo'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
