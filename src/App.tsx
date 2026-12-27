import { useCallback, useEffect, useMemo, useState } from 'react';
import { FeedbackWidget } from './components/feedback/FeedbackWidget';
import { Sidebar, type AppView } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { ImportLessonModal } from './components/modals/ImportLessonModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { DictationPage } from './pages/DictationPage';
import { HomePage } from './pages/HomePage';
import { VocabularyPage } from './pages/VocabularyPage';
import { storage } from './storage';
import type {
  AppSettings,
  CefrLevel,
  Lesson,
  LessonProgress,
  Segment,
  ShortcutMap,
  VocabFolder,
  VocabItem,
} from './storage/types';

function decodeImportPayload(hash: string): Lesson | null {
  if (!hash.startsWith('#import=')) return null;
  try {
    const raw = hash.slice('#import='.length);
    if (!raw) return null;
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const jsonText = new TextDecoder().decode(bytes);
    const data = JSON.parse(jsonText) as {
      t?: string;
      y?: string;
      c?: string;
      topic?: string;
      d?: number;
      s?: Array<[number, number, string]>;
    };

    if (!data.y || !Array.isArray(data.s) || data.s.length === 0) {
      return null;
    }

    const validLevels: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const cefrLevel: CefrLevel = validLevels.includes(data.c as CefrLevel)
      ? (data.c as CefrLevel)
      : 'B1';

    const segments: Segment[] = data.s
      .filter(
        (row) =>
          Array.isArray(row) &&
          typeof row[0] === 'number' &&
          typeof row[1] === 'number' &&
          typeof row[2] === 'string' &&
          row[2].trim().length > 0
      )
      .map((row, idx) => ({
        id: `seg-${idx + 1}`,
        index: idx,
        startTime: Math.max(0, Number(row[0].toFixed(2))),
        endTime: Math.max(row[0] + 0.5, Number(row[1].toFixed(2))),
        text: row[2].trim(),
      }));

    if (segments.length === 0) return null;

    const lastEnd = segments[segments.length - 1].endTime;
    const durationSeconds = Math.max(
      Math.round(data.d ?? 0),
      Math.ceil(lastEnd)
    );

    return {
      id: `yt-${data.y}-${Date.now()}`,
      title: (data.t || `YouTube ${data.y}`).trim(),
      topic: (data.topic || 'YouTube').trim(),
      cefrLevel,
      sourceType: 'youtube',
      youtubeId: data.y,
      durationSeconds,
      segments,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  const [lessons, setLessons] = useState<Lesson[]>(() => storage.getLessons());
  const [progressMap, setProgressMap] = useState<Record<string, LessonProgress>>(
    () => storage.getAllProgress()
  );
  const [vocab, setVocab] = useState<VocabItem[]>(() => storage.getVocab());
  const [vocabFolders, setVocabFolders] = useState<VocabFolder[]>(() =>
    storage.getVocabFolders()
  );
  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());
  const [settingsVersion, setSettingsVersion] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Handle lesson import from Chrome Extension via #import=<base64url>
  useEffect(() => {
    const applyHashImport = () => {
      const lesson = decodeImportPayload(window.location.hash);
      if (!lesson) return;
      storage.saveLesson(lesson);
      setLessons(storage.getLessons());
      setActiveLessonId(lesson.id);
      setView('dictation');
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    };

    applyHashImport();
    window.addEventListener('hashchange', applyHashImport);
    return () => window.removeEventListener('hashchange', applyHashImport);
  }, []);

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.add('light');
      root.setAttribute('data-theme', 'light');
    } else {
      root.classList.remove('light');
      root.setAttribute('data-theme', 'dark');
    }
  }, [settings.theme]);

  const refreshProgress = useCallback(() => {
    setProgressMap(storage.getAllProgress());
  }, []);

  const refreshVocab = useCallback(() => {
    setVocab(storage.getVocab());
  }, []);

  const completedLessonsCount = useMemo(
    () =>
      lessons.filter((l) => (progressMap[l.id]?.completedCount ?? 0) > 0).length,
    [lessons, progressMap]
  );

  const activeLesson = useMemo(
    () => lessons.find((l) => l.id === activeLessonId) ?? null,
    [lessons, activeLessonId]
  );

  const handleOpenLesson = useCallback((lessonId: string) => {
    setActiveLessonId(lessonId);
    setView('dictation');
  }, []);

  const handleDeleteLesson = useCallback(
    (lessonId: string) => {
      storage.deleteLesson(lessonId);
      setLessons(storage.getLessons());
      setProgressMap(storage.getAllProgress());
      if (activeLessonId === lessonId) {
        setActiveLessonId(null);
        setView('home');
      }
    },
    [activeLessonId]
  );

  const handleCreatedLesson = useCallback((lesson: Lesson) => {
    setLessons(storage.getLessons());
    setActiveLessonId(lesson.id);
    setView('dictation');
  }, []);

  const handleRemoveVocab = useCallback((idOrWord: string) => {
    storage.removeVocabItem(idOrWord);
    setVocab(storage.getVocab());
  }, []);

  const handleRemoveVocabMany = useCallback((ids: string[]) => {
    for (const id of ids) {
      storage.removeVocabItem(id);
    }
    setVocab(storage.getVocab());
  }, []);

  const handleCreateVocabFolder = useCallback((name: string) => {
    storage.createVocabFolder(name);
    setVocabFolders(storage.getVocabFolders());
  }, []);

  const handleRenameVocabFolder = useCallback(
    (folderId: string, newName: string) => {
      storage.renameVocabFolder(folderId, newName);
      setVocabFolders(storage.getVocabFolders());
    },
    []
  );

  const handleDeleteVocabFolder = useCallback((folderId: string) => {
    storage.deleteVocabFolder(folderId);
    setVocabFolders(storage.getVocabFolders());
    setVocab(storage.getVocab());
  }, []);

  const handleMoveVocabItems = useCallback(
    (ids: string[], folderId?: string) => {
      storage.moveVocabItemsToFolder(ids, folderId);
      setVocab(storage.getVocab());
    },
    []
  );

  const handleUpdateLesson = useCallback((updated: Lesson) => {
    storage.saveLesson(updated);
    setLessons(storage.getLessons());
  }, []);

  const handleSaveSettings = useCallback((partial: Partial<AppSettings>) => {
    const next = storage.saveSettings(partial);
    setSettings(next);
    setSettingsVersion((v) => v + 1);
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    handleSaveSettings({ theme: nextTheme });
  }, [settings.theme, handleSaveSettings]);

  const handleSaveShortcuts = useCallback((shortcuts: ShortcutMap) => {
    const next = storage.saveSettings({ shortcuts });
    setSettings(next);
    setSettingsVersion((v) => v + 1);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {view === 'dictation' && activeLesson ? (
        <DictationPage
          key={activeLesson.id}
          lesson={activeLesson}
          onBack={() => {
            refreshProgress();
            refreshVocab();
            setView('home');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onProgressChange={refreshProgress}
          onVocabChange={refreshVocab}
          onUpdateLesson={handleUpdateLesson}
          settingsVersion={settingsVersion}
        />
      ) : (
        <div className="flex h-screen overflow-hidden">
          <Sidebar
            currentView={view}
            collapsed={sidebarCollapsed}
            mobileOpen={mobileSidebarOpen}
            vocabCount={vocab.length}
            completedLessonsCount={completedLessonsCount}
            totalLessonsCount={lessons.length}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onCloseMobile={() => setMobileSidebarOpen(false)}
            onNavigate={(nextView) => setView(nextView)}
            onOpenImport={() => setImportOpen(true)}
          />

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <Topbar
              currentView={view}
              theme={settings.theme}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onToggleTheme={handleToggleTheme}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              onOpenMobileMenu={() => setMobileSidebarOpen(true)}
              onNavigateHome={() => setView('home')}
            />

            <main className="flex-1 overflow-y-auto">
              {view === 'vocab' ? (
                <VocabularyPage
                  items={vocab}
                  folders={vocabFolders}
                  onRemoveWord={handleRemoveVocab}
                  onRemoveWords={handleRemoveVocabMany}
                  onCreateFolder={handleCreateVocabFolder}
                  onRenameFolder={handleRenameVocabFolder}
                  onDeleteFolder={handleDeleteVocabFolder}
                  onMoveWords={handleMoveVocabItems}
                  onOpenLesson={handleOpenLesson}
                  onGoHome={() => setView('home')}
                />
              ) : (
                <HomePage
                  lessons={lessons}
                  progressMap={progressMap}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  onSelectLesson={handleOpenLesson}
                  onDeleteLesson={handleDeleteLesson}
                  onOpenImport={() => setImportOpen(true)}
                />
              )}
            </main>
          </div>
        </div>
      )}

      {/* Native <dialog> Modals */}
      <ImportLessonModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onCreated={handleCreatedLesson}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        shortcuts={settings.shortcuts}
        onClose={() => setShortcutsOpen(false)}
        onSave={handleSaveShortcuts}
      />

      <FeedbackWidget compact={view === 'dictation'} />
    </div>
  );
}
