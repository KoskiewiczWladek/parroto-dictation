import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Lesson,
  LessonProgress,
  ShortcutMap,
  VocabItem,
} from './storage/types';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  const [lessons, setLessons] = useState<Lesson[]>(() => storage.getLessons());
  const [progressMap, setProgressMap] = useState<Record<string, LessonProgress>>(
    () => storage.getAllProgress()
  );
  const [vocab, setVocab] = useState<VocabItem[]>(() => storage.getVocab());
  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());
  const [settingsVersion, setSettingsVersion] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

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
                  onRemoveWord={handleRemoveVocab}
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
    </div>
  );
}
