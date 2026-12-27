import { useState } from 'react';
import { Check, CheckCircle2, FileText, Pencil, StickyNote } from 'lucide-react';
import { tokenizeSentence } from '../../lib/matcher';
import { formatTime } from '../../lib/subtitleParser';
import type { LessonProgress, Segment } from '../../storage/types';

export interface TranscriptPanelProps {
  segments: Segment[];
  currentIndex: number;
  progress: LessonProgress | undefined;
  onSelectSegment: (index: number) => void;
  onSaveNote: (segmentId: string, note: string) => void;
}

function maskSentenceText(text: string): string {
  return tokenizeSentence(text)
    .map(
      (t) =>
        `${t.leadingPunct}${'*'.repeat(Math.max(1, t.core.length))}${t.trailingPunct}`
    )
    .join(' ');
}

export function TranscriptPanel({
  segments,
  currentIndex,
  progress,
  onSelectSegment,
  onSaveNote,
}: TranscriptPanelProps) {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');

  const completionPercent = progress?.completionPercent ?? 0;

  const openNoteEditor = (segmentId: string, currentNote: string) => {
    if (editingNoteId === segmentId) {
      setEditingNoteId(null);
      return;
    }
    setEditingNoteId(segmentId);
    setNoteDraft(currentNote);
  };

  const handleSave = (segmentId: string) => {
    onSaveNote(segmentId, noteDraft.trim());
    setEditingNoteId(null);
  };

  return (
    <div className="flex flex-col h-full bg-[var(--bg-secondary)]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[var(--accent-primary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Bản chép
          </h2>
        </div>

        <span
          aria-label={`Tiến độ hoàn thành ${completionPercent}%`}
          className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)] border border-[var(--accent-emerald)]/30"
        >
          {completionPercent}%
        </span>
      </div>

      {/* Sentences List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {segments.map((seg, idx) => {
          const sp = progress?.sentences[seg.id];
          const isCompleted = Boolean(sp?.completed);
          const isCurrent = idx === currentIndex;
          const note = sp?.note ?? '';
          const isEditing = editingNoteId === seg.id;

          return (
            <div
              key={seg.id}
              className={`rounded-xl border p-3 transition-colors ${
                isCurrent
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-hover)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSegment(idx)}
                  className="flex items-center gap-2 text-left cursor-pointer group"
                >
                  <span
                    className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                      isCurrent
                        ? 'bg-[var(--accent-primary)] text-slate-950'
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {formatTime(seg.startTime)}
                  </span>
                  {isCompleted && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  {isCompleted && sp && (
                    <span className="text-[11px] font-semibold text-[var(--accent-emerald)]">
                      {sp.score}đ
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openNoteEditor(seg.id, note)}
                    aria-label={`Ghi chú câu ${idx + 1}`}
                    title="Thêm / sửa ghi chú câu"
                    className={`p-1 rounded-md transition-colors cursor-pointer ${
                      note
                        ? 'text-[var(--accent-warning)] hover:bg-[var(--accent-warning)]/15'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectSegment(idx)}
                className="w-full text-left cursor-pointer"
              >
                <p
                  className={`text-sm leading-relaxed ${
                    isCompleted
                      ? 'text-[var(--text-primary)]'
                      : 'font-mono text-[var(--text-secondary)] tracking-wide break-words'
                  }`}
                >
                  {isCompleted ? seg.text : maskSentenceText(seg.text)}
                </p>
                {isCompleted && seg.translationVi && (
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {seg.translationVi}
                  </p>
                )}
              </button>

              {/* Saved Note Preview */}
              {note && !isEditing && (
                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-[var(--accent-warning)]/10 border border-[var(--accent-warning)]/25 px-2.5 py-1.5 text-xs text-[var(--text-primary)]">
                  <StickyNote className="w-3.5 h-3.5 text-[var(--accent-warning)] shrink-0 mt-0.5" />
                  <span className="break-words">{note}</span>
                </div>
              )}

              {/* Inline Note Editor */}
              {isEditing && (
                <div className="mt-2 space-y-2">
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Nhập ghi chú cho câu này..."
                    aria-label={`Nội dung ghi chú câu ${idx + 1}`}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="px-2.5 py-1 rounded-md text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSave(seg.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--accent-secondary)] hover:bg-[var(--accent-primary)] text-white cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Lưu</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
