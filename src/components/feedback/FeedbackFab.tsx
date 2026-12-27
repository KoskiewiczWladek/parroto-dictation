// Lucian UX/UI Prompt #001 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#001
import { useEffect, useRef } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import './lucian-feedback.css';

export interface FeedbackFabProps {
  compact?: boolean;
  onClick: () => void;
}

export function FeedbackFab({ compact = false, onClick }: FeedbackFabProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const magRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const mag = magRef.current;
    const btn = btnRef.current;
    if (!root || !mag || !btn) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rm = mq.matches;

    const onMqChange = (event: MediaQueryListEvent) => {
      rm = event.matches;
      if (rm) mag.style.translate = '0px 0px';
    };

    const onMove = (e: PointerEvent) => {
      const r = btn.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const pull = rm ? 0 : Math.max(0, 1 - Math.hypot(dx, dy) / 140);
      mag.style.translate = `${(dx * 0.16 * pull).toFixed(1)}px ${(dy * 0.16 * pull).toFixed(1)}px`;
      btn.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
      btn.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
    };

    const onLeave = () => {
      mag.style.translate = '0px 0px';
    };

    mq.addEventListener('change', onMqChange);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);

    return () => {
      mq.removeEventListener('change', onMqChange);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      mag.style.translate = '0px 0px';
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="ux u001 fixed bottom-5 right-5 z-40"
      data-compact={compact ? 'true' : 'false'}
    >
      <div className="u001-blobs" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div ref={magRef} className="u001-mag">
        <div className="u001-float">
          <button
            ref={btnRef}
            className="u001-btn"
            type="button"
            aria-label="Góp ý"
            title="Góp ý"
            onClick={onClick}
          >
            <span className="u001-sheen" aria-hidden="true" />
            <span className="u001-txt">
              <MessageSquarePlus className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {!compact && <span>Góp ý</span>}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
