// Lucian UX/UI Prompt #052 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#052
import { useEffect, useRef, type ReactNode } from 'react';
import './lucian-052.css';

export interface LucianFlipFlashcardProps {
  flipped: boolean;
  onFlippedChange: (next: boolean) => void;
  front: ReactNode;
  back: ReactNode;
  ariaLabel?: string;
}

export function LucianFlipFlashcard({
  flipped,
  onFlippedChange,
  front,
  back,
  ariaLabel,
}: LucianFlipFlashcardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    down: boolean;
    moved: boolean;
    sx: number;
    lastX: number;
    vx: number;
    startAng: number;
  }>({ down: false, moved: false, sx: 0, lastX: 0, vx: 0, startAng: 0 });
  const skipClickRef = useRef(false);

  const applyAngle = (ang: number) => {
    const root = rootRef.current;
    if (!root) return;
    root.style.setProperty('--ry', `${ang}deg`);
    root.style.setProperty(
      '--sh',
      `${(50 + Math.sin((ang * Math.PI) / 180) * 60).toFixed(1)}%`
    );
  };

  useEffect(() => {
    applyAngle(flipped ? 180 : 0);
  }, [flipped]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-flip]')) return;

    dragStateRef.current = {
      down: true,
      moved: false,
      sx: e.clientX,
      lastX: e.clientX,
      vx: 0,
      startAng: flipped ? 180 : 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.down) return;
    const dx = e.clientX - st.sx;
    if (!st.moved && Math.abs(dx) > 6) {
      st.moved = true;
      cardRef.current?.classList.add('drag');
    }
    if (!st.moved) return;
    st.vx = e.clientX - st.lastX;
    st.lastX = e.clientX;
    applyAngle(st.startAng + dx * 0.9);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.down) return;
    st.down = false;
    cardRef.current?.classList.remove('drag');
    if (!st.moved) return;

    skipClickRef.current = true;
    const cur = st.startAng + (e.clientX - st.sx) * 0.9 + st.vx * 8;
    const settled = Math.round(cur / 180) * 180;
    const nextFlipped = Math.abs(settled / 180) % 2 === 1;
    applyAngle(nextFlipped ? 180 : 0);
    if (nextFlipped !== flipped) {
      onFlippedChange(nextFlipped);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-flip]')) return;
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    onFlippedChange(!flipped);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-flip]')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFlippedChange(!flipped);
    }
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    rootRef.current?.style.setProperty('--tilt', '5deg');
  };

  const handlePointerLeave = () => {
    rootRef.current?.style.setProperty('--tilt', '0deg');
  };

  return (
    <div ref={rootRef} className="ux u052">
      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        aria-label={ariaLabel ?? (flipped ? 'Lật lại mặt trước' : 'Lật xem nghĩa')}
        className="u052-card"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        <div className="u052-f u052-front" aria-hidden={flipped}>
          <div className="u052-content">{front}</div>
        </div>
        <div className="u052-f u052-back" aria-hidden={!flipped}>
          <div className="u052-content">{back}</div>
        </div>
      </div>
    </div>
  );
}
