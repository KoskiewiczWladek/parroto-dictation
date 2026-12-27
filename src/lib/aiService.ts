import { storage } from '../storage';
import type {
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
  const model = settings.aiModel.trim() || 'gemini-2.5-flash';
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

export async function lookupWordInContext(
  word: string,
  sentence: string
): Promise<WordLookupResult> {
  const cleanWord = word.trim();
  const cacheKey = `ai_word_${cleanWord.toLowerCase()}_${hashText(sentence)}`;
  const cached = storage.getCache<WordLookupResult>(cacheKey);
  if (cached) return cached;

  const prompt = `Explain the English word "${cleanWord}" in the context of this sentence: "${sentence}".
Respond strictly in JSON with this exact schema:
{
  "word": "${cleanWord}",
  "ipa": "/.../",
  "pos": "noun | verb | adjective | adverb | preposition | ...",
  "meaningVi": "Nghĩa tiếng Việt ngắn gọn trong ngữ cảnh này",
  "contextExplanation": "Giải thích ngắn gọn cách dùng từ này trong câu trên bằng tiếng Việt",
  "examples": ["Example sentence 1", "Example sentence 2"]
}`;

  const raw = await callAiPrompt(prompt);
  try {
    const parsed = JSON.parse(stripJsonFences(raw)) as Partial<WordLookupResult>;
    const result: WordLookupResult = {
      word: parsed.word || cleanWord,
      ipa: parsed.ipa || '',
      pos: parsed.pos || '',
      meaningVi: parsed.meaningVi || 'Không có nghĩa.',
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
