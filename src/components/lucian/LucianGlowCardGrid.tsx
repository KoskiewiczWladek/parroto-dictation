// Lucian UX/UI Prompt #228 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#228
import { useEffect, useRef, type ReactNode } from 'react';
import './lucian-228.css';

export interface LucianGlowCardGridProps {
  children: ReactNode;
  className?: string;
}

export function LucianGlowCardGrid({
  children,
  className = '',
}: LucianGlowCardGridProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let p = { x: -500, y: -500 };
    let o = 0;
    let oT = 0;
    let raf = 0;
    let last = 0;
    let alive = true;

    const apply = () => {
      const rb = root.getBoundingClientRect();
      const k = root.offsetWidth / (rb.width || 1);
      const cards = root.querySelectorAll<HTMLElement>('.u228-c');
      cards.forEach((el) => {
        const r = el.getBoundingClientRect();
        const lx = p.x - (r.left - rb.left) * k;
        const ly = p.y - (r.top - rb.top) * k;
        el.style.setProperty('--cx', `${lx.toFixed(1)}px`);
        el.style.setProperty('--cy', `${ly.toFixed(1)}px`);
        el.style.setProperty('--o', o.toFixed(3));
        const inner = el.firstElementChild as HTMLElement | null;
        if (inner) {
          inner.style.setProperty('--cx', `${(lx - 1.5).toFixed(1)}px`);
          inner.style.setProperty('--cy', `${(ly - 1.5).toFixed(1)}px`);
        }
      });
    };

    const frame = (now: number) => {
      raf = 0;
      if (!alive || !root.isConnected) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      o += (oT - o) * (rm ? 1 : Math.min(1, dt * (oT ? 8 : 2.5)));
      apply();
      if (Math.abs(oT - o) > 0.005) {
        raf = window.requestAnimationFrame(frame);
      }
    };

    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = window.requestAnimationFrame(frame);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const b = root.getBoundingClientRect();
      const k = root.offsetWidth / (b.width || 1);
      p = { x: (e.clientX - b.left) * k, y: (e.clientY - b.top) * k };
      oT = 1;
      apply();
      kick();
    };

    const onLeave = () => {
      oT = 0;
      kick();
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    apply();

    return () => {
      alive = false;
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={rootRef} className={`ux u228-gd ${className}`.trim()}>
      {children}
    </div>
  );
}

export interface LucianGlowCardProps {
  children: ReactNode;
  className?: string;
}

export function LucianGlowCard({
  children,
  className = '',
}: LucianGlowCardProps) {
  return (
    <article className={`u228-c group ${className}`.trim()}>
      <div className="u228-in">{children}</div>
    </article>
  );
}
