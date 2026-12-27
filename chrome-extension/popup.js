const DEFAULT_APP_URL = 'https://koskiewiczwladek.github.io/parroto-dictation/';
const STORAGE_KEY_URL = 'parroto_ext_app_url';

const statusBox = document.getElementById('status-box');
const editorEl = document.getElementById('editor');
const titleInput = document.getElementById('video-title');
const trackSelect = document.getElementById('track-select');
const cefrSelect = document.getElementById('cefr-select');
const appUrlInput = document.getElementById('app-url');
const previewBox = document.getElementById('preview-box');
const segmentCountEl = document.getElementById('segment-count');
const videoDurationEl = document.getElementById('video-duration');
const previewSampleEl = document.getElementById('preview-sample');
const sendBtn = document.getElementById('send-btn');
const copySrtBtn = document.getElementById('copy-srt-btn');

let currentVideo = null;
let currentSegments = [];

function setStatus(message, kind = '') {
  statusBox.textContent = message;
  statusBox.className = `status-box ${kind}`.trim();
}

function extractVideoId(urlStr) {
  try {
    const url = new URL(urlStr);
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed') && parts[1]) {
        return parts[1];
      }
    }
  } catch {
    // Ignore invalid URL
  }
  return null;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function formatSrtTime(sec) {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function segmentsToSrt(segments) {
  return segments
    .map(
      (seg, i) =>
        `${i + 1}\n${formatSrtTime(seg[0])} --> ${formatSrtTime(seg[1])}\n${seg[2]}`
    )
    .join('\n\n');
}

function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function cleanText(text) {
  return text
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseJson3Captions(data) {
  const events = Array.isArray(data?.events) ? data.events : [];
  const raw = [];

  for (const ev of events) {
    if (!Array.isArray(ev.segs)) continue;
    const text = cleanText(ev.segs.map((s) => s.utf8 || '').join(''));
    if (!text) continue;
    const start = (ev.tStartMs || 0) / 1000;
    const dur = (ev.dDurationMs || 2500) / 1000;
    raw.push([start, start + Math.max(0.8, dur), text]);
  }

  // Merge tiny overlapping fragments & clamp endTime to next startTime
  const merged = [];
  for (let i = 0; i < raw.length; i++) {
    const [start, end, text] = raw[i];
    if (merged.length > 0) {
      const prev = merged[merged.length - 1];
      if (prev[2].length < 40 && !/[.!?]$/.test(prev[2]) && start - prev[0] < 6) {
        prev[1] = Math.max(prev[1], end);
        prev[2] = `${prev[2]} ${text}`.replace(/\s+/g, ' ').trim();
        continue;
      }
      if (prev[1] > start) {
        prev[1] = Math.max(prev[0] + 0.5, start - 0.05);
      }
    }
    merged.push([
      Number(start.toFixed(2)),
      Number(end.toFixed(2)),
      text,
    ]);
  }

  return merged;
}

/**
 * Executed in YouTube page MAIN world to extract caption tracks reliably.
 */
async function extractCaptionTracksFromPage(videoId) {
  let title = '';
  let durationSeconds = 0;
  let tracks = [];

  const playerResp = window.ytInitialPlayerResponse;
  if (playerResp?.videoDetails?.videoId === videoId) {
    title = playerResp.videoDetails.title || '';
    durationSeconds = Number(playerResp.videoDetails.lengthSeconds || 0);
    tracks =
      playerResp.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  }

  // Fallback for YouTube SPA navigation where ytInitialPlayerResponse is stale
  if (!tracks.length) {
    const resp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
    const html = await resp.text();
    const match = html.match(/"captionTracks":(\[.*?\])/);
    if (match && match[1]) {
      try {
        tracks = JSON.parse(match[1]);
      } catch {
        tracks = [];
      }
    }
    if (!title) {
      title = document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim();
    }
    if (!durationSeconds) {
      const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
      if (lenMatch) durationSeconds = Number(lenMatch[1]);
    }
  }

  return {
    title: title || document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim(),
    durationSeconds,
    tracks: tracks.map((t) => ({
      baseUrl: t.baseUrl,
      languageCode: t.languageCode || '',
      kind: t.kind || '',
      name:
        t.name?.simpleText ||
        (Array.isArray(t.name?.runs) ? t.name.runs.map((r) => r.text).join('') : '') ||
        t.languageCode ||
        'Unknown',
    })),
  };
}

async function loadTrackSegments(tabId, baseUrl) {
  const sep = baseUrl.includes('?') ? '&' : '?';
  const jsonUrl = `${baseUrl}${sep}fmt=json3`;

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    },
    args: [jsonUrl],
  });

  return parseJson3Captions(result);
}

async function init() {
  const saved = await chrome.storage.local.get(STORAGE_KEY_URL);
  appUrlInput.value = saved[STORAGE_KEY_URL] || DEFAULT_APP_URL;

  appUrlInput.addEventListener('change', async () => {
    const val = appUrlInput.value.trim() || DEFAULT_APP_URL;
    await chrome.storage.local.set({ [STORAGE_KEY_URL]: val });
  });

  let activeTab;
  try {
    [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (err) {
    setStatus(`Không đọc được tab hiện tại: ${err.message}`, 'err');
    return;
  }

  const videoId = activeTab?.url ? extractVideoId(activeTab.url) : null;
  if (!videoId || !activeTab.id) {
    setStatus('Hãy mở một video YouTube (youtube.com/watch?v=...) trước rồi bấm lại icon extension.', 'err');
    return;
  }

  setStatus('Đang tìm phụ đề trong video YouTube...');

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      world: 'MAIN',
      func: extractCaptionTracksFromPage,
      args: [videoId],
    });

    if (!result || !result.tracks || result.tracks.length === 0) {
      setStatus('Video này không có phụ đề (CC) để trích xuất.', 'err');
      return;
    }

    currentVideo = {
      videoId,
      tabId: activeTab.id,
      durationSeconds: result.durationSeconds || 0,
      tracks: result.tracks,
    };

    titleInput.value = result.title || `YouTube ${videoId}`;
    trackSelect.innerHTML = '';

    // Sort: manual English first, auto English next, then others
    const sorted = [...result.tracks].sort((a, b) => {
      const score = (t) => {
        const isEn = t.languageCode.startsWith('en');
        const isAuto = t.kind === 'asr';
        if (isEn && !isAuto) return 0;
        if (isEn && isAuto) return 1;
        return 2;
      };
      return score(a) - score(b);
    });

    sorted.forEach((track, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const tag = track.kind === 'asr' ? ' (tự động)' : '';
      opt.textContent = `${track.name}${tag}`;
      trackSelect.appendChild(opt);
    });

    currentVideo.tracks = sorted;
    editorEl.classList.remove('hidden');

    const handleSelectTrack = async () => {
      const selected = currentVideo.tracks[Number(trackSelect.value)];
      if (!selected) return;
      sendBtn.disabled = true;
      copySrtBtn.disabled = true;
      setStatus('Đang tải nội dung phụ đề...');
      try {
        currentSegments = await loadTrackSegments(currentVideo.tabId, selected.baseUrl);
        if (currentSegments.length === 0) {
          setStatus('Phụ đề trống hoặc không đọc được.', 'err');
          previewBox.classList.add('hidden');
          return;
        }
        const dur =
          currentVideo.durationSeconds ||
          Math.ceil(currentSegments[currentSegments.length - 1][1]);
        segmentCountEl.textContent = `${currentSegments.length} câu`;
        videoDurationEl.textContent = formatTime(dur);
        previewSampleEl.textContent = currentSegments
          .slice(0, 2)
          .map((s) => s[2])
          .join(' • ');
        previewBox.classList.remove('hidden');
        sendBtn.disabled = false;
        copySrtBtn.disabled = false;
        setStatus(`Sẵn sàng! Đã lấy ${currentSegments.length} câu phụ đề.`, 'ok');
      } catch (err) {
        setStatus(`Lỗi tải phụ đề: ${err.message}`, 'err');
      }
    };

    trackSelect.addEventListener('change', handleSelectTrack);
    await handleSelectTrack();

    sendBtn.addEventListener('click', async () => {
      if (!currentVideo || currentSegments.length === 0) return;
      const baseUrl = (appUrlInput.value.trim() || DEFAULT_APP_URL).replace(/#.*$/, '');
      await chrome.storage.local.set({ [STORAGE_KEY_URL]: baseUrl });

      const payload = {
        t: titleInput.value.trim() || `YouTube ${currentVideo.videoId}`,
        y: currentVideo.videoId,
        c: cefrSelect.value,
        topic: 'YouTube',
        d: currentVideo.durationSeconds || Math.ceil(currentSegments[currentSegments.length - 1][1]),
        s: currentSegments,
      };

      const encoded = encodeBase64Url(JSON.stringify(payload));
      const targetUrl = `${baseUrl}#import=${encoded}`;
      await chrome.tabs.create({ url: targetUrl });
    });

    copySrtBtn.addEventListener('click', async () => {
      if (currentSegments.length === 0) return;
      try {
        await navigator.clipboard.writeText(segmentsToSrt(currentSegments));
        setStatus('Đã copy phụ đề dạng .SRT vào clipboard!', 'ok');
      } catch (err) {
        setStatus(`Không copy được: ${err.message}`, 'err');
      }
    });
  } catch (err) {
    setStatus(`Không thể đọc phụ đề từ trang này: ${err.message}`, 'err');
  }
}

init();
