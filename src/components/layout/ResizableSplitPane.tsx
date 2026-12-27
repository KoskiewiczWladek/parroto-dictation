import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface ResizableSplitPaneProps {
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
  hideLeft?: boolean;
  hideRight?: boolean;
  storageKey?: string;
  defaultRatios?: [number, number, number];
  minPercent?: number;
}

const DEFAULT_RATIOS: [number, number, number] = [28, 44, 28];

function loadRatios(
  storageKey: string,
  fallback: [number, number, number]
): [number, number, number] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (
      Array.isArray(parsed) &&
      parsed.length === 3 &&
      parsed.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 10)
    ) {
      const sum = parsed[0] + parsed[1] + parsed[2];
      if (sum > 0) {
        return [
          (parsed[0] / sum) * 100,
          (parsed[1] / sum) * 100,
          (parsed[2] / sum) * 100,
        ];
      }
    }
  } catch {
    // Ignore invalid stored ratios
  }
  return fallback;
}

export function ResizableSplitPane({
  left,
  center,
  right,
  hideLeft = false,
  hideRight = false,
  storageKey = 'parroto_split_ratios',
  defaultRatios = DEFAULT_RATIOS,
  minPercent = 16,
}: ResizableSplitPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ratios, setRatios] = useState<[number, number, number]>(() =>
    loadRatios(storageKey, defaultRatios)
  );
  const [draggingHandle, setDraggingHandle] = useState<'left' | 'right' | null>(
    null
  );

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(ratios));
    } catch {
      // Ignore storage quota errors
    }
  }, [ratios, storageKey]);

  useEffect(() => {
    if (!draggingHandle) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;

      const pointerPercent = ((e.clientX - rect.left) / rect.width) * 100;

      setRatios((prev) => {
        if (hideLeft && hideRight) return prev;

        // 2-column cases
        if (hideLeft && !hideRight) {
          // Handle is between center and right
          const newCenter = Math.max(
            minPercent,
            Math.min(100 - minPercent, pointerPercent)
          );
          const newRight = 100 - newCenter;
          const totalCR = prev[1] + prev[2] || 72;
          return [
            prev[0],
            (newCenter / 100) * totalCR,
            (newRight / 100) * totalCR,
          ];
        }

        if (!hideLeft && hideRight) {
          // Handle is between left and center
          const newLeft = Math.max(
            minPercent,
            Math.min(100 - minPercent, pointerPercent)
          );
          const newCenter = 100 - newLeft;
          const totalLC = prev[0] + prev[1] || 72;
          return [
            (newLeft / 100) * totalLC,
            (newCenter / 100) * totalLC,
            prev[2],
          ];
        }

        // 3-column case
        if (draggingHandle === 'left') {
          const maxLeft = 100 - prev[2] - minPercent;
          const newLeft = Math.max(minPercent, Math.min(maxLeft, pointerPercent));
          const newCenter = 100 - newLeft - prev[2];
          return [newLeft, newCenter, prev[2]];
        } else {
          const minRightStart = prev[0] + minPercent;
          const maxRightStart = 100 - minPercent;
          const clamped = Math.max(
            minRightStart,
            Math.min(maxRightStart, pointerPercent)
          );
          const newCenter = clamped - prev[0];
          const newRight = 100 - clamped;
          return [prev[0], newCenter, newRight];
        }
      });
    };

    const handlePointerUp = () => {
      setDraggingHandle(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [draggingHandle, hideLeft, hideRight, minPercent]);

  const handleKeyboardResize = (
    handle: 'left' | 'right',
    delta: number
  ) => {
    setRatios((prev) => {
      if (handle === 'left' && !hideLeft) {
        const maxLeft = hideRight ? 100 - minPercent : 100 - prev[2] - minPercent;
        const nextLeft = Math.max(minPercent, Math.min(maxLeft, prev[0] + delta));
        const diff = nextLeft - prev[0];
        return [nextLeft, Math.max(minPercent, prev[1] - diff), prev[2]];
      }
      if (handle === 'right' && !hideRight) {
        const maxRight = hideLeft ? 100 - minPercent : 100 - prev[0] - minPercent;
        const nextRight = Math.max(minPercent, Math.min(maxRight, prev[2] - delta));
        const diff = prev[2] - nextRight;
        return [prev[0], Math.max(minPercent, prev[1] + diff), nextRight];
      }
      return prev;
    });
  };

  // Compute normalized widths for visible columns on desktop
  const visibleLeft = hideLeft ? 0 : ratios[0];
  const visibleCenter = ratios[1];
  const visibleRight = hideRight ? 0 : ratios[2];
  const visibleTotal = visibleLeft + visibleCenter + visibleRight || 100;

  const leftPct = (visibleLeft / visibleTotal) * 100;
  const centerPct = (visibleCenter / visibleTotal) * 100;
  const rightPct = (visibleRight / visibleTotal) * 100;

  return (
    <div
      ref={containerRef}
      className={`flex flex-col lg:flex-row h-full min-h-0 w-full overflow-y-auto lg:overflow-hidden ${
        draggingHandle ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {!hideLeft && (
        <section
          aria-label="Media player panel"
          style={{ flexBasis: `${leftPct}%` }}
          className="w-full lg:w-auto lg:shrink-0 lg:grow-0 min-w-0 lg:h-full lg:overflow-y-auto border-b lg:border-b-0 border-[var(--border-subtle)]"
        >
          {left}
        </section>
      )}

      {!hideLeft && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Điều chỉnh độ rộng khung Media"
          tabIndex={0}
          onPointerDown={() => setDraggingHandle('left')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handleKeyboardResize('left', -2);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleKeyboardResize('left', 2);
            }
          }}
          className={`hidden lg:flex w-1.5 shrink-0 items-center justify-center cursor-col-resize transition-colors hover:bg-[var(--accent-primary)]/40 ${
            draggingHandle === 'left'
              ? 'bg-[var(--accent-primary)]/60'
              : 'bg-[var(--border-subtle)]'
          }`}
        >
          <div className="h-8 w-0.5 rounded-full bg-[var(--text-muted)]/60" />
        </div>
      )}

      <section
        aria-label="Dictation workspace panel"
        style={{ flexBasis: `${centerPct}%` }}
        className="w-full lg:w-auto lg:flex-1 min-w-0 lg:h-full lg:overflow-y-auto"
      >
        {center}
      </section>

      {!hideRight && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Điều chỉnh độ rộng khung Bản chép"
          tabIndex={0}
          onPointerDown={() => setDraggingHandle('right')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handleKeyboardResize('right', -2);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleKeyboardResize('right', 2);
            }
          }}
          className={`hidden lg:flex w-1.5 shrink-0 items-center justify-center cursor-col-resize transition-colors hover:bg-[var(--accent-primary)]/40 ${
            draggingHandle === 'right'
              ? 'bg-[var(--accent-primary)]/60'
              : 'bg-[var(--border-subtle)]'
          }`}
        >
          <div className="h-8 w-0.5 rounded-full bg-[var(--text-muted)]/60" />
        </div>
      )}

      {!hideRight && (
        <section
          aria-label="Transcript panel"
          style={{ flexBasis: `${rightPct}%` }}
          className="w-full lg:w-auto lg:shrink-0 lg:grow-0 min-w-0 lg:h-full lg:overflow-y-auto border-t lg:border-t-0 border-[var(--border-subtle)]"
        >
          {right}
        </section>
      )}
    </div>
  );
}
