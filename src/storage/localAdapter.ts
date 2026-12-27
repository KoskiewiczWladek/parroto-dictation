import { SAMPLE_LESSONS } from '../data/sampleLessons';
import type {
  AppSettings,
  Lesson,
  LessonProgress,
  SentenceProgress,
  ShortcutMap,
  StorageRepository,
  VocabFolder,
  VocabItem,
} from './types';

const KEYS = {
  LESSONS: 'parroto_lessons_v1',
  PROGRESS: 'parroto_progress_v1',
  VOCAB: 'parroto_vocab_v1',
  VOCAB_FOLDERS: 'parroto_vocab_folders_v1',
  SETTINGS: 'parroto_settings_v1',
  CACHE_PREFIX: 'parroto_cache_v1_',
} as const;

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  playPause: 'Tab',
  replaySentence: '`',
  prevSentence: 'Ctrl+ArrowLeft',
  nextSentence: 'Ctrl+ArrowRight',
  checkSentence: 'Enter',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  aiProvider: 'claude',
  apiKey: '',
  aiModel: 'claude-sonnet-4-20250514',
  autoNext: true,
  soundEffects: true,
  defaultMode: 'normal',
  shortcuts: { ...DEFAULT_SHORTCUTS },
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

function computeLessonStats(
  lessonId: string,
  sentences: Record<string, SentenceProgress>,
  totalCount: number,
  lastSegmentIndex: number
): LessonProgress {
  const entries = Object.values(sentences);
  const completedEntries = entries.filter((s) => s.completed);
  const completedCount = completedEntries.length;
  const safeTotal = Math.max(totalCount, 1);
  const completionPercent = Math.min(100, Math.round((completedCount / safeTotal) * 100));
  const averageScore =
    completedEntries.length > 0
      ? Math.round(
          completedEntries.reduce((acc, s) => acc + s.score, 0) / completedEntries.length
        )
      : 0;

  return {
    lessonId,
    sentences,
    lastSegmentIndex,
    completedCount,
    totalCount,
    completionPercent,
    averageScore,
    updatedAt: new Date().toISOString(),
  };
}

export const localStorageRepository: StorageRepository = {
  getLessons(): Lesson[] {
    const raw = localStorage.getItem(KEYS.LESSONS);
    if (raw === null) {
      safeWriteJson(KEYS.LESSONS, SAMPLE_LESSONS);
      return SAMPLE_LESSONS;
    }
    return safeReadJson<Lesson[]>(KEYS.LESSONS, SAMPLE_LESSONS);
  },

  getLessonById(id: string): Lesson | undefined {
    return this.getLessons().find((lesson) => lesson.id === id);
  },

  saveLesson(lesson: Lesson): Lesson {
    const lessons = this.getLessons();
    const index = lessons.findIndex((item) => item.id === lesson.id);
    const updated =
      index >= 0
        ? lessons.map((item) => (item.id === lesson.id ? lesson : item))
        : [lesson, ...lessons];
    safeWriteJson(KEYS.LESSONS, updated);
    return lesson;
  },

  deleteLesson(id: string): void {
    const lessons = this.getLessons().filter((lesson) => lesson.id !== id);
    safeWriteJson(KEYS.LESSONS, lessons);
    const allProgress = this.getAllProgress();
    if (allProgress[id]) {
      delete allProgress[id];
      safeWriteJson(KEYS.PROGRESS, allProgress);
    }
  },

  getAllProgress(): Record<string, LessonProgress> {
    return safeReadJson<Record<string, LessonProgress>>(KEYS.PROGRESS, {});
  },

  getLessonProgress(lessonId: string): LessonProgress | undefined {
    const all = this.getAllProgress();
    return all[lessonId];
  },

  saveSentenceProgress(
    lessonId: string,
    segmentId: string,
    totalSegments: number,
    update: Partial<Omit<SentenceProgress, 'segmentId' | 'updatedAt'>>
  ): LessonProgress {
    const all = this.getAllProgress();
    const existing = all[lessonId] ?? {
      lessonId,
      sentences: {},
      lastSegmentIndex: 0,
      completedCount: 0,
      totalCount: totalSegments,
      completionPercent: 0,
      averageScore: 0,
      updatedAt: new Date().toISOString(),
    };

    const prevSentence = existing.sentences[segmentId] ?? {
      segmentId,
      completed: false,
      score: 0,
      userInput: '',
      revealedWordIndices: [],
      attempts: 0,
      updatedAt: new Date().toISOString(),
    };

    const nextSentence: SentenceProgress = {
      ...prevSentence,
      ...update,
      segmentId,
      updatedAt: new Date().toISOString(),
    };

    const nextSentences = {
      ...existing.sentences,
      [segmentId]: nextSentence,
    };

    const nextLessonProgress = computeLessonStats(
      lessonId,
      nextSentences,
      totalSegments,
      existing.lastSegmentIndex
    );

    all[lessonId] = nextLessonProgress;
    safeWriteJson(KEYS.PROGRESS, all);
    return nextLessonProgress;
  },

  saveSentenceNote(
    lessonId: string,
    segmentId: string,
    totalSegments: number,
    note: string
  ): LessonProgress {
    return this.saveSentenceProgress(lessonId, segmentId, totalSegments, { note });
  },

  setLastSegmentIndex(
    lessonId: string,
    totalSegments: number,
    index: number
  ): LessonProgress {
    const all = this.getAllProgress();
    const existing = all[lessonId] ?? {
      lessonId,
      sentences: {},
      lastSegmentIndex: index,
      completedCount: 0,
      totalCount: totalSegments,
      completionPercent: 0,
      averageScore: 0,
      updatedAt: new Date().toISOString(),
    };

    const next = computeLessonStats(
      lessonId,
      existing.sentences,
      totalSegments,
      Math.max(0, Math.min(index, Math.max(totalSegments - 1, 0)))
    );
    all[lessonId] = next;
    safeWriteJson(KEYS.PROGRESS, all);
    return next;
  },

  resetLessonProgress(lessonId: string): void {
    const all = this.getAllProgress();
    delete all[lessonId];
    safeWriteJson(KEYS.PROGRESS, all);
  },

  getVocab(): VocabItem[] {
    return safeReadJson<VocabItem[]>(KEYS.VOCAB, []);
  },

  saveVocabItem(
    item: Omit<VocabItem, 'id' | 'createdAt'> & { id?: string }
  ): VocabItem {
    const list = this.getVocab();
    const normalized = item.word.trim().toLowerCase();
    const existingIndex = list.findIndex(
      (v) => v.id === item.id || v.word.trim().toLowerCase() === normalized
    );

    const existing = existingIndex >= 0 ? list[existingIndex] : undefined;
    const savedItem: VocabItem = {
      ...item,
      id: item.id ?? (existing ? existing.id : `vocab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
      word: item.word.trim(),
      folderId: existing ? (item.folderId === undefined ? existing.folderId : item.folderId) : item.folderId,
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
    };

    const updated =
      existingIndex >= 0
        ? list.map((v, idx) => (idx === existingIndex ? savedItem : v))
        : [savedItem, ...list];

    safeWriteJson(KEYS.VOCAB, updated);
    return savedItem;
  },

  removeVocabItem(idOrWord: string): void {
    const target = idOrWord.trim().toLowerCase();
    const updated = this.getVocab().filter(
      (v) => v.id.toLowerCase() !== target && v.word.trim().toLowerCase() !== target
    );
    safeWriteJson(KEYS.VOCAB, updated);
  },

  isWordSaved(word: string): boolean {
    const target = word.trim().toLowerCase();
    return this.getVocab().some((v) => v.word.trim().toLowerCase() === target);
  },

  getVocabFolders(): VocabFolder[] {
    return safeReadJson<VocabFolder[]>(KEYS.VOCAB_FOLDERS, []);
  },

  createVocabFolder(name: string): VocabFolder {
    const trimmed = name.trim() || 'Thư mục mới';
    const folder: VocabFolder = {
      id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      createdAt: new Date().toISOString(),
    };
    const folders = [...this.getVocabFolders(), folder];
    safeWriteJson(KEYS.VOCAB_FOLDERS, folders);
    return folder;
  },

  renameVocabFolder(folderId: string, newName: string): VocabFolder | undefined {
    const trimmed = newName.trim();
    if (!trimmed) return undefined;
    const folders = this.getVocabFolders();
    let updatedFolder: VocabFolder | undefined;
    const nextFolders = folders.map((f) => {
      if (f.id !== folderId) return f;
      updatedFolder = { ...f, name: trimmed };
      return updatedFolder;
    });
    if (!updatedFolder) return undefined;
    safeWriteJson(KEYS.VOCAB_FOLDERS, nextFolders);
    return updatedFolder;
  },

  deleteVocabFolder(folderId: string): void {
    const nextFolders = this.getVocabFolders().filter((f) => f.id !== folderId);
    safeWriteJson(KEYS.VOCAB_FOLDERS, nextFolders);

    const vocab = this.getVocab();
    const updatedVocab = vocab.map((v) =>
      v.folderId === folderId ? { ...v, folderId: undefined } : v
    );
    safeWriteJson(KEYS.VOCAB, updatedVocab);
  },

  moveVocabItemsToFolder(ids: string[], folderId?: string): VocabItem[] {
    const targetFolderId = folderId?.trim() || undefined;
    const idSet = new Set(ids);
    const updatedVocab = this.getVocab().map((v) =>
      idSet.has(v.id) ? { ...v, folderId: targetFolderId } : v
    );
    safeWriteJson(KEYS.VOCAB, updatedVocab);
    return updatedVocab;
  },

  getSettings(): AppSettings {
    const saved = safeReadJson<Partial<AppSettings>>(KEYS.SETTINGS, {});
    const aiModel =
      saved.aiModel === 'gemini-2.5-flash'
        ? 'gemini-3.5-flash-lite'
        : saved.aiModel;
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      ...(aiModel !== undefined ? { aiModel } : {}),
      shortcuts: {
        ...DEFAULT_SHORTCUTS,
        ...(saved.shortcuts ?? {}),
      },
    };
  },

  saveSettings(partial: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const next: AppSettings = {
      ...current,
      ...partial,
      shortcuts: {
        ...current.shortcuts,
        ...(partial.shortcuts ?? {}),
      },
    };
    safeWriteJson(KEYS.SETTINGS, next);
    return next;
  },

  resetShortcuts(): AppSettings {
    return this.saveSettings({ shortcuts: { ...DEFAULT_SHORTCUTS } });
  },

  getCache<T>(key: string): T | null {
    return safeReadJson<T | null>(`${KEYS.CACHE_PREFIX}${key}`, null);
  },

  setCache<T>(key: string, value: T): void {
    safeWriteJson(`${KEYS.CACHE_PREFIX}${key}`, value);
  },
};
