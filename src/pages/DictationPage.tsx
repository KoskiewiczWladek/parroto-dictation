import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Gauge,
  Keyboard,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { EasyNormalInput } from '../components/dictation/EasyNormalInput';
import { HardInput } from '../components/dictation/HardInput';
import { TranscriptPanel } from '../components/dictation/TranscriptPanel';
import { LucianCelebrationBanner } from '../components/lucian/LucianCelebrationBanner';
import { LucianSegmentedTabs } from '../components/lucian/LucianSegmentedTabs';
import { LucianTooltip } from '../components/lucian/LucianTooltip';
import { WordPopover } from '../components/dictionary/WordPopover';
import { ResizableSplitPane } from '../components/layout/ResizableSplitPane';
import {
  MediaPlayer,
  type MediaPlayerHandle,
} from '../components/player/MediaPlayer';
import { AiServiceError, explainSentence } from '../lib/aiService';
import {
  calculateSentenceScore,
  getPrefilledIndices,
  isWordMatch,
  matchHardModeInput,
  tokenizeSentence,
} from '../lib/matcher';
import {
  playErrorTone,
  playSuccessChime,
  playWordMatchChime,
} from '../lib/soundEffects';
import { storage } from '../storage';
import type {
  AppSettings,
  DictationMode,
  Lesson,
  LessonProgress,
  SentenceExplanationResult,
} from '../storage/types';

export interface DictationPageProps {
  lesson: Lesson;
  onBack: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onProgressChange?: () => void;
  onVocabChange?: () => void;
  onUpdateLesson?: (lesson: Lesson) => void;
  settingsVersion?: number;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

const MODE_LABELS: Array<{ id: DictationMode; label: string }> = [
  { id: 'easy', label: 'Dễ' },
  { id: 'normal', label: 'Thường' },
  { id: 'hard', label: 'Khó' },
];

function matchesShortcut(e: KeyboardEvent, shortcut: string): boolean {
  if (!shortcut) return false;
  const parts = shortcut.split('+').map((p) => p.trim());
  const keyPart = parts[parts.length - 1];
  const needsCtrl = parts.includes('Ctrl') || parts.includes('Control');
  const needsAlt = parts.includes('Alt');
  const needsShift = parts.includes('Shift');
  const needsMeta = parts.includes('Meta') || parts.includes('Cmd');

  if (e.ctrlKey !== needsCtrl) return false;
  if (e.altKey !== needsAlt) return false;
  if (e.shiftKey !== needsShift) return false;
  if (e.metaKey !== needsMeta) return false;

  if (keyPart === 'Space') return e.code === 'Space' || e.key === ' ';
  if (keyPart === '`') return e.key === '`' || e.code === 'Backquote';
  return e.key.toLowerCase() === keyPart.toLowerCase();
}

export function DictationPage({
  lesson,
  onBack,
  onOpenSettings,
  onOpenShortcuts,
  onProgressChange,
  onVocabChange,
  onUpdateLesson,
  settingsVersion = 0,
}: DictationPageProps) {
  const playerRef = useRef<MediaPlayerHandle | null>(null);
  const revealDialogRef = useRef<HTMLDialogElement | null>(null);
  const autoNextTimerRef = useRef<number | null>(null);

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAutoNextTimer();
  }, [clearAutoNextTimer]);

  const [settings, setSettings] = useState<AppSettings>(() =>
    storage.getSettings()
  );
  const [progress, setProgress] = useState<LessonProgress | undefined>(() =>
    storage.getLessonProgress(lesson.id)
  );
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const prevCompletionRef = useRef<number>(
    storage.getLessonProgress(lesson.id)?.completionPercent ?? 0
  );

  // Trigger Lucian #093 celebration only when transitioning from <100% to 100%
  useEffect(() => {
    const currentPct = progress?.completionPercent ?? 0;
    if (
      lesson.segments.length > 0 &&
      prevCompletionRef.current < 100 &&
      currentPct >= 100
    ) {
      setCelebrationOpen(true);
    }
    prevCompletionRef.current = currentPct;
  }, [progress?.completionPercent, lesson.segments.length]);

  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    const saved = storage.getLessonProgress(lesson.id)?.lastSegmentIndex ?? 0;
    return Math.max(0, Math.min(saved, Math.max(0, lesson.segments.length - 1)));
  });

  const [mode, setMode] = useState<DictationMode>(() => settings.defaultMode);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hideMedia, setHideMedia] = useState<boolean>(false);
  const [hideTranscript, setHideTranscript] = useState<boolean>(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState<boolean>(false);
  const [autoPauseAtSegmentEnd, setAutoPauseAtSegmentEnd] = useState<boolean>(true);

  // Per-sentence input state
  const [blankValues, setBlankValues] = useState<Record<number, string>>({});
  const [wrongIndices, setWrongIndices] = useState<Set<number>>(new Set());
  const [hardInput, setHardInput] = useState<string>('');
  const [revealedIndices, setRevealedIndices] = useState<Set<number>>(
    new Set()
  );
  const [attempts, setAttempts] = useState<number>(0);

  // Word popover state
  const [popoverState, setPopoverState] = useState<{
    word: string;
    rect: DOMRect;
  } | null>(null);

  // AI Sentence explanation state
  const [aiExplainLoading, setAiExplainLoading] = useState<boolean>(false);
  const [aiExplainResult, setAiExplainResult] =
    useState<SentenceExplanationResult | null>(null);
  const [aiExplainError, setAiExplainError] = useState<string | null>(null);
  const [aiExplainMissingKey, setAiExplainMissingKey] =
    useState<boolean>(false);

  // Refresh settings when App updates them
  useEffect(() => {
    setSettings(storage.getSettings());
  }, [settingsVersion]);

  // Reset workspace when lesson changes
  useEffect(() => {
    const p = storage.getLessonProgress(lesson.id);
    setProgress(p);
    const idx = Math.max(
      0,
      Math.min(p?.lastSegmentIndex ?? 0, Math.max(0, lesson.segments.length - 1))
    );
    setCurrentIndex(idx);
    setHasStarted(false);
    setIsPlaying(false);
  }, [lesson.id, lesson.segments.length]);

  const currentSegment = lesson.segments[currentIndex] ?? null;
  const currentSentenceProgress = currentSegment
    ? progress?.sentences[currentSegment.id]
    : undefined;
  const isCompleted = Boolean(currentSentenceProgress?.completed);

  const tokens = useMemo(
    () => (currentSegment ? tokenizeSentence(currentSegment.text) : []),
    [currentSegment]
  );

  const prefilledIndices = useMemo(
    () =>
      currentSegment
        ? getPrefilledIndices(currentSegment.text, mode, currentSegment.id)
        : new Set<number>(),
    [currentSegment, mode]
  );

  const hardMatchedIndices = useMemo(
    () => matchHardModeInput(tokens, hardInput),
    [tokens, hardInput]
  );

  // Sync per-sentence state when switching sentences or modes
  useEffect(() => {
    if (!currentSegment) return;
    const sp = progress?.sentences[currentSegment.id];
    setBlankValues({});
    setWrongIndices(new Set());
    setHardInput(sp?.userInput ?? '');
    setRevealedIndices(new Set(sp?.revealedWordIndices ?? []));
    setAttempts(sp?.attempts ?? 0);
    setPopoverState(null);
    setAiExplainResult(null);
    setAiExplainError(null);
    setAiExplainMissingKey(false);
  }, [currentSegment?.id]);

  const playCurrentSegment = useCallback(() => {
    if (!currentSegment) return;
    clearAutoNextTimer();
    setHasStarted(true);
    playerRef.current?.playSegment(
      currentSegment.startTime,
      currentSegment.endTime
    );
  }, [currentSegment, clearAutoNextTimer]);

  const goToSegment = useCallback(
    (index: number, autoPlay = true) => {
      if (index < 0 || index >= lesson.segments.length) return;
      clearAutoNextTimer();
      setCurrentIndex(index);
      const updated = storage.setLastSegmentIndex(
        lesson.id,
        lesson.segments.length,
        index
      );
      setProgress(updated);

      if (autoPlay) {
        const seg = lesson.segments[index];
        if (seg) {
          setHasStarted(true);
          window.setTimeout(() => {
            playerRef.current?.playSegment(seg.startTime, seg.endTime);
          }, 40);
        }
      }
    },
    [lesson.id, lesson.segments, clearAutoNextTimer]
  );

  const handleRevealWord = (tokenIndex: number) => {
    if (!currentSegment || isCompleted) return;
    const nextRevealed = new Set(revealedIndices);
    nextRevealed.add(tokenIndex);
    setRevealedIndices(nextRevealed);

    const updated = storage.saveSentenceProgress(
      lesson.id,
      currentSegment.id,
      lesson.segments.length,
      {
        revealedWordIndices: Array.from(nextRevealed),
      }
    );
    setProgress(updated);
    onProgressChange?.();
  };

  const handleBlankChange = (tokenIndex: number, val: string) => {
    const token = tokens[tokenIndex];
    const prevVal = blankValues[tokenIndex] ?? '';
    if (
      token &&
      !isWordMatch(prevVal, token) &&
      isWordMatch(val, token)
    ) {
      playWordMatchChime(settings.soundEffects);
    }

    setBlankValues((prev) => ({ ...prev, [tokenIndex]: val }));
    if (wrongIndices.has(tokenIndex)) {
      const nextWrong = new Set(wrongIndices);
      nextWrong.delete(tokenIndex);
      setWrongIndices(nextWrong);
    }
  };

  const prevHardMatchCountRef = useRef(0);
  useEffect(() => {
    if (mode !== 'hard') return;
    if (hardMatchedIndices.size > prevHardMatchCountRef.current) {
      playWordMatchChime(settings.soundEffects);
    }
    prevHardMatchCountRef.current = hardMatchedIndices.size;
  }, [hardMatchedIndices.size, mode, settings.soundEffects]);

  const handleCheckSentence = useCallback(() => {
    if (!currentSegment || isCompleted) return;

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    if (mode === 'hard') {
      const allMatched = tokens.every(
        (t) => hardMatchedIndices.has(t.index) || revealedIndices.has(t.index)
      );

      if (allMatched) {
        const score = calculateSentenceScore(
          tokens.length,
          revealedIndices.size,
          nextAttempts
        );
        playSuccessChime(settings.soundEffects);
        const updated = storage.saveSentenceProgress(
          lesson.id,
          currentSegment.id,
          lesson.segments.length,
          {
            completed: true,
            score,
            userInput: hardInput,
            revealedWordIndices: Array.from(revealedIndices),
            attempts: nextAttempts,
          }
        );
        setProgress(updated);
        onProgressChange?.();

        if (
          settings.autoNext &&
          currentIndex < lesson.segments.length - 1
        ) {
          clearAutoNextTimer();
          autoNextTimerRef.current = window.setTimeout(() => {
            autoNextTimerRef.current = null;
            goToSegment(currentIndex + 1, true);
          }, 900);
        }
      } else {
        playErrorTone(settings.soundEffects);
        const updated = storage.saveSentenceProgress(
          lesson.id,
          currentSegment.id,
          lesson.segments.length,
          {
            userInput: hardInput,
            attempts: nextAttempts,
          }
        );
        setProgress(updated);
      }
      return;
    }

    // Easy / Normal validation
    const nextWrong = new Set<number>();
    let blankCount = 0;

    for (const token of tokens) {
      if (prefilledIndices.has(token.index) || revealedIndices.has(token.index)) {
        continue;
      }
      blankCount++;
      const val = blankValues[token.index] ?? '';
      if (!isWordMatch(val, token)) {
        nextWrong.add(token.index);
      }
    }

    setWrongIndices(nextWrong);

    if (nextWrong.size === 0) {
      const score = calculateSentenceScore(
        Math.max(1, blankCount + revealedIndices.size),
        revealedIndices.size,
        nextAttempts
      );
      playSuccessChime(settings.soundEffects);
      const updated = storage.saveSentenceProgress(
        lesson.id,
        currentSegment.id,
        lesson.segments.length,
        {
          completed: true,
          score,
          userInput: currentSegment.text,
          revealedWordIndices: Array.from(revealedIndices),
          attempts: nextAttempts,
        }
      );
      setProgress(updated);
      onProgressChange?.();

      if (settings.autoNext && currentIndex < lesson.segments.length - 1) {
        clearAutoNextTimer();
        autoNextTimerRef.current = window.setTimeout(() => {
          autoNextTimerRef.current = null;
          goToSegment(currentIndex + 1, true);
        }, 900);
      }
    } else {
      playErrorTone(settings.soundEffects);
      const updated = storage.saveSentenceProgress(
        lesson.id,
        currentSegment.id,
        lesson.segments.length,
        {
          attempts: nextAttempts,
        }
      );
      setProgress(updated);
    }
  }, [
    currentSegment,
    isCompleted,
    attempts,
    mode,
    tokens,
    hardMatchedIndices,
    revealedIndices,
    hardInput,
    prefilledIndices,
    blankValues,
    lesson.id,
    lesson.segments.length,
    settings.soundEffects,
    settings.autoNext,
    currentIndex,
    goToSegment,
    clearAutoNextTimer,
    onProgressChange,
  ]);

  const openRevealAllDialog = () => {
    const dialog = revealDialogRef.current;
    if (!dialog) return;
    dialog.returnValue = '';
    dialog.showModal();
  };

  const confirmRevealAll = () => {
    if (!currentSegment) return;
    const allIndices = tokens.map((t) => t.index);
    setRevealedIndices(new Set(allIndices));
    setWrongIndices(new Set());

    const updated = storage.saveSentenceProgress(
      lesson.id,
      currentSegment.id,
      lesson.segments.length,
      {
        completed: true,
        score: 0,
        userInput: currentSegment.text,
        revealedWordIndices: allIndices,
        attempts: attempts + 1,
      }
    );
    setProgress(updated);
    onProgressChange?.();
    revealDialogRef.current?.close('confirm');
  };

  const handleAdjustSegmentTiming = useCallback(
    (segmentId: string, deltaStart: number, deltaEnd: number) => {
      const targetSeg = lesson.segments.find((s) => s.id === segmentId);
      if (!targetSeg) return;

      const nextStart = Math.max(
        0,
        Number((targetSeg.startTime + deltaStart).toFixed(2))
      );
      const nextEnd = Math.max(
        nextStart + 0.5,
        Number((targetSeg.endTime + deltaEnd).toFixed(2))
      );

      const updated: Lesson = {
        ...lesson,
        segments: lesson.segments.map((s) =>
          s.id === segmentId
            ? { ...s, startTime: nextStart, endTime: nextEnd }
            : s
        ),
      };

      if (onUpdateLesson) {
        onUpdateLesson(updated);
      } else {
        storage.saveLesson(updated);
      }

      setHasStarted(true);
      playerRef.current?.playSegment(nextStart, nextEnd);
    },
    [lesson, onUpdateLesson]
  );

  const handleSaveNote = (segmentId: string, note: string) => {
    const updated = storage.saveSentenceNote(
      lesson.id,
      segmentId,
      lesson.segments.length,
      note
    );
    setProgress(updated);
    onProgressChange?.();
  };

  const handleAiExplainSentence = async () => {
    if (!currentSegment) return;
    setAiExplainLoading(true);
    setAiExplainError(null);
    setAiExplainMissingKey(false);

    try {
      const res = await explainSentence(currentSegment.text);
      setAiExplainResult(res);
    } catch (err: unknown) {
      if (err instanceof AiServiceError && err.code === 'MISSING_API_KEY') {
        setAiExplainMissingKey(true);
      } else if (err instanceof Error) {
        setAiExplainError(err.message);
      } else {
        setAiExplainError('Không thể giải thích câu lúc này.');
      }
    } finally {
      setAiExplainLoading(false);
    }
  };

  // Global keyboard shortcuts listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (document.querySelector('dialog[open]')) return;

      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName ?? '';
      const isTextControl = tagName === 'INPUT' || tagName === 'TEXTAREA';

      const shortcuts = settings.shortcuts;

      if (matchesShortcut(e, shortcuts.playPause)) {
        e.preventDefault();
        playerRef.current?.togglePlay();
        return;
      }

      if (matchesShortcut(e, shortcuts.replaySentence)) {
        e.preventDefault();
        playCurrentSegment();
        return;
      }

      if (matchesShortcut(e, shortcuts.prevSentence)) {
        e.preventDefault();
        goToSegment(currentIndex - 1, true);
        return;
      }

      if (matchesShortcut(e, shortcuts.nextSentence)) {
        e.preventDefault();
        goToSegment(currentIndex + 1, true);
        return;
      }

      if (isCompleted && e.key === 'Enter') {
        if (tagName === 'BUTTON' || tagName === 'A') return;
        if (currentIndex < lesson.segments.length - 1) {
          e.preventDefault();
          goToSegment(currentIndex + 1, true);
        }
        return;
      }

      if (matchesShortcut(e, shortcuts.checkSentence)) {
        if (isTextControl || tagName === 'BUTTON' || tagName === 'A') return;
        e.preventDefault();
        handleCheckSentence();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    settings.shortcuts,
    playCurrentSegment,
    goToSegment,
    currentIndex,
    lesson.segments.length,
    isCompleted,
    handleCheckSentence,
  ]);

  const leftPane = (
    <MediaPlayer
      ref={playerRef}
      lesson={lesson}
      currentSegment={currentSegment}
      nextSegmentStartTime={lesson.segments[currentIndex + 1]?.startTime ?? null}
      playbackRate={playbackRate}
      hasStarted={hasStarted}
      autoPauseAtSegmentEnd={autoPauseAtSegmentEnd}
      onStart={playCurrentSegment}
      onReplay={playCurrentSegment}
      onPlayStateChange={setIsPlaying}
      onToggleAutoPause={setAutoPauseAtSegmentEnd}
      onAdjustSegmentTiming={handleAdjustSegmentTiming}
    />
  );

  const centerPane = (
    <div className="flex flex-col h-full bg-[var(--bg-primary)] p-4 sm:p-6 gap-5">
      {/* Mode Selector + Sentence Counter + Reveal All */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LucianSegmentedTabs
          ariaLabel="Chế độ luyện tập"
          value={mode}
          onChange={setMode}
          size="sm"
          options={MODE_LABELS}
        />

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-secondary)] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)]">
            Câu{' '}
            <strong className="text-[var(--text-primary)]">
              {currentIndex + 1}
            </strong>{' '}
            / {lesson.segments.length}
          </span>

          {!isCompleted && (
            <button
              type="button"
              onClick={openRevealAllDialog}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--accent-warning)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Hiện tất cả từ</span>
            </button>
          )}
        </div>
      </div>

      {/* Dictation Input Area */}
      {currentSegment ? (
        mode === 'hard' ? (
          <HardInput
            segmentId={currentSegment.id}
            tokens={tokens}
            value={hardInput}
            matchedIndices={hardMatchedIndices}
            revealedIndices={revealedIndices}
            completed={isCompleted}
            onChange={setHardInput}
            onRevealWord={handleRevealWord}
            onWordClick={(word, rect) => setPopoverState({ word, rect })}
            onCheck={handleCheckSentence}
          />
        ) : (
          <EasyNormalInput
            segmentId={currentSegment.id}
            tokens={tokens}
            prefilledIndices={prefilledIndices}
            revealedIndices={revealedIndices}
            blankValues={blankValues}
            wrongIndices={wrongIndices}
            completed={isCompleted}
            onBlankChange={handleBlankChange}
            onRevealWord={handleRevealWord}
            onWordClick={(word, rect) => setPopoverState({ word, rect })}
            onCheck={handleCheckSentence}
          />
        )
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-8 text-center text-sm text-[var(--text-secondary)]">
          Bài học này chưa có câu phụ đề nào.
        </div>
      )}

      {/* Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-3">
        <div className="flex items-center gap-1.5">
          <LucianTooltip label="Câu trước" shortcut={settings.shortcuts.prevSentence}>
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => goToSegment(currentIndex - 1, true)}
              aria-label="Câu trước"
              className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </LucianTooltip>

          <LucianTooltip label="Phát lại câu" shortcut={settings.shortcuts.replaySentence}>
            <button
              type="button"
              onClick={playCurrentSegment}
              aria-label="Phát lại câu"
              className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </LucianTooltip>

          <LucianTooltip label={isPlaying ? 'Tạm dừng' : 'Phát'} shortcut={settings.shortcuts.playPause}>
            <button
              type="button"
              onClick={() => playerRef.current?.togglePlay()}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
              className="p-2.5 rounded-xl bg-[var(--accent-secondary)] hover:bg-[var(--accent-primary)] text-white transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </button>
          </LucianTooltip>

          <LucianTooltip label="Câu tiếp theo" shortcut={settings.shortcuts.nextSentence}>
            <button
              type="button"
              disabled={currentIndex >= lesson.segments.length - 1}
              onClick={() => goToSegment(currentIndex + 1, true)}
              aria-label="Câu tiếp theo"
              className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </LucianTooltip>

          {/* Speed Menu */}
          <div className="relative ml-1">
            <button
              type="button"
              onClick={() => setSpeedMenuOpen((prev) => !prev)}
              aria-expanded={speedMenuOpen}
              aria-label="Tốc độ phát"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-mono font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)] cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{playbackRate}x</span>
            </button>

            {speedMenuOpen && (
              <div className="absolute left-0 bottom-full mb-2 z-30 w-24 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-secondary)] p-1 shadow-xl">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      setPlaybackRate(rate);
                      playerRef.current?.setPlaybackRate(rate);
                      setSpeedMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                      playbackRate === rate
                        ? 'bg-[var(--accent-primary)] text-slate-950 font-bold'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isCompleted || !currentSegment}
          onClick={handleCheckSentence}
          className="px-5 py-2 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-sm transition-opacity cursor-pointer"
        >
          Kiểm tra
        </button>
      </div>

      {/* Completion Feedback + AI Sentence Explanation */}
      {isCompleted && currentSegment && (
        <div className="rounded-2xl border border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald)]/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[var(--accent-emerald)]" />
              <span className="text-base font-bold text-[var(--accent-emerald)]">
                Chính xác!
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-subtle)]">
                Điểm: {currentSentenceProgress?.score ?? 100}/100
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleAiExplainSentence()}
                disabled={aiExplainLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--accent-primary)] border border-[var(--border-strong)] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {aiExplainLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>AI Giải thích câu</span>
              </button>

              {currentIndex < lesson.segments.length - 1 && (
                <button
                  type="button"
                  onClick={() => goToSegment(currentIndex + 1, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent-secondary)] hover:bg-[var(--accent-primary)] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Câu tiếp theo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {(currentSegment.translationVi || aiExplainResult?.translationVi) && (
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              <span className="font-semibold text-[var(--text-secondary)]">
                Nghĩa tiếng Việt:{' '}
              </span>
              {aiExplainResult?.translationVi || currentSegment.translationVi}
            </p>
          )}

          {aiExplainMissingKey && (
            <div className="rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">
                Cần cấu hình Claude, Gemini hoặc OpenAI API Key để dùng AI Giải thích câu.
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-secondary)] text-white font-medium cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Mở Cài đặt</span>
              </button>
            </div>
          )}

          {aiExplainError && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-400">
              {aiExplainError}
            </div>
          )}

          {aiExplainResult && (
            <div className="rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-4 space-y-3 text-xs">
              {aiExplainResult.grammarNotes.length > 0 && (
                <div>
                  <p className="font-semibold text-[var(--accent-primary)] mb-1">
                    Ngữ pháp đáng chú ý
                  </p>
                  <ul className="space-y-1 text-[var(--text-secondary)] list-disc list-inside">
                    {aiExplainResult.grammarNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiExplainResult.keyVocabulary.length > 0 && (
                <div>
                  <p className="font-semibold text-[var(--accent-primary)] mb-1">
                    Từ vựng trọng tâm
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {aiExplainResult.keyVocabulary.map((kv, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                      >
                        <strong>{kv.word}</strong>: {kv.meaningVi}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const rightPane = (
    <TranscriptPanel
      segments={lesson.segments}
      currentIndex={currentIndex}
      progress={progress}
      onSelectSegment={(idx) => goToSegment(idx, true)}
      onSaveNote={handleSaveNote}
    />
  );

  return (
    <div className="flex flex-col h-full min-h-0 bg-[var(--bg-primary)]">
      {/* Workspace Header / Breadcrumb */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Trang chủ</span>
          </button>
          <span className="text-[var(--text-muted)]">/</span>
          <h1 className="text-sm font-semibold text-[var(--text-primary)] truncate max-w-[240px] sm:max-w-md">
            {lesson.title}
          </h1>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
            {lesson.cefrLevel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHideMedia((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
          >
            {hideMedia ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
            <span>{hideMedia ? 'Hiện Media' : 'Ẩn Media'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHideTranscript((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
          >
            {hideTranscript ? (
              <PanelRightOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelRightClose className="w-3.5 h-3.5" />
            )}
            <span>{hideTranscript ? 'Hiện Transcript' : 'Ẩn Transcript'}</span>
          </button>

          <LucianTooltip label="Phím tắt">
            <button
              type="button"
              onClick={onOpenShortcuts}
              aria-label="Phím tắt"
              className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            >
              <Keyboard className="w-4 h-4" />
            </button>
          </LucianTooltip>

          <LucianTooltip label="Cài đặt">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Cài đặt"
              className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </LucianTooltip>
        </div>
      </header>

      {/* 3-Column Resizable Split Pane */}
      <div className="flex-1 min-h-0">
        <ResizableSplitPane
          left={leftPane}
          center={centerPane}
          right={rightPane}
          hideLeft={hideMedia}
          hideRight={hideTranscript}
        />
      </div>

      {/* Word Lookup Popover */}
      {popoverState && currentSegment && (
        <WordPopover
          word={popoverState.word}
          sentence={currentSegment.text}
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          anchorRect={popoverState.rect}
          onClose={() => setPopoverState(null)}
          onOpenSettings={onOpenSettings}
          onVocabChange={onVocabChange}
        />
      )}

      {/* Native <dialog> confirmation for "Hiện tất cả từ" */}
      <dialog
        ref={revealDialogRef}
        aria-labelledby="reveal-all-dialog-title"
        onClose={() => {
          if (revealDialogRef.current) {
            revealDialogRef.current.returnValue = '';
          }
        }}
        className="rounded-2xl p-6 max-w-md w-[calc(100vw-32px)] m-auto shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-[var(--accent-warning)]/15 text-[var(--accent-warning)] shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h2
              id="reveal-all-dialog-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Hiện tất cả từ trong câu này?
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Nếu hiện tất cả đáp án, điểm của câu này sẽ bị trừ về{' '}
              <strong className="text-[var(--accent-warning)]">0/100</strong> và
              câu sẽ được đánh dấu hoàn thành trong bản chép.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 mt-6">
          <button
            type="button"
            autoFocus
            onClick={() => revealDialogRef.current?.close('cancel')}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={confirmRevealAll}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--accent-warning)] hover:opacity-90 text-slate-950 cursor-pointer"
          >
            Xác nhận hiện tất cả
          </button>
        </div>
      </dialog>
      {/* Lucian #093 Lesson Completion Celebration */}
      <LucianCelebrationBanner
        open={celebrationOpen}
        lessonTitle={lesson.title}
        totalSegments={lesson.segments.length}
        onDismiss={() => setCelebrationOpen(false)}
        onBackHome={() => {
          setCelebrationOpen(false);
          onBack();
        }}
      />
    </div>
  );
}
