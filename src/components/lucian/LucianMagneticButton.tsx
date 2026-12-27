// Lucian UX/UI Prompt #002 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#002
import { useEffect, useRef, useState } from 'react';
import './lucian-002.css';

export interface LucianMagneticButtonProps {
  label: string;
  activeLabel?: string;
  onClick: () => void;
  className?: string;
}

export function LucianMagneticButton({
  label,
  activeLabel,
  onClick,
  className = '',
}: LucianMagneticButtonProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const magRef = useRef<HTMLDivElement>(null);
  const txtRef = useRef<HTMLSpanElement>(null);
  const orbRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<number | null>(null);
  const [state, setState] = useState<'idle' | 'go'>('idle');

  useEffect(() => {
    const root = rootRef.current;
    const btn = btnRef.current;
    const mag = magRef.current;
    const txt = txtRef.current;
    const orb = orbRef.current;
    if (!root || !btn || !mag || !txt || !orb) return;

    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const handleMove = (e: PointerEvent) => {
      if (rm) return;
      const r = btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const p = Math.max(0, 1 - Math.hypot(dx, dy) / 220);
      mag.style.translate = `${(dx * 0.12 * p).toFixed(1)}px ${(dy * 0.22 * p).toFixed(1)}px`;
      txt.style.translate = `${(dx * 0.05 * p).toFixed(1)}px ${(dy * 0.08 * p).toFixed(1)}px`;
      orb.style.translate = `${(dx * 0.1 * p).toFixed(1)}px ${(dy * 0.14 * p).toFixed(1)}px`;
    };

    const handleLeave = () => {
      mag.style.translate = '0px 0px';
      txt.style.translate = '0px 0px';
      orb.style.translate = '0px 0px';
    };

    root.addEventListener('pointermove', handleMove);
    root.addEventListener('pointerleave', handleLeave);

    return () => {
      root.removeEventListener('pointermove', handleMove);
      root.removeEventListener('pointerleave', handleLeave);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClick = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setState('go');
    onClick();
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timerRef.current = window.setTimeout(() => {
      setState('idle');
    }, rm ? 450 : 950);
  };

  return (
    <div
      ref={rootRef}
      className={`ux u002 ${className}`.trim()}
      data-state={state}
    >
      <span className="u002-glow" aria-hidden="true" />
      <div ref={magRef} className="u002-mag">
        <button
          ref={btnRef}
          type="button"
          className="u002-btn"
          onClick={handleClick}
        >
          <span className="u002-fill" aria-hidden="true" />
          <span ref={txtRef} className="u002-txt">
            <span>{label}</span>
            <span aria-hidden="true">{activeLabel ?? label}</span>
          </span>
          <span ref={orbRef} className="u002-orb" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M5 12h13M13 6l6 6-6 6" />
            </svg>
            <svg viewBox="0 0 24 24">
              <path d="M5 12h13M13 6l6 6-6 6" />
            </svg>
          </span>
        </button>
      </div>
    </div>
  );
}
