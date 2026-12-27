import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileAudio,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { transcribeYouTubeWithGemini } from '../../lib/aiService';
import {
  extractYouTubeId,
  formatTime,
  parseSubtitles,
} from '../../lib/subtitleParser';
import { storage } from '../../storage';
import type { CefrLevel, Lesson, MediaSourceType } from '../../storage/types';

interface ImportLessonModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (lesson: Lesson) => void;
}

const CEFR_OPTIONS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function ImportLessonModal({
  open,
  onClose,
  onCreated,
}: ImportLessonModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [sourceMode, setSourceMode] = useState<'youtube' | 'local'>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [localMediaUrl, setLocalMediaUrl] = useState('');
  const [localMediaType, setLocalMediaType] = useState<'local-audio' | 'local-video'>('local-audio');
  const [localFileName, setLocalFileName] = useState('');
  const [localDuration, setLocalDuration] = useState(0);

  const [subtitleText, setSubtitleText] = useState('');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('Custom');
  const [cefrLevel, setCefrLevel] = useState<CefrLevel>('B1');
  const [error, setError] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [aiStatus, setAiStatus] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
      if (dialog.open) dialog.close();
    }
    onClose();
  };

  const youtubeId = useMemo(
    () => (sourceMode === 'youtube' ? extractYouTubeId(youtubeUrl) : null),
    [sourceMode, youtubeUrl]
  );

  const parsedSegments = useMemo(
    () => parseSubtitles(subtitleText),
    [subtitleText]
  );

  const handleLocalMediaFile = (file: File | undefined) => {
    if (!file) return;
    if (localMediaUrl) {
      URL.revokeObjectURL(localMediaUrl);
    }
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    setLocalMediaUrl(url);
    setLocalMediaType(isVideo ? 'local-video' : 'local-audio');
    setLocalFileName(file.name);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    // Probe media duration asynchronously
    const el = document.createElement(isVideo ? 'video' : 'audio');
    el.preload = 'metadata';
    el.src = url;
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setLocalDuration(Math.round(el.duration));
      }
    };
  };

  const handleSubtitleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setSubtitleText(text);
    if (!title.trim() && sourceMode === 'youtube') {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleAutoTranscribe = async () => {
    if (!youtubeId) {
      setError('Vui lòng nhập đường dẫn YouTube hợp lệ trước khi lấy phụ đề tự động.');
      return;
    }
    setError('');
    setAiStatus('');
    setIsTranscribing(true);
    try {
      const result = await transcribeYouTubeWithGemini(youtubeId);
      setSubtitleText(JSON.stringify(result.segments, null, 2));
      if (!title.trim()) {
        setTitle(result.title);
      }
      setCefrLevel(result.cefrLevel);
      setAiStatus(
        `Đã tự động tạo ${result.segments.length} câu phụ đề + bản dịch tiếng Việt bằng Gemini!`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể lấy phụ đề tự động từ Gemini.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (sourceMode === 'youtube' && !youtubeId) {
      setError('Vui lòng nhập đường dẫn YouTube hoặc Video ID hợp lệ.');
      return;
    }
    if (sourceMode === 'local' && !localMediaUrl) {
      setError('Vui lòng chọn file Audio hoặc Video từ máy tính.');
      return;
    }
    if (parsedSegments.length === 0) {
      setError('Không thể phân tích phụ đề. Hỗ trợ định dạng .srt, .vtt hoặc JSON.');
      return;
    }
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài học.');
      return;
    }

    const lastEnd = parsedSegments[parsedSegments.length - 1]?.endTime ?? 60;
    const durationSeconds = Math.max(
      localDuration,
      Math.ceil(lastEnd)
    );

    const sourceType: MediaSourceType =
      sourceMode === 'youtube' ? 'youtube' : localMediaType;

    const lesson: Lesson = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      topic: topic.trim() || 'Custom',
      cefrLevel,
      sourceType,
      youtubeId: sourceMode === 'youtube' ? (youtubeId ?? undefined) : undefined,
      mediaUrl: sourceMode === 'local' ? localMediaUrl : undefined,
      durationSeconds,
      segments: parsedSegments,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };

    storage.saveLesson(lesson);
    onCreated(lesson);
    handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="import-lesson-title"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      className="m-auto w-full max-w-2xl rounded-2xl p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <h2
          id="import-lesson-title"
          className="text-lg font-bold text-[var(--text-primary)]"
        >
          Thêm bài học mới
        </h2>
        <button
          type="button"
          autoFocus
          onClick={handleClose}
          aria-label="Đóng hộp thoại"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="max-h-[80vh] space-y-5 overflow-y-auto p-6">
        {/* Source Type Switch */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-elevated)] p-1">
          <button
            type="button"
            onClick={() => setSourceMode('youtube')}
            className={[
              'flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition',
              sourceMode === 'youtube'
                ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            <Video className="h-4 w-4 text-rose-400" aria-hidden="true" />
            <span>YouTube URL</span>
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('local')}
            className={[
              'flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition',
              sourceMode === 'local'
                ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            <FileAudio className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span>File Audio / Video</span>
          </button>
        </div>

        {/* Media Source Input */}
        {sourceMode === 'youtube' ? (
          <div className="space-y-1.5">
            <label
              htmlFor="import-youtube-url"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Đường dẫn YouTube hoặc Video ID
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="import-youtube-url"
                type="text"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... hoặc youtu.be/..."
                className="h-10 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAutoTranscribe}
                disabled={!youtubeId || isTranscribing}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-3.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Đang lấy...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Tự lấy phụ đề (Gemini)</span>
                  </>
                )}
              </button>
            </div>
            {aiStatus && (
              <p className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {aiStatus}
              </p>
            )}
            {isTranscribing && (
              <p className="text-xs text-[var(--text-muted)]">
                Gemini đang xem &amp; nghe video để tạo phụ đề kèm bản dịch (thường mất ~10–30 giây)...
              </p>
            )}
            {youtubeUrl.trim() && (
              <p className="text-xs">
                {youtubeId ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Đã nhận diện Video ID: <code>{youtubeId}</code>
                  </span>
                ) : (
                  <span className="text-rose-400">
                    Chưa nhận diện được Video ID hợp lệ.
                  </span>
                )}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <label
              htmlFor="import-local-media"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Chọn file Audio hoặc Video (.mp3, .wav, .mp4, .webm...)
            </label>
            <label
              htmlFor="import-local-media"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 px-4 py-4 text-sm text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
            >
              <Upload className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{localFileName || 'Nhấn để chọn file từ máy tính'}</span>
              <input
                id="import-local-media"
                type="file"
                accept="audio/*,video/*"
                onChange={(e) => handleLocalMediaFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>
        )}

        {/* Metadata */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="import-lesson-name"
              className="mb-1 block text-sm font-medium text-[var(--text-primary)]"
            >
              Tiêu đề bài học
            </label>
            <input
              id="import-lesson-name"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: TED Talk - The power of habit"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="import-lesson-cefr"
              className="mb-1 block text-sm font-medium text-[var(--text-primary)]"
            >
              Trình độ CEFR
            </label>
            <select
              id="import-lesson-cefr"
              value={cefrLevel}
              onChange={(e) => setCefrLevel(e.target.value as CefrLevel)}
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {CEFR_OPTIONS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="import-lesson-topic"
            className="mb-1 block text-sm font-medium text-[var(--text-primary)]"
          >
            Chủ đề
          </label>
          <input
            id="import-lesson-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Daily Life, Business, Movies, Tech..."
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {/* Subtitles Upload / Paste */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="import-subtitles-text"
              className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]"
            >
              <FileText className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Phụ đề (.srt, .vtt, hoặc JSON)</span>
            </label>
            <label className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-sky-400 hover:border-sky-500/50">
              <span>Tải file phụ đề</span>
              <input
                type="file"
                accept=".srt,.vtt,.json,.txt"
                onChange={(e) => void handleSubtitleFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            id="import-subtitles-text"
            rows={5}
            value={subtitleText}
            onChange={(e) => setSubtitleText(e.target.value)}
            placeholder={`1\n00:00:01,000 --> 00:00:04,500\nHello everyone, welcome back to our channel.`}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          {/* Live Preview */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/70 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Xem trước phân tích phụ đề
              </span>
              <span
                className={
                  parsedSegments.length > 0
                    ? 'font-semibold text-emerald-400'
                    : 'text-[var(--text-muted)]'
                }
              >
                {parsedSegments.length} câu được nhận diện
              </span>
            </div>

            {parsedSegments.length > 0 && (
              <ul className="mt-2 space-y-1.5 text-xs">
                {parsedSegments.slice(0, 3).map((seg) => (
                  <li
                    key={seg.id}
                    className="flex items-start gap-2 rounded-lg bg-[var(--bg-elevated)]/70 px-2.5 py-1.5"
                  >
                    <span className="shrink-0 font-mono text-[11px] text-sky-400">
                      {formatTime(seg.startTime)} → {formatTime(seg.endTime)}
                    </span>
                    <span className="line-clamp-1 text-[var(--text-primary)]">
                      {seg.text}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-400">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:brightness-110"
          >
            Tạo bài học & Bắt đầu
          </button>
        </div>
      </form>
    </dialog>
  );
}
