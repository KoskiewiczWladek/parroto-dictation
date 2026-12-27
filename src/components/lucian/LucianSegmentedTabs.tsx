// Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import './lucian-039.css';

export interface LucianTabOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface LucianSegmentedTabsProps<T extends string> {
  options: ReadonlyArray<LucianTabOption<T>>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function LucianSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className = '',
}: LucianSegmentedTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mountedRef = useRef(false);

  const movePill = useCallback(
    (animate: boolean) => {
      const pill = pillRef.current;
      const idx = Math.max(
        0,
        options.findIndex((o) => o.id === value)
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
    [options, value]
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
    const enabledIndices = options
      .map((opt, i) => (opt.disabled ? -1 : i))
      .filter((i) => i >= 0);
    if (enabledIndices.length === 0) return;
    const pos = enabledIndices.indexOf(index);
    let targetIdx: number | null = null;

    if (e.key === 'ArrowRight') {
      targetIdx = enabledIndices[(pos + 1) % enabledIndices.length];
    } else if (e.key === 'ArrowLeft') {
      targetIdx = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (e.key === 'Home') {
      targetIdx = enabledIndices[0];
    } else if (e.key === 'End') {
      targetIdx = enabledIndices[enabledIndices.length - 1];
    }

    if (targetIdx !== null) {
      e.preventDefault();
      onChange(options[targetIdx].id);
      tabRefs.current[targetIdx]?.focus();
    }
  };

  return (
    <div className={`ux u039 ${size === 'sm' ? 'u039--sm' : ''} ${className}`.trim()}>
      <div
        ref={listRef}
        className="u039-tabs"
        role="tablist"
        aria-label={ariaLabel}
      >
        <span ref={pillRef} className="u039-pill" aria-hidden="true" />
        {options.map((opt, idx) => {
          const selected = value === opt.id;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              className="u039-tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              disabled={opt.disabled}
              onClick={() => onChange(opt.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
