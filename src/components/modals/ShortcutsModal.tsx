import { useEffect, useRef, useState } from 'react';
import { Keyboard, RotateCcw, X } from 'lucide-react';
import { DEFAULT_SHORTCUTS } from '../../storage';
import type { ShortcutAction, ShortcutMap } from '../../storage/types';

interface ShortcutsModalProps {
  open: boolean;
  shortcuts: ShortcutMap;
  onClose: () => void;
  onSave: (shortcuts: ShortcutMap) => void;
}

const SHORTCUT_LABELS: Record<ShortcutAction, { label: string; desc: string }> = {
  playPause: {
    label: 'Phát / Tạm dừng',
    desc: 'Phát hoặc tạm dừng audio/video hiện tại',
  },
  replaySentence: {
    label: 'Phát lại câu hiện tại',
    desc: 'Nghe lại đúng đoạn câu đang luyện tập',
  },
  prevSentence: {
    label: 'Câu trước',
    desc: 'Chuyển về câu liền trước',
  },
  nextSentence: {
    label: 'Câu tiếp theo',
    desc: 'Chuyển sang câu kế tiếp',
  },
  checkSentence: {
    label: 'Kiểm tra / Tiếp tục',
    desc: 'Xác nhận đáp án hoặc chuyển câu khi đã hoàn thành',
  },
};

function formatKeyCombo(e: KeyboardEvent): string | null {
  const ignored = ['Control', 'Shift', 'Alt', 'Meta'];
  if (ignored.includes(e.key)) return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  const keyName = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  parts.push(keyName);
  return parts.join('+');
}

export function ShortcutsModal({
  open,
  shortcuts,
  onClose,
  onSave,
}: ShortcutsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<ShortcutMap>(shortcuts);
  const [recordingAction, setRecordingAction] = useState<ShortcutAction | null>(null);

  useEffect(() => {
    if (open) {
      setDraft({ ...shortcuts });
      setRecordingAction(null);
    }
  }, [open, shortcuts]);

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

  useEffect(() => {
    if (!recordingAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingAction(null);
        return;
      }

      const combo = formatKeyCombo(e);
      if (!combo) return;

      setDraft((prev) => ({
        ...prev,
        [recordingAction]: combo,
      }));
      setRecordingAction(null);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingAction]);

  const handleClose = () => {
    setRecordingAction(null);
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
      if (dialog.open) dialog.close();
    }
    onClose();
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_SHORTCUTS });
    setRecordingAction(null);
  };

  const handleSave = () => {
    onSave(draft);
    handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="shortcuts-modal-title"
      onCancel={(e) => {
        if (recordingAction) {
          e.preventDefault();
          setRecordingAction(null);
          return;
        }
        e.preventDefault();
        handleClose();
      }}
      className="m-auto w-full max-w-lg rounded-2xl p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <h2
          id="shortcuts-modal-title"
          className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]"
        >
          <Keyboard className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <span>Phím tắt luyện nghe</span>
        </h2>
        <button
          type="button"
          autoFocus
          onClick={handleClose}
          aria-label="Đóng hộp thoại phím tắt"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-6">
        <p className="text-xs text-[var(--text-secondary)]">
          Nhấn vào nút phím tắt bất kỳ rồi gõ tổ hợp phím mới để thay đổi. Nhấn <kbd className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono">Esc</kbd> để hủy gán.
        </p>

        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
          {(Object.keys(SHORTCUT_LABELS) as ShortcutAction[]).map((action) => {
            const isRecording = recordingAction === action;
            const info = SHORTCUT_LABELS[action];
            return (
              <div
                key={action}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    {info.label}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {info.desc}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setRecordingAction(isRecording ? null : action)}
                  className={[
                    'min-w-[120px] shrink-0 rounded-lg border px-3 py-1.5 text-center font-mono text-xs font-semibold transition',
                    isRecording
                      ? 'animate-pulse border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]',
                  ].join(' ')}
                >
                  {isRecording ? 'Nhấn phím...' : draft[action]}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Khôi phục mặc định</span>
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:brightness-110"
            >
              Lưu phím tắt
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
