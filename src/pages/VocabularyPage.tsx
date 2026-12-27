import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  Folder,
  FolderPlus,
  Pencil,
  Play,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { VocabReviewModal } from '../components/vocab/VocabReviewModal';
import { playWordAudio } from '../lib/audioTts';
import type { VocabFolder, VocabItem } from '../storage/types';

const FOLDER_ALL = '__all__';
const FOLDER_UNCATEGORIZED = '__uncategorized__';

interface VocabularyPageProps {
  items: VocabItem[];
  folders: VocabFolder[];
  onRemoveWord: (idOrWord: string) => void;
  onRemoveWords?: (ids: string[]) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (folderId: string, newName: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onMoveWords: (ids: string[], folderId?: string) => void;
  onOpenLesson?: (lessonId: string) => void;
  onGoHome: () => void;
}

export function VocabularyPage({
  items,
  folders,
  onRemoveWord,
  onRemoveWords,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveWords,
  onOpenLesson,
  onGoHome,
}: VocabularyPageProps) {
  const [query, setQuery] = useState('');
  const [activeFolder, setActiveFolder] = useState<string>(FOLDER_ALL);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [reviewOpen, setReviewOpen] = useState(false);

  // Create folder inline state
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Rename folder inline state
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Delete folder native <dialog> state
  const [pendingDeleteFolder, setPendingDeleteFolder] = useState<VocabFolder | null>(null);
  const deleteFolderDialogRef = useRef<HTMLDialogElement>(null);
  const bulkDeleteDialogRef = useRef<HTMLDialogElement>(null);
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null);

  // Auto-clear selection when activeFolder changes
  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeFolder]);

  // Prune deleted IDs if items change
  useEffect(() => {
    const validIds = new Set(items.map((item) => item.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [items]);

  // Reset activeFolder if the currently selected custom folder was removed
  useEffect(() => {
    if (
      activeFolder !== FOLDER_ALL &&
      activeFolder !== FOLDER_UNCATEGORIZED &&
      !folders.some((f) => f.id === activeFolder)
    ) {
      setActiveFolder(FOLDER_ALL);
    }
  }, [activeFolder, folders]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {
      [FOLDER_ALL]: items.length,
      [FOLDER_UNCATEGORIZED]: 0,
    };
    const folderIds = new Set(folders.map((f) => f.id));
    for (const f of folders) {
      counts[f.id] = 0;
    }
    for (const item of items) {
      if (item.folderId && folderIds.has(item.folderId)) {
        counts[item.folderId] = (counts[item.folderId] ?? 0) + 1;
      } else {
        counts[FOLDER_UNCATEGORIZED] += 1;
      }
    }
    return counts;
  }, [items, folders]);

  const filtered = useMemo(() => {
    const folderIds = new Set(folders.map((f) => f.id));
    const q = query.trim().toLowerCase();

    return items.filter((item) => {
      if (activeFolder === FOLDER_UNCATEGORIZED) {
        if (item.folderId && folderIds.has(item.folderId)) return false;
      } else if (activeFolder !== FOLDER_ALL) {
        if (item.folderId !== activeFolder) return false;
      }

      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaningVi.toLowerCase().includes(q) ||
        (item.contextExplanation?.toLowerCase().includes(q) ?? false) ||
        (item.sourceSentence?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, folders, activeFolder, query]);

  const visibleSelectedCount = useMemo(
    () => filtered.filter((item) => selectedIds.has(item.id)).length,
    [filtered, selectedIds]
  );

  const allVisibleSelected =
    filtered.length > 0 && visibleSelectedCount === filtered.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < filtered.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds]
  );

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of filtered) {
          next.delete(item.id);
        }
      } else {
        for (const item of filtered) {
          next.add(item.id);
        }
      }
      return next;
    });
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const startRename = (folder: VocabFolder) => {
    setRenamingFolderId(folder.id);
    setRenameDraft(folder.name);
  };

  const commitRename = (folderId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onRenameFolder(folderId, trimmed);
    }
    setRenamingFolderId(null);
    setRenameDraft('');
  };

  const openDeleteFolderDialog = (folder: VocabFolder) => {
    setPendingDeleteFolder(folder);
    const dialog = deleteFolderDialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  };

  const closeDeleteFolderDialog = () => {
    const dialog = deleteFolderDialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
      if (dialog.open) dialog.close();
    }
    setPendingDeleteFolder(null);
  };

  const confirmDeleteFolder = () => {
    if (pendingDeleteFolder) {
      onDeleteFolder(pendingDeleteFolder.id);
      if (activeFolder === pendingDeleteFolder.id) {
        setActiveFolder(FOLDER_ALL);
      }
    }
    closeDeleteFolderDialog();
  };

  const handleBulkMoveChange = (value: string) => {
    if (value === '__pick__') return;
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const targetFolderId = value === FOLDER_UNCATEGORIZED ? undefined : value;
    onMoveWords(ids, targetFolderId);
    setSelectedIds(new Set());
  };

  const openBulkDeleteDialog = () => {
    const dialog = bulkDeleteDialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  };

  const closeBulkDeleteDialog = () => {
    const dialog = bulkDeleteDialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
      if (dialog.open) dialog.close();
    }
  };

  const confirmBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length > 0) {
      if (onRemoveWords) {
        onRemoveWords(ids);
      } else {
        for (const id of ids) {
          onRemoveWord(id);
        }
      }
      setSelectedIds(new Set());
    }
    closeBulkDeleteDialog();
  };

  return (
    <div
      className={[
        'mx-auto w-full max-w-5xl space-y-5 p-4 md:p-6',
        selectedIds.size > 0 ? 'pb-24' : '',
      ].join(' ')}
    >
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

      {/* Folder Management Bar */}
      <section
        aria-label="Quản lý thư mục từ vựng"
        className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Thư mục từ vựng
          </span>
          {!creatingFolder ? (
            <button
              type="button"
              onClick={() => setCreatingFolder(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-400 transition hover:bg-sky-500/25"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+ Tạo thư mục mới</span>
            </button>
          ) : (
            <form onSubmit={handleCreateSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Tên thư mục..."
                aria-label="Tên thư mục mới"
                className="h-8 w-44 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Lưu thư mục mới"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-white hover:bg-sky-400"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder(false);
                  setNewFolderName('');
                }}
                aria-label="Hủy tạo thư mục"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Default: Tất cả */}
          <button
            type="button"
            onClick={() => setActiveFolder(FOLDER_ALL)}
            className={[
              'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
              activeFolder === FOLDER_ALL
                ? 'border-sky-500/40 bg-sky-500/15 text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            <span>Tất cả</span>
            <span className="rounded-full bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-bold">
              {folderCounts[FOLDER_ALL] ?? 0}
            </span>
          </button>

          {/* Default: Chưa phân loại */}
          <button
            type="button"
            onClick={() => setActiveFolder(FOLDER_UNCATEGORIZED)}
            className={[
              'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
              activeFolder === FOLDER_UNCATEGORIZED
                ? 'border-sky-500/40 bg-sky-500/15 text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            <span>Chưa phân loại</span>
            <span className="rounded-full bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-bold">
              {folderCounts[FOLDER_UNCATEGORIZED] ?? 0}
            </span>
          </button>

          {/* Custom folders */}
          {folders.map((folder) => {
            const isActive = activeFolder === folder.id;
            const isRenaming = renamingFolderId === folder.id;

            if (isRenaming) {
              return (
                <form
                  key={folder.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitRename(folder.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-500/40 bg-[var(--bg-elevated)] p-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setRenamingFolderId(null);
                      }
                    }}
                    aria-label="Đổi tên thư mục"
                    className="h-6 w-32 rounded bg-[var(--bg-secondary)] px-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Xác nhận đổi tên"
                    className="flex h-6 w-6 items-center justify-center rounded bg-sky-500 text-white hover:bg-sky-400"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingFolderId(null)}
                    aria-label="Hủy đổi tên"
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </form>
              );
            }

            return (
              <div
                key={folder.id}
                className={[
                  'inline-flex items-center gap-1 rounded-xl border pl-3 pr-1.5 py-1 text-xs font-semibold transition',
                  isActive
                    ? 'border-sky-500/40 bg-sky-500/15 text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => setActiveFolder(folder.id)}
                  className="inline-flex items-center gap-1.5 py-0.5"
                >
                  <Folder className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{folder.name}</span>
                  <span className="rounded-full bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-bold">
                    {folderCounts[folder.id] ?? 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => startRename(folder)}
                  title={`Đổi tên thư mục ${folder.name}`}
                  aria-label={`Đổi tên thư mục ${folder.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => openDeleteFolderDialog(folder)}
                  title={`Xóa thư mục ${folder.name}`}
                  aria-label={`Xóa thư mục ${folder.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Select All Bar (only when filtered items exist) */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-2.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
            <input
              ref={selectAllCheckboxRef}
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              className="h-4 w-4 rounded accent-sky-500"
            />
            <span>
              Chọn tất cả ({filtered.length} từ đang hiển thị)
            </span>
          </label>

          {selectedIds.size > 0 && (
            <span className="font-semibold text-sky-400">
              Đã chọn {selectedIds.size} từ
            </span>
          )}
        </div>
      )}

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
            {query.trim()
              ? `Không có từ vựng nào khớp với "${query}".`
              : 'Thư mục này chưa có từ vựng nào.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const isSelected = selectedIds.has(item.id);
            const currentFolderValue =
              item.folderId && folders.some((f) => f.id === item.folderId)
                ? item.folderId
                : '';

            return (
              <article
                key={item.id}
                className={[
                  'flex flex-col justify-between gap-3 rounded-2xl border bg-[var(--bg-secondary)] p-4 shadow-sm transition',
                  isSelected
                    ? 'border-[var(--accent-primary)] ring-1 ring-sky-500/30'
                    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                ].join(' ')}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectItem(item.id)}
                        aria-label={`Chọn từ ${item.word}`}
                        className="mt-1.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-sky-500"
                      />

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

                  {/* US / UK Audio buttons + Folder select */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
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

                    <select
                      value={currentFolderValue}
                      onChange={(e) =>
                        onMoveWords([item.id], e.target.value || undefined)
                      }
                      aria-label={`Chuyển thư mục cho từ ${item.word}`}
                      className="h-7 max-w-[160px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:text-[var(--text-primary)] focus:outline-none"
                    >
                      <option value="">Chưa phân loại</option>
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Meaning & Context */}
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold text-emerald-400">
                      {item.meaningVi}
                    </p>
                    {item.otherMeanings && item.otherMeanings.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          Nghĩa khác:
                        </span>
                        {item.otherMeanings.map((meaning, idx) => (
                          <span
                            key={`${item.id}-alt-${idx}`}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                          >
                            {meaning}
                          </span>
                        ))}
                      </div>
                    )}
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
            );
          })}
        </div>
      )}

      {/* Floating Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Thao tác hàng loạt với từ vựng đã chọn"
          className="fixed bottom-5 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-4 py-3 shadow-2xl backdrop-blur-md"
        >
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            Đã chọn {selectedIds.size} từ
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Ôn tập các từ đã chọn</span>
            </button>

            <select
              value="__pick__"
              onChange={(e) => handleBulkMoveChange(e.target.value)}
              aria-label="Chuyển các từ đã chọn sang thư mục"
              className="h-8 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="__pick__" disabled>
                Chuyển thư mục...
              </option>
              <option value={FOLDER_UNCATEGORIZED}>Chưa phân loại</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={openBulkDeleteDialog}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xóa ({selectedIds.size})</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Vocab Review Modal */}
      <VocabReviewModal
        open={reviewOpen}
        reviewItems={selectedItems}
        allItems={items}
        initialMode="quiz"
        onClose={() => setReviewOpen(false)}
      />

      {/* Native <dialog> bulk delete confirmation */}
      <dialog
        ref={bulkDeleteDialogRef}
        aria-labelledby="bulk-delete-title"
        onCancel={(e) => {
          e.preventDefault();
          closeBulkDeleteDialog();
        }}
        className="m-auto w-full max-w-md rounded-2xl p-6 shadow-2xl"
      >
        <h2
          id="bulk-delete-title"
          className="text-lg font-bold text-[var(--text-primary)]"
        >
          Xóa {selectedIds.size} từ vựng đã chọn?
        </h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Hành động này không thể hoàn tác. Các từ vựng đã chọn sẽ bị xóa vĩnh viễn khỏi kho từ vựng của bạn.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={closeBulkDeleteDialog}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={confirmBulkDelete}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
          >
            Xác nhận xóa
          </button>
        </div>
      </dialog>

      {/* Native <dialog> delete folder confirmation */}
      <dialog
        ref={deleteFolderDialogRef}
        aria-labelledby="delete-folder-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDeleteFolderDialog();
        }}
        className="m-auto w-full max-w-md rounded-2xl p-6 shadow-2xl"
      >
        <h2
          id="delete-folder-title"
          className="text-lg font-bold text-[var(--text-primary)]"
        >
          Xóa thư mục "{pendingDeleteFolder?.name}"?
        </h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Các từ vựng bên trong thư mục này sẽ được giữ nguyên và tự động chuyển về{' '}
          <strong className="text-[var(--text-primary)]">Chưa phân loại</strong>{' '}
          (không bị xóa).
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={closeDeleteFolderDialog}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={confirmDeleteFolder}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
          >
            Xóa thư mục
          </button>
        </div>
      </dialog>
    </div>
  );
}
