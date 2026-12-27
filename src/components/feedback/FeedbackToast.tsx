// Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435
import { useEffect, useRef, useState } from 'react';
import './lucian-feedback.css';

export interface FeedbackToastData {
  id: number;
  kind: 'success' | 'error';
  title: string;
  description?: string;
}

export interface FeedbackToastProps {
  toast: FeedbackToastData | null;
  onDismiss: () => void;
}

const AUTO_DISMISS_MS = 4000;

export function FeedbackToast({ toast, onDismiss }: FeedbackToastProps) {
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const remainingRef = useRef<number>(AUTO_DISMISS_MS);
  const onDismissRef = useRef(onDismiss);
  const regionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    remainingRef.current = AUTO_DISMISS_MS;
    startedAtRef.current = 0;
    setPaused(false);
  }, [toast?.id]);

  useEffect(() => {
    if (!toast) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (paused) {
      if (startedAtRef.current > 0) {
        const elapsed = Date.now() - startedAtRef.current;
        remainingRef.current = Math.max(300, remainingRef.current - elapsed);
        startedAtRef.current = 0;
      }
      return;
    }

    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onDismissRef.current();
    }, remainingRef.current);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [toast, paused]);

  if (!toast) return null;

  const isError = toast.kind === 'error';

  return (
    <div className="ux u435" aria-live={isError ? 'assertive' : 'polite'}>
      <section
        ref={regionRef}
        className={`u435-rg${paused ? ' is-paused' : ''}`}
        aria-label="Thông báo"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => {
          if (!regionRef.current?.contains(document.activeElement)) {
            setPaused(false);
          }
        }}
        onFocus={() => setPaused(true)}
        onBlur={(e) => {
          if (!regionRef.current?.contains(e.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onDismiss();
          }
        }}
      >
        <div
          key={toast.id}
          className={`u435-t${isError ? ' is-error' : ''}`}
          role={isError ? 'alert' : 'status'}
        >
          <span className="u435-ic" aria-hidden="true">
            {isError ? (
              <span className="err">
                <svg viewBox="0 0 24 24">
                  <path d="M12 8v5" />
                  <path d="M12 16.5h.01" />
                </svg>
              </span>
            ) : (
              <span className="ok">
                <svg viewBox="0 0 24 24">
                  <path d="m6 12.5 4 4 8-9" />
                </svg>
              </span>
            )}
          </span>
          <span className="u435-tx">
            <b>{toast.title}</b>
            {toast.description && <small>{toast.description}</small>}
          </span>
          <button
            type="button"
            className="u435-x"
            aria-label="Đóng thông báo"
            onClick={onDismiss}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
          <span className="u435-pb" aria-hidden="true">
            <i style={{ animationDuration: `${AUTO_DISMISS_MS}ms` }} />
          </span>
        </div>
      </section>
    </div>
  );
}
