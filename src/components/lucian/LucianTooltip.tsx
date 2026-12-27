// Lucian UX/UI Prompt #437 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#437
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './lucian-437.css';

export interface LucianTooltipProps {
  label: string;
  shortcut?: string;
  children: ReactNode;
}

export function LucianTooltip({ label, shortcut, children }: LucianTooltipProps) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const tipId = useId();

  const positionTip = () => {
    const wrap = wrapRef.current;
    const tip = tipRef.current;
    if (!wrap || !tip) return;
    const r = wrap.getBoundingClientRect();
    const tw = tip.offsetWidth || 80;
    const th = tip.offsetHeight || 30;
    const cx = r.left + r.width / 2;
    const x = Math.max(8, Math.min(window.innerWidth - 8 - tw, cx - tw / 2));
    const y = Math.max(8, r.top - th - 8);
    tip.style.setProperty('--x', `${x.toFixed(1)}px`);
    tip.style.setProperty('--y', `${y.toFixed(1)}px`);
    tip.style.setProperty('--ax', `${Math.max(10, Math.min(tw - 10, cx - x)).toFixed(1)}px`);
  };

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (visible) {
      positionTip();
    }
  }, [visible, label, shortcut]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const show = () => {
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      positionTip();
      setVisible(true);
    }, 180);
  };

  const hide = () => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, 60);
  };

  const keys = shortcut ? shortcut.split('+').map((k) => k.trim()).filter(Boolean) : [];

  return (
    <span
      ref={wrapRef}
      className="ux u437-wrap"
      aria-describedby={visible ? tipId : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'touch') show();
      }}
      onPointerLeave={hide}
      onFocus={() => show()}
      onBlur={hide}
      onPointerDown={() => {
        clearTimers();
        setVisible(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && visible) {
          clearTimers();
          setVisible(false);
        }
      }}
    >
      {children}
      <div
        ref={tipRef}
        id={tipId}
        role="tooltip"
        aria-hidden={!visible}
        className={`u437-tip ${visible ? 'is-on is-glide' : ''}`.trim()}
      >
        <div className="u437-in">
          <span>{label}</span>
          {keys.length > 0 && (
            <kbd>
              {keys.map((k, idx) => (
                <span key={idx}>{k}</span>
              ))}
            </kbd>
          )}
          <i className="u437-ar" aria-hidden="true" />
        </div>
      </div>
    </span>
  );
}
