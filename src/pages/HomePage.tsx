import { useMemo, useState } from 'react';
import {
  Clock,
  Film,
  Headphones,
  ListChecks,
  Play,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import { LucianDeleteDialog } from '../components/lucian/LucianDeleteDialog';
import {
  LucianEmptyFilterState,
  type LooseningSuggestion,
} from '../components/lucian/LucianEmptyFilterState';
import {
  LucianGlowCard,
  LucianGlowCardGrid,
} from '../components/lucian/LucianGlowCardGrid';
import { LucianMagneticButton } from '../components/lucian/LucianMagneticButton';
import { formatTime } from '../lib/subtitleParser';
import type { CefrLevel, Lesson, LessonProgress } from '../storage/types';

type StatusFilter = 'all' | 'not-started' | 'in-progress' | 'completed';

interface HomePageProps {
  lessons: Lesson[];
  progressMap: Record<string, LessonProgress>;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelectLesson: (lessonId: string) => void;
  onDeleteLesson: (lessonId: string) => void;
  onOpenImport: () => void;
}

const CEFR_LEVELS: Array<'ALL' | CefrLevel> = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const CEFR_BADGE_STYLES: Record<CefrLevel, string> = {
  A1: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  A2: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
  B1: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  B2: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  C1: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  C2: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

function getLessonStatus(progress?: LessonProgress): Exclude<StatusFilter, 'all'> {
  if (!progress || progress.completedCount === 0) return 'not-started';
  if (progress.completionPercent >= 100) return 'completed';
  return 'in-progress';
}

export function HomePage({
  lessons,
  progressMap,
  searchQuery,
  onSearchChange,
  onSelectLesson,
  onDeleteLesson,
  onOpenImport,
}: HomePageProps) {
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [selectedCefr, setSelectedCefr] = useState<'ALL' | CefrLevel>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [pendingDelete, setPendingDelete] = useState<Lesson | null>(null);

  const topics = useMemo(() => {
    const unique = Array.from(new Set(lessons.map((l) => l.topic.trim()).filter(Boolean)));
    return ['ALL', ...unique];
  }, [lessons]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons.filter((lesson) => {
      if (q) {
        const matchesTitle = lesson.title.toLowerCase().includes(q);
        const matchesTopic = lesson.topic.toLowerCase().includes(q);
        if (!matchesTitle && !matchesTopic) return false;
      }
      if (selectedTopic !== 'ALL' && lesson.topic.trim() !== selectedTopic) {
        return false;
      }
      if (selectedCefr !== 'ALL' && lesson.cefrLevel !== selectedCefr) {
        return false;
      }
      if (selectedStatus !== 'all') {
        const status = getLessonStatus(progressMap[lesson.id]);
        if (status !== selectedStatus) return false;
      }
      return true;
    });
  }, [lessons, progressMap, searchQuery, selectedTopic, selectedCefr, selectedStatus]);

  const openDeleteDialog = (lesson: Lesson) => {
    setPendingDelete(lesson);
  };

  const closeDeleteDialog = () => {
    setPendingDelete(null);
  };

  const confirmDelete = () => {
    if (pendingDelete) {
      onDeleteLesson(pendingDelete.id);
    }
    setPendingDelete(null);
  };

  const looseningSuggestions = useMemo<LooseningSuggestion[]>(() => {
    if (filteredLessons.length > 0) return [];
    const countWith = (
      nextQuery: string,
      nextTopic: string,
      nextCefr: 'ALL' | CefrLevel,
      nextStatus: StatusFilter
    ) => {
      const q = nextQuery.trim().toLowerCase();
      return lessons.filter((lesson) => {
        if (q) {
          const matchesTitle = lesson.title.toLowerCase().includes(q);
          const matchesTopic = lesson.topic.toLowerCase().includes(q);
          if (!matchesTitle && !matchesTopic) return false;
        }
        if (nextTopic !== 'ALL' && lesson.topic.trim() !== nextTopic) return false;
        if (nextCefr !== 'ALL' && lesson.cefrLevel !== nextCefr) return false;
        if (nextStatus !== 'all' && getLessonStatus(progressMap[lesson.id]) !== nextStatus) {
          return false;
        }
        return true;
      }).length;
    };

    const statusLabels: Record<Exclude<StatusFilter, 'all'>, string> = {
      'not-started': 'Chưa học',
      'in-progress': 'Đang học',
      completed: 'Hoàn thành',
    };

    const suggestions: LooseningSuggestion[] = [];
    if (searchQuery.trim()) {
      const n = countWith('', selectedTopic, selectedCefr, selectedStatus);
      if (n > 0) {
        suggestions.push({
          id: 'query',
          label: `“${searchQuery.trim()}”`,
          resultCount: n,
          onRemove: () => onSearchChange(''),
        });
      }
    }
    if (selectedTopic !== 'ALL') {
      const n = countWith(searchQuery, 'ALL', selectedCefr, selectedStatus);
      if (n > 0) {
        suggestions.push({
          id: 'topic',
          label: selectedTopic,
          resultCount: n,
          onRemove: () => setSelectedTopic('ALL'),
        });
      }
    }
    if (selectedCefr !== 'ALL') {
      const n = countWith(searchQuery, selectedTopic, 'ALL', selectedStatus);
      if (n > 0) {
        suggestions.push({
          id: 'cefr',
          label: `CEFR ${selectedCefr}`,
          resultCount: n,
          onRemove: () => setSelectedCefr('ALL'),
        });
      }
    }
    if (selectedStatus !== 'all') {
      const n = countWith(searchQuery, selectedTopic, selectedCefr, 'all');
      if (n > 0) {
        suggestions.push({
          id: 'status',
          label: statusLabels[selectedStatus],
          resultCount: n,
          onRemove: () => setSelectedStatus('all'),
        });
      }
    }
    return suggestions.sort((a, b) => b.resultCount - a.resultCount);
  }, [
    filteredLessons.length,
    lessons,
    progressMap,
    searchQuery,
    selectedTopic,
    selectedCefr,
    selectedStatus,
    onSearchChange,
  ]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header CTA */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-r from-[var(--bg-secondary)] via-[var(--bg-secondary)] to-orange-500/15 p-5 md:flex-row md:items-center md:p-6">
        <div className="flex items-center gap-4">
          <img
            src={`${import.meta.env.BASE_URL}potatop-logo.jpg`}
            alt="Logo Potatop"
            className="hidden h-16 w-16 shrink-0 rounded-2xl object-cover shadow-md ring-2 ring-amber-400/40 sm:block"
          />
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Potatop — Luyện nghe chép chính tả
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Chọn bài học phù hợp trình độ CEFR hoặc nhập video YouTube / file audio kèm phụ đề của riêng bạn.
            </p>
          </div>
        </div>
        <LucianMagneticButton
          label="Thêm bài học mới"
          activeLabel="Mở trình nhập..."
          onClick={onOpenImport}
          className="shrink-0"
        />
      </section>

      {/* Filters Bar */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search input */}
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Lọc theo tiêu đề, chủ đề..."
              aria-label="Tìm kiếm bài học trong danh sách"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* Status filter */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo trạng thái">
            {(
              [
                { id: 'all', label: 'Tất cả trạng thái' },
                { id: 'not-started', label: 'Chưa học' },
                { id: 'in-progress', label: 'Đang học' },
                { id: 'completed', label: 'Hoàn thành' },
              ] as const
            ).map((status) => (
              <button
                key={status.id}
                type="button"
                onClick={() => setSelectedStatus(status.id)}
                className={[
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition',
                  selectedStatus === status.id
                    ? 'bg-amber-500/20 text-[var(--accent-primary)] ring-1 ring-amber-400/40'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {status.label}
              </button>
            ))}
          </div>
        </div>

        {/* Topic chips + CEFR filter */}
        <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3 md:flex-row md:items-center md:justify-between">
          {/* Topic chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo chủ đề">
            <span className="mr-1 text-xs font-medium text-[var(--text-muted)]">Chủ đề:</span>
            {topics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => setSelectedTopic(topic)}
                className={[
                  'rounded-full px-3 py-1 text-xs font-medium transition',
                  selectedTopic === topic
                    ? 'bg-[var(--accent-secondary)] text-white'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {topic === 'ALL' ? 'Tất cả' : topic}
              </button>
            ))}
          </div>

          {/* CEFR filter */}
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc theo trình độ CEFR">
            <span className="mr-1 text-xs font-medium text-[var(--text-muted)]">CEFR:</span>
            {CEFR_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setSelectedCefr(level)}
                className={[
                  'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                  selectedCefr === level
                    ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {level === 'ALL' ? 'Tất cả' : level}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Lesson Grid */}
      {filteredLessons.length === 0 ? (
        <LucianEmptyFilterState
          title="Không tìm thấy bài học phù hợp"
          subtitle="Thử bỏ bớt một bộ lọc bên dưới hoặc thêm bài học mới."
          looseningSuggestions={looseningSuggestions}
          onClearAll={() => {
            onSearchChange('');
            setSelectedTopic('ALL');
            setSelectedCefr('ALL');
            setSelectedStatus('all');
          }}
          onPrimaryAction={onOpenImport}
          primaryActionLabel="+ Thêm bài học mới"
        />
      ) : (
        <LucianGlowCardGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredLessons.map((lesson) => {
            const progress = progressMap[lesson.id];
            const percent = progress?.completionPercent ?? 0;
            const thumb =
              lesson.thumbnailUrl ||
              (lesson.youtubeId
                ? `https://img.youtube.com/vi/${lesson.youtubeId}/mqdefault.jpg`
                : undefined);

            return (
              <LucianGlowCard key={lesson.id}>
                {/* Thumbnail / Banner */}
                <button
                  type="button"
                  onClick={() => onSelectLesson(lesson.id)}
                  className="relative aspect-video w-full overflow-hidden bg-[var(--bg-elevated)] text-left"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={lesson.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#181d38] via-[#2b2a4a] to-[#141931]">
                      {lesson.sourceType === 'local-video' ? (
                        <Film className="h-10 w-10 text-amber-300/80" aria-hidden="true" />
                      ) : (
                        <Headphones className="h-10 w-10 text-amber-300/80" aria-hidden="true" />
                      )}
                    </div>
                  )}

                  {/* Overlay badges */}
                  <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-bold backdrop-blur-sm ${CEFR_BADGE_STYLES[lesson.cefrLevel]}`}
                    >
                      {lesson.cefrLevel}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-0.5 text-xs font-medium text-slate-100 backdrop-blur-sm">
                      {lesson.sourceType === 'youtube' ? (
                        <>
                          <Video className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                          <span>YouTube</span>
                        </>
                      ) : lesson.sourceType === 'local-video' ? (
                        <>
                          <Film className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                          <span>Video</span>
                        </>
                      ) : (
                        <>
                          <Headphones className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Audio</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Play hover indicator */}
                  <div className="absolute bottom-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-white opacity-90 shadow-lg transition group-hover:scale-110 group-hover:opacity-100">
                    <Play className="h-4 w-4 fill-current pl-0.5" aria-hidden="true" />
                  </div>
                </button>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-block rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                        {lesson.topic}
                      </span>
                      {lesson.isCustom && (
                        <button
                          type="button"
                          onClick={() => openDeleteDialog(lesson)}
                          aria-label={`Xóa bài học ${lesson.title}`}
                          title="Xóa bài học tùy chỉnh"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectLesson(lesson.id)}
                      className="block w-full text-left text-base font-semibold leading-snug text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                    >
                      {lesson.title}
                    </button>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatTime(lesson.durationSeconds)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                        {lesson.segments.length} câu
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Tiến độ</span>
                        <span
                          className={
                            percent >= 100
                              ? 'font-semibold text-emerald-400'
                              : 'font-medium text-[var(--text-secondary)]'
                          }
                        >
                          {percent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            percent >= 100 ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </LucianGlowCard>
            );
          })}
        </LucianGlowCardGrid>
      )}

      {/* Lucian #436 delete confirmation */}
      <LucianDeleteDialog
        open={pendingDelete !== null}
        title="Xóa bài học?"
        description={
          <>
            Bạn có chắc muốn xóa bài học{' '}
            <strong className="text-[var(--text-primary)]">
              {pendingDelete?.title}
            </strong>
            ? Tiến độ luyện tập của bài này cũng sẽ bị xóa.
          </>
        }
        confirmLabel="Xóa bài học"
        cancelLabel="Hủy"
        onCancel={closeDeleteDialog}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
