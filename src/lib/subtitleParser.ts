import type { Segment } from '../storage/types';

/**
 * Extracts a 11-character YouTube video ID from standard watch URLs,
 * short youtu.be links, embed/shorts URLs, or a raw ID string.
 */
export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    const vParam = url.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      return vParam;
    }

    const pathMatch = url.pathname.match(/\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/);
    if (pathMatch?.[1]) {
      return pathMatch[1];
    }
  } catch {
    const fallbackMatch = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    if (fallbackMatch?.[1]) {
      return fallbackMatch[1];
    }
  }

  return null;
}

/**
 * Parses SRT/VTT timestamp strings like "00:01:23,450" or "01:23.450" into seconds.
 */
export function parseTimestampToSeconds(ts: string): number {
  const cleaned = ts.trim().replace(',', '.').split(/\s+/)[0] ?? '';
  const parts = cleaned.split(':').map((part) => Number.parseFloat(part));
  if (parts.some((n) => Number.isNaN(n))) return 0;

  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] ?? 0;
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function cleanCueText(lines: string[]): string {
  return lines
    .join(' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]+\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseSrt(raw: string): Segment[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const segments: Segment[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const timeLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeLineIndex < 0) continue;

    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    if (!startRaw || !endRaw) continue;

    const startTime = parseTimestampToSeconds(startRaw);
    const endTime = Math.max(startTime + 0.5, parseTimestampToSeconds(endRaw));
    const text = cleanCueText(lines.slice(timeLineIndex + 1));
    if (!text) continue;

    const index = segments.length;
    segments.push({
      id: `seg-${index + 1}`,
      index,
      startTime,
      endTime,
      text,
    });
  }

  return segments;
}

export function parseVtt(raw: string): Segment[] {
  const normalized = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!normalized) return [];

  const withoutHeader = normalized.replace(/^WEBVTT[^\n]*\n(?:NOTE[\s\S]*?\n\n|STYLE[\s\S]*?\n\n|REGION[\s\S]*?\n\n)*/i, '');
  const blocks = withoutHeader.split(/\n{2,}/);
  const segments: Segment[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE') || lines[0].startsWith('REGION')) {
      continue;
    }

    const timeLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeLineIndex < 0) continue;

    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    if (!startRaw || !endRaw) continue;

    const startTime = parseTimestampToSeconds(startRaw);
    const endTime = Math.max(startTime + 0.5, parseTimestampToSeconds(endRaw));
    const text = cleanCueText(lines.slice(timeLineIndex + 1));
    if (!text) continue;

    const index = segments.length;
    segments.push({
      id: `seg-${index + 1}`,
      index,
      startTime,
      endTime,
      text,
    });
  }

  return segments;
}

interface RawJsonSubtitle {
  start?: number | string;
  end?: number | string;
  startTime?: number | string;
  endTime?: number | string;
  duration?: number | string;
  text?: string;
  translationVi?: string;
  translation?: string;
}

function toNumberSeconds(val: number | string | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    if (val.includes(':')) return parseTimestampToSeconds(val);
    const parsed = Number.parseFloat(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function parseJsonSubtitles(raw: string): Segment[] {
  const parsed = JSON.parse(raw) as unknown;
  const items: RawJsonSubtitle[] = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { segments?: unknown[] }).segments)
      ? ((parsed as { segments: RawJsonSubtitle[] }).segments)
      : [];

  const segments: Segment[] = [];
  for (const item of items) {
    if (!item || typeof item.text !== 'string') continue;
    const text = item.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const startTime = toNumberSeconds(item.startTime ?? item.start);
    const explicitEnd = item.endTime ?? item.end;
    const endTime =
      explicitEnd !== undefined
        ? Math.max(startTime + 0.5, toNumberSeconds(explicitEnd))
        : startTime + Math.max(1, toNumberSeconds(item.duration) || 4);

    const index = segments.length;
    segments.push({
      id: `seg-${index + 1}`,
      index,
      startTime,
      endTime,
      text,
      translationVi: item.translationVi ?? item.translation,
    });
  }

  return segments;
}

/**
 * Auto-detects JSON, WebVTT, or SRT subtitle content and returns Segment[].
 */
export function parseSubtitles(raw: string): Segment[] {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const jsonSegments = parseJsonSubtitles(trimmed);
      if (jsonSegments.length > 0) return jsonSegments;
    } catch {
      // Fall through to VTT/SRT
    }
  }

  if (/^WEBVTT/i.test(trimmed)) {
    return parseVtt(trimmed);
  }

  return parseSrt(trimmed);
}
