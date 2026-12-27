// Lucian UX/UI Prompt #436 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#436
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './lucian-436.css';

export interface LucianDeleteDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LucianDeleteDialog({
  open,
  title,
  description,
  confirmLabel = 'Xóa',
  cancelLabel = 'Hủy',
  onCancel,
  onConfirm,
}: LucianDeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const timerRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<'idle' | 'del' | 'gone'>('idle');
  const titleId = useId();
  const descId = useId();
  const clipId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setPhase('idle');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCancel = () => {
    if (phase !== 'idle') return;
    onCancel();
  };

  const handleConfirm = () => {
    if (phase !== 'idle') return;
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (rm) {
      onConfirm();
      return;
    }

    setPhase('del');
    timerRef.current = window.setTimeout(() => {
      setPhase('gone');
      timerRef.current = window.setTimeout(() => {
        onConfirm();
      }, 220);
    }, 620);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        handleCancel();
      }}
      className="u436-dialog"
    >
      <div
        className={`ux u436 ${phase === 'del' ? 'is-del' : ''} ${phase === 'gone' ? 'is-gone' : ''}`.trim()}
      >
        <div className="u436-d" role="alertdialog" aria-labelledby={titleId} aria-describedby={descId}>
          <div className="u436-ic" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <defs>
                <clipPath id={clipId}>
                  <rect x="-10" y="-30" width="52" height="40.5" />
                </clipPath>
              </defs>
              <g clipPath={`url(#${clipId})`}>
                <g className="doc">
                  <path d="M12.5 -1.5h5l3 3v8h-8z" />
                  <path d="M14.5 3.5h3.5M14.5 6h3.5" strokeWidth="1.2" />
                </g>
              </g>
              <g className="lid">
                <path d="M5.5 9.5h21" />
                <path d="M12.5 9V7a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 19.5 7v2" />
              </g>
              <g className="bd">
                <path d="M8 10.5l1.3 14.6a2.4 2.4 0 0 0 2.4 2.2h8.6a2.4 2.4 0 0 0 2.4-2.2L24 10.5" />
                <path d="M13.5 15v7.5M18.5 15v7.5" />
              </g>
            </svg>
          </div>
          <h3 id={titleId}>{title}</h3>
          <p id={descId}>{description}</p>
          <div className="u436-bs">
            <button
              type="button"
              autoFocus
              disabled={phase !== 'idle'}
              onClick={handleCancel}
              className="u436-no"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={phase !== 'idle'}
              onClick={handleConfirm}
              className="u436-ok"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
