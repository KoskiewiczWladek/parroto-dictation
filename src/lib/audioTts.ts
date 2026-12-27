import { storage } from '../storage';

export type Accent = 'US' | 'UK';

interface CachedAudioUrls {
  us?: string;
  uk?: string;
  ipa?: string;
}

interface DictionaryPhonetic {
  text?: string;
  audio?: string;
}

interface DictionaryEntry {
  phonetic?: string;
  phonetics?: DictionaryPhonetic[];
}

function speakFallback(word: string, accent: Accent): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = accent === 'UK' ? 'en-GB' : 'en-US';
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

async function fetchDictionaryAudio(word: string): Promise<CachedAudioUrls> {
  const clean = word.toLowerCase().replace(/[^a-z'-]/g, '');
  if (!clean) return {};

  const cacheKey = `tts_dict_${clean}`;
  const cached = storage.getCache<CachedAudioUrls>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`
    );
    if (!res.ok) {
      storage.setCache(cacheKey, {});
      return {};
    }

    const entries = (await res.json()) as DictionaryEntry[];
    const phonetics = entries.flatMap((entry) => entry.phonetics ?? []);
    const usAudio = phonetics.find((p) => p.audio?.includes('-us.'))?.audio;
    const ukAudio = phonetics.find((p) => p.audio?.includes('-uk.'))?.audio;
    const anyAudio = phonetics.find((p) => Boolean(p.audio))?.audio;
    const ipa =
      entries[0]?.phonetic || phonetics.find((p) => Boolean(p.text))?.text || '';

    const result: CachedAudioUrls = {
      us: usAudio || anyAudio,
      uk: ukAudio || anyAudio,
      ipa,
    };
    storage.setCache(cacheKey, result);
    return result;
  } catch {
    return {};
  }
}

export async function getWordPhonetic(word: string): Promise<string> {
  const info = await fetchDictionaryAudio(word);
  return info.ipa ?? '';
}

export async function playWordAudio(
  word: string,
  accent: Accent = 'US'
): Promise<void> {
  const clean = word.trim();
  if (!clean) return;

  const info = await fetchDictionaryAudio(clean);
  const url = accent === 'UK' ? info.uk : info.us;

  if (url) {
    try {
      const audio = new Audio(url);
      await audio.play();
      return;
    } catch {
      // Fall back to speechSynthesis
    }
  }

  speakFallback(clean, accent);
}
