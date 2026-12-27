import { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import { playWordAudio } from '../lib/audioTts';
import type { VocabItem } from '../storage/types';

interface VocabularyPageProps {
  items: VocabItem[];
  onRemoveWord: (idOrWord: string) => void;
  onOpenLesson?: (lessonId: string) => void;
  onGoHome: () => void;
}

export function VocabularyPage({
  items,
  onRemoveWord,
  onOpenLesson,
  onGoHome,
}: VocabularyPageProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.word.toLowerCase().includes(q) ||
        item.meaningVi.toLowerCase().includes(q) ||
        (item.contextExplanation?.toLowerCase().includes(q) ?? false) ||
        (item.sourceSentence?.toLowerCase().includes(q) ?? false)
    );
  }, [items, query]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--text-primary)]">
            <BookMarked className="h-6 w-6 text-sky-400" aria-hidden="true" />
            <span>Từ vựng của tôi</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {items.length > 0
              ? `Bạn đã lưu ${items.length} từ vựng kèm ngữ cảnh và phát âm.`
              : 'Lưu từ vựng mới khi luyện nghe để ôn tập lại tại đây.'}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm từ, nghĩa, câu gốc..."
            aria-label="Tìm kiếm từ vựng đã lưu"
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>

      {/* Empty or Filtered List */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-secondary)]/50 px-6 py-16 text-center">
          <BookOpen className="mb-3 h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Chưa có từ vựng nào được lưu
          </h2>
          <p className="mt-1 max-w-md text-sm text-[var(--text-secondary)]">
            Trong khi làm bài nghe chép chính tả, hãy bấm vào bất kỳ từ nào đã mở để xem giải nghĩa AI và nhấn "+ Lưu từ".
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-400"
          >
            Khám phá bài học
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-10 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            Không có từ vựng nào khớp với "{query}".
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 shadow-sm transition hover:border-[var(--border-strong)]"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2 className="text-lg font-bold text-[var(--text-primary)]">
                      {item.word}
                    </h2>
                    {item.pos && (
                      <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-400">
                        {item.pos}
                      </span>
                    )}
                    {item.ipa && (
                      <span className="font-mono text-xs text-[var(--text-secondary)]">
                        {item.ipa}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveWord(item.id)}
                    aria-label={`Xóa từ ${item.word}`}
                    title="Xóa khỏi danh sách"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* US / UK Audio buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void playWordAudio(item.word, 'US')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span>US</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void playWordAudio(item.word, 'UK')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>UK</span>
                  </button>
                </div>

                {/* Meaning & Context */}
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-emerald-400">
                    {item.meaningVi}
                  </p>
                  {item.contextExplanation && (
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.contextExplanation}
                    </p>
                  )}
                </div>
              </div>

              {/* Source sentence */}
              {(item.sourceSentence || item.sourceLessonTitle) && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                  {item.sourceSentence && (
                    <p className="italic text-[var(--text-primary)]">
                      "{item.sourceSentence}"
                    </p>
                  )}
                  {item.sourceLessonTitle && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span className="truncate">Bài: {item.sourceLessonTitle}</span>
                      {item.sourceLessonId && onOpenLesson && (
                        <button
                          type="button"
                          onClick={() => onOpenLesson(item.sourceLessonId!)}
                          className="shrink-0 font-medium text-sky-400 hover:underline"
                        >
                          Mở bài học
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
