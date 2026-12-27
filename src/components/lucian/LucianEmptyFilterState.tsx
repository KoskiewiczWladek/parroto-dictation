// Lucian UX/UI Prompt #092 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#092
import './lucian-092.css';

export interface LooseningSuggestion {
  id: string;
  label: string;
  resultCount: number;
  onRemove: () => void;
}

export interface LucianEmptyFilterStateProps {
  title: string;
  subtitle: string;
  looseningSuggestions: LooseningSuggestion[];
  onClearAll: () => void;
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
}

export function LucianEmptyFilterState({
  title,
  subtitle,
  looseningSuggestions,
  onClearAll,
  onPrimaryAction,
  primaryActionLabel,
}: LucianEmptyFilterStateProps) {
  return (
    <div className="ux u092-empty" role="status" aria-live="polite">
      <div className="u092-art" aria-hidden="true">
        <svg viewBox="0 0 150 92">
          <path className="u092-shelf" d="M8 30h134M8 56h134M8 82h134" />
          <g className="u092-lens">
            <circle cx="34" cy="38" r="20" />
            <path className="gl" d="M24 30a12 12 0 0 1 8-5" />
            <path d="M48 52l14 14" />
          </g>
        </svg>
      </div>

      <p className="u092-nt">{title}</p>
      <p className="u092-ns">{subtitle}</p>

      {looseningSuggestions.length > 0 && (
        <div className="u092-sgs">
          {looseningSuggestions.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className="u092-sg"
              style={{ ['--i' as string]: idx }}
              onClick={item.onRemove}
              aria-label={`Bỏ bộ lọc ${item.label} để xem ${item.resultCount} bài học`}
            >
              <s>{item.label}</s>
              <span>
                Bỏ bộ lọc này để hiện <b>{item.resultCount} bài học</b>
              </span>
              <svg viewBox="0 0 15 15" aria-hidden="true">
                <path d="M3 7.5h9M8.5 4l3.5 3.5L8.5 11" />
              </svg>
            </button>
          ))}
        </div>
      )}

      <div className="u092-actions">
        <button
          type="button"
          onClick={onClearAll}
          className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          Xóa tất cả bộ lọc
        </button>
        {onPrimaryAction && primaryActionLabel && (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-110 cursor-pointer"
          >
            {primaryActionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
