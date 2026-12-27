// Lucian UX/UI Prompt #013 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#013
import { useEffect, useId, useRef, useState } from 'react';
import './lucian-013.css';

export interface LucianStretchySwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  id?: string;
}

export function LucianStretchySwitch({
  checked,
  onChange,
  label,
  description,
  id,
}: LucianStretchySwitchProps) {
  const autoId = useId();
  const labelId = id ? `${id}-label` : `${autoId}-label`;
  const [stretching, setStretching] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const toggle = () => {
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!rm) {
      setStretching(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setStretching(false);
      }, 170);
    }
    onChange(!checked);
  };

  return (
    <div className="ux u013-row">
      <div
        id={labelId}
        onClick={toggle}
        className="cursor-pointer select-none"
      >
        <div className="text-sm font-medium text-[var(--text-primary)]">
          {label}
        </div>
        {description && (
          <div className="text-xs text-[var(--text-secondary)]">
            {description}
          </div>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        onClick={toggle}
        className={`u013-sw ${checked ? 'is-on' : ''} ${stretching ? 'is-stretch' : ''}`.trim()}
      >
        <span className="u013-knob" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path className="u013-x" d="M7.5 7.5l9 9M16.5 7.5l-9 9" />
            <path className="u013-v" d="M5.5 12.5l4.5 4.5 8.5-9" />
          </svg>
        </span>
      </button>
    </div>
  );
}
