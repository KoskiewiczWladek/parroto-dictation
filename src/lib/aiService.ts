import { storage } from '../storage';
import { parseTimestampToSeconds } from './subtitleParser';
import type {
  CefrLevel,
  Segment,
  SentenceExplanationResult,
  WordLookupResult,
} from '../storage/types';

export class AiServiceError extends Error {
  readonly code: 'MISSING_API_KEY' | 'API_ERROR' | 'PARSE_ERROR';

  constructor(
    code: 'MISSING_API_KEY' | 'API_ERROR' | 'PARSE_ERROR',
    message: string
  ) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
  }
}

function hashText(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

async function callAiPrompt(prompt: string): Promise<string> {
  const settings = storage.getSettings();
  const apiKey = settings.apiKey.trim();

  if (!apiKey) {
    throw new AiServiceError(
      'MISSING_API_KEY',
      'Chưa cấu hình API Key. Vui lòng vào Cài đặt để nhập Claude, Gemini hoặc OpenAI API Key.'
    );
  }

  if (settings.aiProvider === 'claude') {
    const model = settings.aiModel.trim() || 'claude-sonnet-4-20250514';
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        temperature: 0.2,
        system:
          'You are an expert English-Vietnamese language tutor. Always respond with valid JSON only, with no markdown fences or extra text.',
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new AiServiceError(
        'API_ERROR',
        `Claude API lỗi (${response.status}): ${errText.slice(0, 180)}`
      );
    }

    const data = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const content = data.content?.find((block) => block.type === 'text')?.text;
    if (!content) {
      throw new AiServiceError('API_ERROR', 'Claude không trả về nội dung.');
    }
    return content;
  }

  if (settings.aiProvider === 'openai') {
    const model = settings.aiModel.trim() || 'gpt-4o-mini';
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'You are an expert English-Vietnamese language tutor. Always respond with valid JSON only.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new AiServiceError(
        'API_ERROR',
        `OpenAI API lỗi (${response.status}): ${errText.slice(0, 180)}`
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new AiServiceError('API_ERROR', 'OpenAI không trả về nội dung.');
    }
    return content;
  }

  // Default: Gemini
  const model = settings.aiModel.trim() || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AiServiceError(
      'API_ERROR',
      `Gemini API lỗi (${response.status}): ${errText.slice(0, 180)}`
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new AiServiceError('API_ERROR', 'Gemini không trả về nội dung.');
  }
  return content;
}

export interface TranscribedSegment {
  startTime: number;
  endTime: number;
  text: string;
  translationVi: string;
}

export interface YouTubeTranscriptionResult {
  title: string;
  cefrLevel: CefrLevel;
  segments: TranscribedSegment[];
}

function parseTimeField(val: number | string | undefined, fallback: number): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.max(0, val) : fallback;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    const parsed = trimmed.includes(':')
      ? parseTimestampToSeconds(trimmed)
      : Number.parseFloat(trimmed);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
  }
  return fallback;
}

export function sanitizeTranscribedSegments(
  rawSegments: Array<
    Partial<Omit<Segment, 'startTime' | 'endTime'>> & {
      startTime?: number | string;
      endTime?: number | string;
      start?: number | string;
      end?: number | string;
    }
  >
): TranscribedSegment[] {
  const cleaned = rawSegments
    .filter((s) => typeof s.text === 'string' && s.text.trim().length > 0)
    .map((s) => {
      const startTime = parseTimeField(s.startTime ?? s.start, 0);
      const rawEnd = parseTimeField(s.endTime ?? s.end, startTime + 3);
      return {
        startTime,
        endTime: Math.max(startTime + 0.6, rawEnd),
        text: String(s.text).replace(/\s+/g, ' ').trim(),
        translationVi: typeof s.translationVi === 'string' ? s.translationVi.trim() : '',
      };
    })
    .sort((a, b) => a.startTime - b.startTime);

  // Enforce monotonic startTime
  for (let i = 1; i < cleaned.length; i++) {
    if (cleaned[i].startTime < cleaned[i - 1].startTime) {
      cleaned[i].startTime = cleaned[i - 1].startTime;
    }
    cleaned[i].endTime = Math.max(cleaned[i].startTime + 0.6, cleaned[i].endTime);
  }

  // Ensure minimum spoken duration without overlapping next segment
  for (let i = 0; i < cleaned.length; i++) {
    const seg = cleaned[i];
    const wordCount = seg.text.split(/\s+/).filter(Boolean).length;
    const minDuration = Math.max(1.2, wordCount * 0.28);
    let endTime = Math.max(seg.startTime + 0.6, seg.endTime);

    if (endTime - seg.startTime < minDuration) {
      const desiredEnd = seg.startTime + minDuration;
      if (i < cleaned.length - 1) {
        const nextStart = cleaned[i + 1].startTime;
        if (nextStart > endTime) {
          endTime = Math.min(desiredEnd, nextStart);
        }
      } else {
        endTime = Math.max(endTime, desiredEnd);
      }
    }

    seg.startTime = Number(seg.startTime.toFixed(2));
    seg.endTime = Number(Math.max(seg.startTime + 0.6, endTime).toFixed(2));
  }

  return cleaned;
}

/**
 * Uses Gemini's native YouTube URL video input to transcribe and translate a
 * video directly in the browser using the user's saved Gemini API key.
 */
export async function transcribeYouTubeWithGemini(
  youtubeId: string
): Promise<YouTubeTranscriptionResult> {
  const settings = storage.getSettings();
  const apiKey = settings.apiKey.trim();

  if (!apiKey) {
    throw new AiServiceError(
      'MISSING_API_KEY',
      'Chưa cấu hình API Key. Vui lòng vào Cài đặt để nhập Gemini API Key.'
    );
  }

  if (settings.aiProvider !== 'gemini') {
    throw new AiServiceError(
      'API_ERROR',
      'Tính năng tự lấy phụ đề từ link YouTube cần nhà cung cấp AI là Google Gemini. Vui lòng chuyển sang Gemini trong Cài đặt.'
    );
  }

  const cacheKey = `ai_yt_transcript_v2_${youtubeId}`;
  const cached = storage.getCache<YouTubeTranscriptionResult>(cacheKey);
  if (cached && cached.segments.length > 0) return cached;

  const model = settings.aiModel.trim() || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const watchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;

  const prompt = `Transcribe the spoken English in this YouTube video into accurate dictation sentences with audio-aligned timestamps and natural Vietnamese translations.
Rules:
- Return startTime and endTime as total seconds with decimals (e.g. 12.4), NOT MM:SS strings.
- Ensure endTime is AFTER the final spoken word of that sentence completely finishes, including a ~0.3s trailing margin so the ending is never cut off.
- Keep each sentence concise (5-15 words) matching one spoken breath or clause.
- Keep timestamps strictly sequential (non-decreasing startTime) and never clip the end of any sentence.
- Skip background music or sound effect tags like [music] or [applause].
Respond strictly in JSON with this exact schema:
{
  "title": "Short clean title for the video",
  "cefrLevel": "A1" | "A2" | "B1" | "B2" | "C1" | "C2",
  "segments": [
    {
      "startTime": 0.5,
      "endTime": 4.2,
      "text": "Exact English sentence spoken here.",
      "translationVi": "Bản dịch tiếng Việt tự nhiên."
    }
  ]
}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              fileData: {
                fileUri: watchUrl,
                mimeType: 'video/*',
              },
            },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AiServiceError(
      'API_ERROR',
      `Gemini API lỗi (${response.status}): ${errText.slice(0, 200)}`
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new AiServiceError('API_ERROR', 'Gemini không trả về phụ đề cho video này.');
  }

  try {
    const parsed = JSON.parse(stripJsonFences(content)) as {
      title?: string;
      cefrLevel?: string;
      segments?: Array<
        Partial<Omit<Segment, 'startTime' | 'endTime'>> & {
          startTime?: number | string;
          endTime?: number | string;
          start?: number | string;
          end?: number | string;
        }
      >;
    };

    const validLevels: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const cefrLevel: CefrLevel = validLevels.includes(parsed.cefrLevel as CefrLevel)
      ? (parsed.cefrLevel as CefrLevel)
      : 'B1';

    const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
    const segments = sanitizeTranscribedSegments(rawSegments);

    if (segments.length === 0) {
      throw new AiServiceError(
        'PARSE_ERROR',
        'Không tìm thấy câu thoại tiếng Anh nào trong video.'
      );
    }

    const result: YouTubeTranscriptionResult = {
      title: parsed.title?.trim() || `YouTube ${youtubeId}`,
      cefrLevel,
      segments,
    };
    storage.setCache(cacheKey, result);
    return result;
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    throw new AiServiceError(
      'PARSE_ERROR',
      'Không thể phân tích phụ đề JSON trả về từ Gemini.'
    );
  }
}

export async function lookupWordInContext(
  word: string,
  sentence: string
): Promise<WordLookupResult> {
  const cleanWord = word.trim();
  const cacheKey = `ai_word_v2_${cleanWord.toLowerCase()}_${hashText(sentence)}`;
  const cached = storage.getCache<WordLookupResult>(cacheKey);
  if (cached) return cached;

  const prompt = `Explain the English word "${cleanWord}" in the context of this sentence: "${sentence}".
Respond strictly in JSON with this exact schema:
{
  "word": "${cleanWord}",
  "ipa": "/.../",
  "pos": "noun | verb | adjective | adverb | preposition | ...",
  "meaningVi": "Nghĩa tiếng Việt ngắn gọn trong ngữ cảnh này",
  "otherMeanings": ["nghĩa khác 1", "nghĩa khác 2"],
  "contextExplanation": "Giải thích ngắn gọn cách dùng từ này trong câu trên bằng tiếng Việt",
  "examples": ["Example sentence 1", "Example sentence 2"]
}
For "otherMeanings", provide 2-4 concise common Vietnamese meanings of "${cleanWord}" in other contexts, excluding the primary "meaningVi" (or [] if only one meaning exists).`;

  const raw = await callAiPrompt(prompt);
  try {
    const parsed = JSON.parse(stripJsonFences(raw)) as Partial<WordLookupResult>;
    const meaningVi = (parsed.meaningVi || 'Không có nghĩa.').trim();
    const seen = new Set<string>([meaningVi.toLowerCase()]);
    const otherMeanings: string[] = [];
    if (Array.isArray(parsed.otherMeanings)) {
      for (const entry of parsed.otherMeanings) {
        if (typeof entry !== 'string') continue;
        const trimmed = entry.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        otherMeanings.push(trimmed);
        if (otherMeanings.length >= 4) break;
      }
    }

    const result: WordLookupResult = {
      word: parsed.word || cleanWord,
      ipa: parsed.ipa || '',
      pos: parsed.pos || '',
      meaningVi,
      otherMeanings,
      contextExplanation: parsed.contextExplanation || '',
      examples: Array.isArray(parsed.examples) ? parsed.examples.slice(0, 3) : [],
    };
    storage.setCache(cacheKey, result);
    return result;
  } catch {
    throw new AiServiceError('PARSE_ERROR', 'Không thể phân tích phản hồi JSON từ AI.');
  }
}

export async function explainSentence(
  sentence: string
): Promise<SentenceExplanationResult> {
  const cacheKey = `ai_sent_${hashText(sentence)}`;
  const cached = storage.getCache<SentenceExplanationResult>(cacheKey);
  if (cached) return cached;

  const prompt = `Translate and explain the grammar of this English sentence for a Vietnamese learner: "${sentence}".
Respond strictly in JSON with this exact schema:
{
  "translationVi": "Bản dịch tiếng Việt tự nhiên, chính xác",
  "grammarNotes": ["Điểm ngữ pháp 1 (bằng tiếng Việt)", "Điểm ngữ pháp 2"],
  "keyVocabulary": [{ "word": "example", "meaningVi": "ví dụ" }]
}`;

  const raw = await callAiPrompt(prompt);
  try {
    const parsed = JSON.parse(stripJsonFences(raw)) as Partial<SentenceExplanationResult>;
    const result: SentenceExplanationResult = {
      translationVi: parsed.translationVi || '',
      grammarNotes: Array.isArray(parsed.grammarNotes) ? parsed.grammarNotes : [],
      keyVocabulary: Array.isArray(parsed.keyVocabulary) ? parsed.keyVocabulary : [],
    };
    storage.setCache(cacheKey, result);
    return result;
  } catch {
    throw new AiServiceError('PARSE_ERROR', 'Không thể phân tích phản hồi JSON từ AI.');
  }
}
