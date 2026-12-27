import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Moon, Settings, Sun, X } from 'lucide-react';
import type { AiProvider, AppSettings } from '../../storage/types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (partial: Partial<AppSettings>) => void;
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  claude: 'claude-sonnet-4-20250514',
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
};

const PROVIDER_LABELS: Record<AiProvider, string> = {
  claude: 'Claude (Anthropic)',
  gemini: 'Gemini',
  openai: 'OpenAI',
};

export function SettingsModal({
  open,
  settings,
  onClose,
  onSave,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [aiProvider, setAiProvider] = useState<AiProvider>(settings.aiProvider);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const [autoNext, setAutoNext] = useState(settings.autoNext);
  const [soundEffects, setSoundEffects] = useState(settings.soundEffects);
  const [theme, setTheme] = useState(settings.theme);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) {
      setAiProvider(settings.aiProvider);
      setApiKey(settings.apiKey);
      setAiModel(settings.aiModel);
      setAutoNext(settings.autoNext);
      setSoundEffects(settings.soundEffects);
      setTheme(settings.theme);
      setShowKey(false);
    }
  }, [open, settings]);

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

  const handleProviderChange = (provider: AiProvider) => {
    setAiProvider(provider);
    if (
      !aiModel.trim() ||
      Object.values(DEFAULT_MODELS).includes(aiModel)
    ) {
      setAiModel(DEFAULT_MODELS[provider]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      aiProvider,
      apiKey: apiKey.trim(),
      aiModel: aiModel.trim() || DEFAULT_MODELS[aiProvider],
      autoNext,
      soundEffects,
      theme,
    });
    handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      className="m-auto w-full max-w-lg rounded-2xl p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <h2
          id="settings-modal-title"
          className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]"
        >
          <Settings className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <span>Cài đặt</span>
        </h2>
        <button
          type="button"
          autoFocus
          onClick={handleClose}
          aria-label="Đóng cài đặt"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        {/* AI Provider */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-[var(--text-primary)]">
            Nhà cung cấp AI (Giải thích từ & câu)
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(['claude', 'gemini', 'openai'] as const).map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => handleProviderChange(provider)}
                className={[
                  'rounded-xl border px-3 py-2 text-sm font-semibold transition',
                  aiProvider === provider
                    ? 'border-sky-500 bg-sky-500/15 text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {provider === 'claude'
                  ? 'Claude'
                  : provider === 'gemini'
                    ? 'Google Gemini'
                    : 'OpenAI'}
              </button>
            ))}
          </div>
        </div>

        {/* API Key */}
        <div className="space-y-1.5">
          <label
            htmlFor="settings-api-key"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            API Key ({PROVIDER_LABELS[aiProvider]})
          </label>
          <div className="relative">
            <input
              id="settings-api-key"
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                aiProvider === 'claude'
                  ? 'sk-ant-...'
                  : aiProvider === 'gemini'
                    ? 'AIzaSy...'
                    : 'sk-...'
              }
              autoComplete="off"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-3 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Key được lưu cục bộ trên trình duyệt của bạn (localStorage).
          </p>
        </div>

        {/* Model Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="settings-ai-model"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            Tên Model
          </label>
          <input
            id="settings-ai-model"
            type="text"
            value={aiModel}
            onChange={(e) => setAiModel(e.target.value)}
            placeholder={DEFAULT_MODELS[aiProvider]}
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {/* Toggles */}
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Tự động chuyển câu
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Tự chuyển sang câu tiếp theo sau khi gõ đúng
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoNext}
              onChange={(e) => setAutoNext(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Hiệu ứng âm thanh
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Phát âm thanh phản hồi khi đúng từ / hoàn thành câu
              </div>
            </div>
            <input
              type="checkbox"
              checked={soundEffects}
              onChange={(e) => setSoundEffects(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
          </label>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Giao diện
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Chuyển đổi giữa chế độ Tối và Sáng
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {theme === 'dark' ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Tối</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  <span>Sáng</span>
                </>
              )}
            </button>
          </div>
        </div>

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
            Lưu cài đặt
          </button>
        </div>
      </form>
    </dialog>
  );
}
