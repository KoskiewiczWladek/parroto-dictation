// Lucian UX/UI Prompt #093 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#093
import { useEffect, useRef } from 'react';
import './lucian-093.css';

export interface LucianCelebrationBannerProps {
  open: boolean;
  lessonTitle: string;
  totalSegments: number;
  onDismiss: () => void;
  onBackHome: () => void;
}

const CONFETTI_COLORS = ['#22C3A6', '#10B981', '#FFB547', '#F4C96B', '#FF6B8B', '#3D8BFF'];

export function LucianCelebrationBanner({
  open,
  lessonTitle,
  totalSegments,
  onDismiss,
  onBackHome,
}: LucianCelebrationBannerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    const cv = canvasRef.current;
    if (!cv) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;

    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const ps = Array.from({ length: 90 }, (_, i) => {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const v = 380 + Math.random() * 440;
      return {
        x: W / 2 + (Math.random() - 0.5) * 60,
        y: H * 0.48,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 14,
        w: 5 + Math.random() * 5,
        h: 8 + Math.random() * 6,
        col: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        t: 0,
        life: 1.7 + Math.random() * 0.9,
      };
    });

    let raf = 0;
    let last = performance.now();
    let alive = true;

    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      let count = 0;
      for (const p of ps) {
        p.t += dt;
        if (p.t > p.life || p.y > H + 24) continue;
        count++;
        p.vy += 900 * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.min(1, (p.life - p.t) / 0.4);
        ctx.scale(1, Math.cos(p.t * 9 + p.w));
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (count > 0) {
        raf = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, W, H);
      }
    };

    raf = window.requestAnimationFrame(frame);
    return () => {
      alive = false;
      if (raf) window.cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, W, H);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <div className="ux u093-overlay" role="dialog" aria-modal="true" aria-labelledby="u093-title">
      <canvas ref={canvasRef} className="u093-cf" aria-hidden="true" />
      <div className="u093-sheet">
        <span className="u093-bdg" aria-hidden="true">
          <svg viewBox="0 0 42 42">
            <path d="M10 22l7.5 7.5L32 14" />
          </svg>
        </span>
        <h2 id="u093-title" className="u093-wt">
          Hoàn thành xuất sắc!
        </h2>
        <p className="u093-ws">
          Bạn đã chép chính tả xong toàn bộ bài <strong>{lessonTitle}</strong>.
        </p>
        <span className="u093-st">
          <span>{totalSegments} / {totalSegments} câu hoàn thành</span>
        </span>
        <div className="u093-actions">
          <button type="button" onClick={onBackHome} className="u093-btn-primary">
            Về trang chủ
          </button>
          <button type="button" onClick={onDismiss} className="u093-btn-ghost">
            Tiếp tục xem bài
          </button>
        </div>
      </div>
    </div>
  );
}
