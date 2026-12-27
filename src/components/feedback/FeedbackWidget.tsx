import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MessageSquarePlus, Send, X } from 'lucide-react';
import {
  getRemainingCooldownSeconds,
  sendDiscordFeedback,
  type FeedbackCategory,
} from '../../lib/discordFeedback';
import { FeedbackCategoryTabs } from './FeedbackCategoryTabs';
import { FeedbackFab } from './FeedbackFab';
import { FeedbackToast, type FeedbackToastData } from './FeedbackToast';

export interface FeedbackWidgetProps {
  compact?: boolean;
}

export function FeedbackWidget({ compact = false }: FeedbackWidgetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const autoCloseTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState<number>(() =>
    getRemainingCooldownSeconds()
  );
  const [toast, setToast] = useState<FeedbackToastData | null>(null);

  const clearAutoCloseTimer = useCallback(() => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback(
    (kind: 'success' | 'error', title: string, description?: string) => {
      toastIdRef.current += 1;
      setToast({
        id: toastIdRef.current,
        kind,
        title,
        description,
      });
    },
    []
  );

  // Sync native <dialog> element with React open state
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

  // Keep cooldown countdown synchronized every second while modal is open or counting down
  useEffect(() => {
    if (!open && cooldownLeft <= 0) return;

    const syncCooldown = () => {
      setCooldownLeft(getRemainingCooldownSeconds());
    };

    syncCooldown();
    const intervalId = window.setInterval(syncCooldown, 1000);
    return () => window.clearInterval(intervalId);
  }, [open, cooldownLeft]);

  // Clean up any pending auto-close timeout on unmount
  useEffect(() => {
    return () => {
      clearAutoCloseTimer();
    };
  }, [clearAutoCloseTimer]);

  const handleOpen = useCallback(() => {
    clearAutoCloseTimer();
    setError(null);
    setValidationError(null);
    setSubmitted(false);
    setCooldownLeft(getRemainingCooldownSeconds());
    setOpen(true);
  }, [clearAutoCloseTimer]);

  const handleClose = useCallback(() => {
    clearAutoCloseTimer();
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
      if (dialog.open) dialog.close();
    }
    setOpen(false);
    setSubmitted(false);
    setError(null);
    setValidationError(null);
  }, [clearAutoCloseTimer]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setError(null);

    if (!message.trim()) {
      setValidationError('Vui lòng nhập nội dung góp ý trước khi gửi.');
      return;
    }

    const remaining = getRemainingCooldownSeconds();
    if (remaining > 0) {
      setCooldownLeft(remaining);
      return;
    }

    setValidationError(null);
    setSubmitting(true);

    try {
      const result = await sendDiscordFeedback({
        category,
        message,
        contact: contact.trim() || undefined,
        honeypot,
      });

      if (!result.ok) {
        const errMsg =
          result.error || 'Không thể gửi góp ý lúc này. Vui lòng thử lại sau.';
        setError(errMsg);
        showToast('error', 'Gửi góp ý thất bại', errMsg);
        return;
      }

      setMessage('');
      setContact('');
      setHoneypot('');
      setError(null);
      setValidationError(null);
      setSubmitted(true);
      setCooldownLeft(getRemainingCooldownSeconds());

      showToast(
        'success',
        'Cảm ơn bạn đã góp ý!',
        'Phản hồi đã được gửi đến đội ngũ Potatop.'
      );

      clearAutoCloseTimer();
      autoCloseTimerRef.current = window.setTimeout(() => {
        autoCloseTimerRef.current = null;
        handleClose();
      }, 1500);
    } finally {
      setSubmitting(false);
    }
  };

  const isSubmitDisabled = submitting || cooldownLeft > 0 || !message.trim();

  const submitButtonLabel = submitting
    ? 'Đang gửi...'
    : cooldownLeft > 0
      ? `Vui lòng đợi ${cooldownLeft}s`
      : 'Gửi góp ý';

  return (
    <>
      <FeedbackFab compact={compact} onClick={handleOpen} />

      <FeedbackToast toast={toast} onDismiss={() => setToast(null)} />

      <dialog
        ref={dialogRef}
        aria-labelledby="feedback-modal-title"
        onCancel={(e) => {
          e.preventDefault();
          handleClose();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            handleClose();
          }
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <h2
            id="feedback-modal-title"
            className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]"
          >
            <MessageSquarePlus
              className="h-5 w-5 text-sky-400"
              aria-hidden="true"
            />
            <span>Gửi góp ý</span>
          </h2>
          <button
            type="button"
            autoFocus
            onClick={handleClose}
            aria-label="Đóng hộp thoại góp ý"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
          {/* Category selector */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--text-primary)]">
              Loại góp ý <span className="text-red-400">*</span>
            </span>
            <FeedbackCategoryTabs
              value={category}
              onChange={(nextCategory) => {
                setCategory(nextCategory);
                if (error) setError(null);
              }}
              disabled={submitting}
            />
          </div>

          {/* Feedback message */}
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-message"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Nội dung góp ý <span className="text-red-400">*</span>
            </label>
            <textarea
              id="feedback-message"
              rows={4}
              required
              disabled={submitting}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (validationError && e.target.value.trim()) {
                  setValidationError(null);
                }
                if (error) setError(null);
                if (submitted) setSubmitted(false);
              }}
              placeholder="Mô tả lỗi bạn gặp phải hoặc tính năng bạn muốn thêm..."
              aria-invalid={Boolean(validationError)}
              aria-describedby={
                validationError ? 'feedback-message-error' : undefined
              }
              className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-60"
            />
            {validationError && (
              <p
                id="feedback-message-error"
                role="alert"
                className="flex items-center gap-1.5 text-xs text-red-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{validationError}</span>
              </p>
            )}
          </div>

          {/* Optional contact info */}
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-contact"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Tên hoặc thông tin liên hệ
            </label>
            <input
              id="feedback-contact"
              type="text"
              disabled={submitting}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Tên, Discord tag, hoặc email (không bắt buộc)"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-60"
            />
          </div>

          {/* Hidden honeypot field for spam bots */}
          <input
            type="text"
            name="website"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="sr-only"
          />

          {/* Error alert inside modal */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          {/* Success banner inside modal before auto-close */}
          {submitted && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-400"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <div className="font-semibold">Cảm ơn bạn đã góp ý!</div>
                <div className="text-xs opacity-90">
                  Phản hồi đã được gửi đến đội ngũ Potatop.
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
            >
              {submitting ? (
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitButtonLabel}</span>
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
