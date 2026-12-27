export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type DictationMode = 'easy' | 'normal' | 'hard';

export type MediaSourceType = 'youtube' | 'local-audio' | 'local-video';

export type AiProvider = 'claude' | 'gemini' | 'openai';

export type ThemeMode = 'dark' | 'light';

export interface Segment {
  id: string;
  index: number;
  startTime: number;
  endTime: number;
  text: string;
  translationVi?: string;
}

export interface Lesson {
  id: string;
  title: string;
  topic: string;
  cefrLevel: CefrLevel;
  sourceType: MediaSourceType;
  youtubeId?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  durationSeconds: number;
  segments: Segment[];
  isCustom?: boolean;
  createdAt: string;
}

export interface SentenceProgress {
  segmentId: string;
  completed: boolean;
  score: number;
  userInput: string;
  revealedWordIndices: number[];
  attempts: number;
  note?: string;
  updatedAt: string;
}

export interface LessonProgress {
  lessonId: string;
  sentences: Record<string, SentenceProgress>;
  lastSegmentIndex: number;
  completedCount: number;
  totalCount: number;
  completionPercent: number;
  averageScore: number;
  updatedAt: string;
}

export interface VocabFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface VocabItem {
  id: string;
  word: string;
  ipa?: string;
  pos?: string;
  meaningVi: string;
  otherMeanings?: string[];
  contextExplanation?: string;
  examples?: string[];
  sourceLessonId?: string;
  sourceLessonTitle?: string;
  sourceSentence?: string;
  folderId?: string;
  createdAt: string;
}

export type ShortcutAction =
  | 'playPause'
  | 'replaySentence'
  | 'prevSentence'
  | 'nextSentence'
  | 'checkSentence';

export type ShortcutMap = Record<ShortcutAction, string>;

export interface AppSettings {
  theme: ThemeMode;
  aiProvider: AiProvider;
  apiKey: string;
  aiModel: string;
  autoNext: boolean;
  soundEffects: boolean;
  defaultMode: DictationMode;
  shortcuts: ShortcutMap;
}

export interface WordLookupResult {
  word: string;
  ipa: string;
  pos: string;
  meaningVi: string;
  otherMeanings: string[];
  contextExplanation: string;
  examples: string[];
}

export interface SentenceExplanationResult {
  translationVi: string;
  grammarNotes: string[];
  keyVocabulary: Array<{ word: string; meaningVi: string }>;
}

/**
 * StorageRepository abstraction designed to be swappable from localStorage
 * to a remote backend (e.g. Supabase or Firebase) in the future.
 */
export interface StorageRepository {
  // Lessons
  getLessons(): Lesson[];
  getLessonById(id: string): Lesson | undefined;
  saveLesson(lesson: Lesson): Lesson;
  deleteLesson(id: string): void;

  // Progress & Notes
  getAllProgress(): Record<string, LessonProgress>;
  getLessonProgress(lessonId: string): LessonProgress | undefined;
  saveSentenceProgress(
    lessonId: string,
    segmentId: string,
    totalSegments: number,
    update: Partial<Omit<SentenceProgress, 'segmentId' | 'updatedAt'>>
  ): LessonProgress;
  saveSentenceNote(
    lessonId: string,
    segmentId: string,
    totalSegments: number,
    note: string
  ): LessonProgress;
  setLastSegmentIndex(
    lessonId: string,
    totalSegments: number,
    index: number
  ): LessonProgress;
  resetLessonProgress(lessonId: string): void;

  // Vocabulary
  getVocab(): VocabItem[];
  saveVocabItem(item: Omit<VocabItem, 'id' | 'createdAt'> & { id?: string }): VocabItem;
  removeVocabItem(idOrWord: string): void;
  isWordSaved(word: string): boolean;

  // Vocabulary Folders
  getVocabFolders(): VocabFolder[];
  createVocabFolder(name: string): VocabFolder;
  renameVocabFolder(folderId: string, newName: string): VocabFolder | undefined;
  deleteVocabFolder(folderId: string): void;
  moveVocabItemsToFolder(ids: string[], folderId?: string): VocabItem[];

  // Settings & Shortcuts
  getSettings(): AppSettings;
  saveSettings(partial: Partial<AppSettings>): AppSettings;
  resetShortcuts(): AppSettings;

  // Generic cache (for AI lookups, TTS URLs, etc.)
  getCache<T>(key: string): T | null;
  setCache<T>(key: string, value: T): void;
}
