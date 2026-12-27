// Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { FeedbackCategory } from '../../lib/discordFeedback';
import './lucian-feedback.css';

export interface FeedbackCategoryTabsProps {
  value: FeedbackCategory;
  onChange: (cat: FeedbackCategory) => void;
  disabled?: boolean;
}

const CATEGORIES: ReadonlyArray<{ id: FeedbackCategory; label: string }> = [
  { id: 'bug', label: 'Báo lỗi' },
  { id: 'feature', label: 'Tính năng mới' },
  { id: 'other', label: 'Khác' },
];

export function FeedbackCategoryTabs({
  value,
  onChange,
  disabled = false,
}: FeedbackCategoryTabsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mountedRef = useRef(false);

  const movePill = useCallback(
    (animate: boolean) => {
      const pill = pillRef.current;
      const idx = Math.max(
        0,
        CATEGORIES.findIndex((c) => c.id === value)
      );
      const activeTab = tabRefs.current[idx];
      if (!pill || !activeTab) return;

      if (!animate) pill.style.transition = 'none';
      pill.style.setProperty('--x', `${activeTab.offsetLeft}px`);
      pill.style.setProperty('--w', `${activeTab.offsetWidth}px`);
      if (!animate) {
        void pill.offsetWidth;
        pill.style.transition = '';
      }
    },
    [value]
  );

  useLayoutEffect(() => {
    movePill(mountedRef.current);
    mountedRef.current = true;
  }, [movePill]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const handleResize = () => movePill(false);
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      observer.observe(list);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [movePill]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (disabled) return;
    let nextIndex: number | null = null;

    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % CATEGORIES.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + CATEGORIES.length) % CATEGORIES.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = CATEGORIES.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const target = CATEGORIES[nextIndex];
      onChange(target.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className="ux u039">
      <div
        ref={listRef}
        className="u039-tabs"
        role="tablist"
        aria-label="Loại góp ý"
      >
        <span ref={pillRef} className="u039-pill" aria-hidden="true" />
        {CATEGORIES.map((cat, idx) => {
          const selected = value === cat.id;
          return (
            <button
              key={cat.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              className="u039-tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(cat.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {cat.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
