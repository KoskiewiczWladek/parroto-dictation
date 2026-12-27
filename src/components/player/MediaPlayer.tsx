import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Headphones, Pause, Play, RotateCcw, Video } from 'lucide-react';
import { formatTime } from '../../lib/subtitleParser';
import type { Lesson, Segment } from '../../storage/types';

export interface MediaPlayerHandle {
  playSegment: (start: number, end: number) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seekTo: (seconds: number) => void;
  setPlaybackRate: (rate: number) => void;
}

export interface MediaPlayerProps {
  lesson: Lesson;
  currentSegment: Segment | null;
  playbackRate: number;
  hasStarted: boolean;
  nextSegmentStartTime?: number | null;
  autoPauseAtSegmentEnd?: boolean;
  onToggleAutoPause?: (enabled: boolean) => void;
  onAdjustSegmentTiming?: (
    segmentId: string,
    deltaStart: number,
    deltaEnd: number
  ) => void;
  onStart?: () => void;
  onReplay?: () => void;
  onTimeUpdate?: (currentTime: number) => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
}

function getEffectiveEnd(
  segEnd: number,
  nextStart?: number | null
): number {
  const padded = segEnd + 0.25;
  if (nextStart != null && nextStart > segEnd) {
    return Math.min(padded, nextStart - 0.05);
  }
  return padded;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (rate: number) => void;
  loadVideoById: (videoId: string) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    PLAYING: number;
    PAUSED: number;
    ENDED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT) {
        resolve(window.YT);
      }
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export const MediaPlayer = forwardRef<MediaPlayerHandle, MediaPlayerProps>(
  function MediaPlayer(
    {
      lesson,
      currentSegment,
      playbackRate,
      hasStarted,
      nextSegmentStartTime = null,
      autoPauseAtSegmentEnd = true,
      onToggleAutoPause,
      onAdjustSegmentTiming,
      onStart,
      onReplay,
      onTimeUpdate,
      onPlayStateChange,
    },
    ref
  ) {
    const ytHostRef = useRef<HTMLDivElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const htmlMediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(
      null
    );

    const segmentEndRef = useRef<number | null>(null);
    const currentSegmentRef = useRef<Segment | null>(currentSegment);
    const nextSegmentStartTimeRef = useRef<number | null>(nextSegmentStartTime);
    const autoPauseRef = useRef<boolean>(autoPauseAtSegmentEnd);
    const seekGraceUntilRef = useRef<number>(0);
    const pendingSegmentRef = useRef<{ start: number; end: number } | null>(
      null
    );

    const [ytReady, setYtReady] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(lesson.durationSeconds || 0);

    const isYouTube = lesson.sourceType === 'youtube' && Boolean(lesson.youtubeId);

    useEffect(() => {
      currentSegmentRef.current = currentSegment;
      segmentEndRef.current = currentSegment ? currentSegment.endTime : null;
    }, [currentSegment]);

    useEffect(() => {
      nextSegmentStartTimeRef.current = nextSegmentStartTime;
    }, [nextSegmentStartTime]);

    useEffect(() => {
      autoPauseRef.current = autoPauseAtSegmentEnd;
    }, [autoPauseAtSegmentEnd]);

    const updatePlayState = useCallback(
      (playing: boolean) => {
        setIsPlaying(playing);
        onPlayStateChange?.(playing);
      },
      [onPlayStateChange]
    );

    const applyPlaybackRate = useCallback(
      (rate: number) => {
        if (isYouTube && ytPlayerRef.current && ytReady) {
          try {
            ytPlayerRef.current.setPlaybackRate(rate);
          } catch {
            // Ignore unsupported rate errors
          }
        } else if (htmlMediaRef.current) {
          htmlMediaRef.current.playbackRate = rate;
        }
      },
      [isYouTube, ytReady]
    );

    useEffect(() => {
      applyPlaybackRate(playbackRate);
    }, [playbackRate, applyPlaybackRate]);

    const playSegmentInternal = useCallback(
      (start: number, end: number) => {
        segmentEndRef.current = end;
        seekGraceUntilRef.current = Date.now() + 1200;
        if (isYouTube) {
          const player = ytPlayerRef.current;
          if (!player || !ytReady) {
            pendingSegmentRef.current = { start, end };
            return;
          }
          player.seekTo(start, true);
          player.playVideo();
          applyPlaybackRate(playbackRate);
          updatePlayState(true);
        } else if (htmlMediaRef.current) {
          const media = htmlMediaRef.current;
          media.currentTime = start;
          media.playbackRate = playbackRate;
          void media.play().catch(() => {
            // Autoplay might be blocked until user interaction
          });
          updatePlayState(true);
        }
      },
      [isYouTube, ytReady, playbackRate, applyPlaybackRate, updatePlayState]
    );

    const playInternal = useCallback(() => {
      const seg = currentSegmentRef.current;
      if (seg) {
        if (segmentEndRef.current === null) {
          segmentEndRef.current = seg.endTime;
        }
        const activeTime = isYouTube
          ? ytPlayerRef.current?.getCurrentTime?.() ?? 0
          : htmlMediaRef.current?.currentTime ?? 0;
        const effectiveEnd = getEffectiveEnd(
          seg.endTime,
          nextSegmentStartTimeRef.current
        );
        if (
          activeTime >= effectiveEnd - 0.15 ||
          activeTime < seg.startTime - 1.5
        ) {
          playSegmentInternal(seg.startTime, seg.endTime);
          return;
        }
      }

      if (isYouTube && ytPlayerRef.current && ytReady) {
        ytPlayerRef.current.playVideo();
        updatePlayState(true);
      } else if (htmlMediaRef.current) {
        void htmlMediaRef.current.play().catch(() => {});
        updatePlayState(true);
      }
    }, [isYouTube, ytReady, updatePlayState, playSegmentInternal]);

    const pauseInternal = useCallback(() => {
      if (isYouTube && ytPlayerRef.current && ytReady) {
        ytPlayerRef.current.pauseVideo();
        updatePlayState(false);
      } else if (htmlMediaRef.current) {
        htmlMediaRef.current.pause();
        updatePlayState(false);
      }
    }, [isYouTube, ytReady, updatePlayState]);

    useImperativeHandle(
      ref,
      () => ({
        playSegment: playSegmentInternal,
        play: playInternal,
        pause: pauseInternal,
        togglePlay: () => {
          if (isPlaying) {
            pauseInternal();
          } else if (currentSegment && !hasStarted) {
            onStart?.();
          } else {
            playInternal();
          }
        },
        seekTo: (seconds: number) => {
          segmentEndRef.current = null;
          if (isYouTube && ytPlayerRef.current && ytReady) {
            ytPlayerRef.current.seekTo(seconds, true);
          } else if (htmlMediaRef.current) {
            htmlMediaRef.current.currentTime = seconds;
          }
          setCurrentTime(seconds);
        },
        setPlaybackRate: applyPlaybackRate,
      }),
      [
        playSegmentInternal,
        playInternal,
        pauseInternal,
        isPlaying,
        currentSegment,
        hasStarted,
        onStart,
        isYouTube,
        ytReady,
        applyPlaybackRate,
      ]
    );

    // Initialize YouTube IFrame Player
    useEffect(() => {
      if (!isYouTube || !lesson.youtubeId || !ytHostRef.current) return;

      let cancelled = false;
      setYtReady(false);

      const host = ytHostRef.current;
      host.innerHTML = '';
      const targetEl = document.createElement('div');
      targetEl.className = 'w-full h-full';
      host.appendChild(targetEl);

      void loadYouTubeApi()
        .then((YT) => {
          if (cancelled || !host.isConnected) return;

          const player = new YT.Player(targetEl, {
            videoId: lesson.youtubeId,
            width: '100%',
            height: '100%',
            playerVars: {
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              enablejsapi: 1,
            },
            events: {
              onReady: () => {
                if (cancelled) return;
                ytPlayerRef.current = player;
                setYtReady(true);
                const ytDur = player.getDuration?.() || 0;
                if (ytDur > 0) setDuration(ytDur);
                player.setPlaybackRate?.(playbackRate);

                if (pendingSegmentRef.current) {
                  const { start, end } = pendingSegmentRef.current;
                  pendingSegmentRef.current = null;
                  segmentEndRef.current = end;
                  seekGraceUntilRef.current = Date.now() + 1200;
                  player.seekTo(start, true);
                  player.playVideo();
                  updatePlayState(true);
                }
              },
              onStateChange: (event) => {
                if (cancelled) return;
                const playingState = YT.PlayerState?.PLAYING ?? 1;
                const pausedState = YT.PlayerState?.PAUSED ?? 2;
                const endedState = YT.PlayerState?.ENDED ?? 0;

                if (event.data === playingState) {
                  const seg = currentSegmentRef.current;
                  if (seg) {
                    if (segmentEndRef.current === null) {
                      segmentEndRef.current = seg.endTime;
                    }
                    const effectiveEnd = getEffectiveEnd(
                      seg.endTime,
                      nextSegmentStartTimeRef.current
                    );
                    const time = player.getCurrentTime?.() ?? 0;
                    if (
                      Date.now() > seekGraceUntilRef.current &&
                      (time >= effectiveEnd - 0.15 ||
                        time < seg.startTime - 1.5)
                    ) {
                      seekGraceUntilRef.current = Date.now() + 1200;
                      segmentEndRef.current = seg.endTime;
                      player.seekTo(seg.startTime, true);
                    }
                  }
                  updatePlayState(true);
                } else if (
                  event.data === pausedState ||
                  event.data === endedState
                ) {
                  updatePlayState(false);
                }
              },
            },
          });

          ytPlayerRef.current = player;
        })
        .catch(() => {
          // Ignore YouTube API load error in offline mode
        });

      return () => {
        cancelled = true;
        ytPlayerRef.current?.destroy?.();
        ytPlayerRef.current = null;
      };
    }, [isYouTube, lesson.youtubeId]);

    // Poll YouTube time & enforce segment auto-pause
    useEffect(() => {
      if (!isYouTube) return;

      const interval = window.setInterval(() => {
        const player = ytPlayerRef.current;
        if (!player || !ytReady) return;
        const time = player.getCurrentTime?.() ?? 0;
        setCurrentTime(time);
        onTimeUpdate?.(time);

        const segEnd =
          segmentEndRef.current ?? currentSegmentRef.current?.endTime ?? null;
        const segStart = currentSegmentRef.current?.startTime ?? 0;
        if (segEnd !== null) {
          const effectiveEnd = getEffectiveEnd(
            segEnd,
            nextSegmentStartTimeRef.current
          );
          if (time >= segStart - 1.0 && time < effectiveEnd - 0.25) {
            seekGraceUntilRef.current = 0;
          }
          if (
            autoPauseRef.current !== false &&
            Date.now() > seekGraceUntilRef.current &&
            time >= effectiveEnd
          ) {
            const playingState = window.YT?.PlayerState?.PLAYING ?? 1;
            if (player.getPlayerState?.() === playingState) {
              player.pauseVideo?.();
              updatePlayState(false);
            }
          }
        }
      }, 60);

      return () => window.clearInterval(interval);
    }, [isYouTube, ytReady, onTimeUpdate, updatePlayState]);

    // Enforce segment auto-pause for HTML5 media
    const handleHtmlTimeUpdate = () => {
      const media = htmlMediaRef.current;
      if (!media) return;
      const time = media.currentTime;
      setCurrentTime(time);
      onTimeUpdate?.(time);

      const segEnd =
        segmentEndRef.current ?? currentSegmentRef.current?.endTime ?? null;
      const segStart = currentSegmentRef.current?.startTime ?? 0;
      if (segEnd !== null) {
        const effectiveEnd = getEffectiveEnd(
          segEnd,
          nextSegmentStartTimeRef.current
        );
        if (time >= segStart - 1.0 && time < effectiveEnd - 0.25) {
          seekGraceUntilRef.current = 0;
        }
        if (
          autoPauseRef.current !== false &&
          Date.now() > seekGraceUntilRef.current &&
          time >= effectiveEnd &&
          !media.paused
        ) {
          media.pause();
          updatePlayState(false);
        }
      }
    };

    const handleHtmlPlay = () => {
      const media = htmlMediaRef.current;
      const seg = currentSegmentRef.current;
      if (media && seg) {
        if (segmentEndRef.current === null) {
          segmentEndRef.current = seg.endTime;
        }
        const effectiveEnd = getEffectiveEnd(
          seg.endTime,
          nextSegmentStartTimeRef.current
        );
        if (
          Date.now() > seekGraceUntilRef.current &&
          (media.currentTime >= effectiveEnd - 0.15 ||
            media.currentTime < seg.startTime - 1.5)
        ) {
          seekGraceUntilRef.current = Date.now() + 1200;
          segmentEndRef.current = seg.endTime;
          media.currentTime = seg.startTime;
        }
      }
      updatePlayState(true);
    };

    const effectiveDuration = duration || lesson.durationSeconds || 0;

    return (
      <div className="flex flex-col gap-4 p-4 h-full bg-[var(--bg-secondary)]">
        {/* Video / Audio Surface */}
        <div className="relative w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-slate-950 shadow-sm">
          {isYouTube ? (
            <div className="aspect-video w-full">
              <div ref={ytHostRef} className="w-full h-full" />
            </div>
          ) : lesson.sourceType === 'local-video' ? (
            <div className="aspect-video w-full flex items-center justify-center bg-black">
              {lesson.mediaUrl ? (
                <video
                  ref={htmlMediaRef as React.RefObject<HTMLVideoElement>}
                  src={lesson.mediaUrl}
                  controls
                  playsInline
                  onTimeUpdate={handleHtmlTimeUpdate}
                  onPlay={handleHtmlPlay}
                  onPause={() => updatePlayState(false)}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) setDuration(dur);
                  }}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-[var(--text-secondary)]">
                  <Video className="w-8 h-8 text-[var(--accent-primary)]" />
                  <p>Không tìm thấy tệp video cục bộ. Vui lòng chọn lại tệp.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 p-6 bg-gradient-to-br from-slate-900 to-slate-950">
              <div className="w-16 h-16 rounded-2xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 flex items-center justify-center text-[var(--accent-primary)]">
                <Headphones className="w-8 h-8" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-[var(--text-primary)] line-clamp-1">
                  {lesson.title}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Audio cục bộ • {formatTime(effectiveDuration)}
                </p>
              </div>
              {lesson.mediaUrl ? (
                <audio
                  ref={htmlMediaRef as React.RefObject<HTMLAudioElement>}
                  src={lesson.mediaUrl}
                  controls
                  onTimeUpdate={handleHtmlTimeUpdate}
                  onPlay={handleHtmlPlay}
                  onPause={() => updatePlayState(false)}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) setDuration(dur);
                  }}
                  className="w-full"
                />
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Chế độ luyện nghe theo transcript (không có tệp audio đính kèm).
                </p>
              )}
            </div>
          )}
        </div>

        {/* Live Timestamp & Segment Range */}
        <div className="flex items-center justify-between rounded-lg bg-[var(--bg-elevated)] px-3.5 py-2.5 border border-[var(--border-subtle)] text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                isPlaying
                  ? 'bg-[var(--accent-emerald)] animate-pulse'
                  : 'bg-[var(--text-muted)]'
              }`}
            />
            <span className="font-mono font-medium text-[var(--text-primary)]">
              {formatTime(currentTime)}
            </span>
            <span className="text-[var(--text-muted)]">/</span>
            <span className="font-mono text-[var(--text-secondary)]">
              {formatTime(effectiveDuration)}
            </span>
          </div>

          {currentSegment && (
            <div className="font-mono text-[var(--accent-primary)]">
              Câu #{currentSegment.index + 1}:{' '}
              {formatTime(currentSegment.startTime)}–
              {formatTime(currentSegment.endTime)}
            </div>
          )}
        </div>

        {/* Timing Sync Strip */}
        {currentSegment && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-elevated)]/70 px-3 py-2 border border-[var(--border-subtle)] text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="text-[var(--text-secondary)]">Đầu câu:</span>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustSegmentTiming?.(currentSegment.id, -0.5, 0)
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono cursor-pointer"
                >
                  -0.5s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustSegmentTiming?.(currentSegment.id, 0.5, 0)
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono cursor-pointer"
                >
                  +0.5s
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[var(--text-secondary)]">Cuối câu:</span>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustSegmentTiming?.(currentSegment.id, 0, -0.5)
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono cursor-pointer"
                >
                  -0.5s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustSegmentTiming?.(currentSegment.id, 0, 0.5)
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono cursor-pointer"
                >
                  +0.5s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustSegmentTiming?.(currentSegment.id, 0, 1)
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono cursor-pointer"
                >
                  +1s
                </button>
              </div>
            </div>

            <button
              type="button"
              aria-pressed={autoPauseAtSegmentEnd !== false}
              onClick={() =>
                onToggleAutoPause?.(!(autoPauseAtSegmentEnd !== false))
              }
              className={`px-2 py-0.5 rounded font-medium border transition-colors cursor-pointer ${
                autoPauseAtSegmentEnd !== false
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              Tự dừng cuối câu
            </button>
          </div>
        )}

        {/* Big Start / Pause & Replay Controls */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!hasStarted) {
                onStart?.();
              } else if (isPlaying) {
                pauseInternal();
              } else {
                playInternal();
              }
            }}
            className="min-h-11 flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-secondary)] hover:bg-[var(--accent-primary)] text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer px-2"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 shrink-0" />
                <span>Tạm dừng (Tab)</span>
              </>
            ) : !hasStarted ? (
              <>
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Bắt đầu (Tab)</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Tiếp tục (Tab)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onReplay?.()}
            className="min-h-11 flex items-center justify-center gap-2 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-strong)] font-semibold text-sm transition-colors cursor-pointer px-2"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Phát lại (`)</span>
          </button>
        </div>

        {/* Lesson Metadata Summary */}
        <div className="mt-auto rounded-xl bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] p-3.5 text-xs text-[var(--text-secondary)] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[var(--text-primary)]">
              Chủ đề: {lesson.topic}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] font-semibold">
              {lesson.cefrLevel}
            </span>
          </div>
          <p className="text-[var(--text-muted)]">
            Tốc độ phát hiện tại: <strong className="text-[var(--text-primary)]">{playbackRate}x</strong> •{' '}
            {lesson.segments.length} câu
          </p>
        </div>
      </div>
    );
  }
);
