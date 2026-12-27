import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Home,
  PlusCircle,
  Trophy,
  X,
} from 'lucide-react';

export type AppView = 'home' | 'dictation' | 'vocab';

interface SidebarProps {
  currentView: AppView;
  collapsed: boolean;
  mobileOpen: boolean;
  vocabCount: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNavigate: (view: AppView) => void;
  onOpenImport: () => void;
}

export function Sidebar({
  currentView,
  collapsed,
  mobileOpen,
  vocabCount,
  completedLessonsCount,
  totalLessonsCount,
  onToggleCollapse,
  onCloseMobile,
  onNavigate,
  onOpenImport,
}: SidebarProps) {
  const navItems: Array<{
    id: 'home' | 'vocab';
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    {
      id: 'vocab',
      label: 'Từ vựng của tôi',
      icon: BookMarked,
      badge: vocabCount,
    },
  ];

  const handleNavClick = (view: 'home' | 'vocab') => {
    onNavigate(view);
    onCloseMobile();
  };

  const handleImportClick = () => {
    onOpenImport();
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Thanh điều hướng chính"
        className={[
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] transition-all duration-200 md:static md:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          collapsed ? 'w-[72px]' : 'w-64',
        ].join(' ')}
      >
        {/* Logo & Collapse */}
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 overflow-hidden rounded-lg p-1 text-left hover:bg-[var(--bg-hover)]"
            title="Potatop"
          >
            <img
              src={`${import.meta.env.BASE_URL}potatop-logo.jpg`}
              alt="Logo Potatop"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-amber-400/40"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-base font-extrabold tracking-tight text-[var(--text-primary)]">
                  Potatop
                </div>
                <div className="truncate text-[11px] font-medium text-[var(--accent-primary)]">
                  Dictation Studio
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
            aria-label="Đóng menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1.5 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={[
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-amber-500/15 text-[var(--accent-primary)] ring-1 ring-amber-400/35'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                  collapsed ? 'justify-center px-0' : '',
                ].join(' ')}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate text-left">
                      {item.label}
                    </span>
                    {typeof item.badge === 'number' && (
                      <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}

          <div className="pt-2">
            <button
              type="button"
              onClick={handleImportClick}
              title={collapsed ? 'Thêm bài học mới' : undefined}
              className={[
                'flex w-full items-center gap-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110',
                collapsed ? 'justify-center px-0' : '',
              ].join(' ')}
            >
              <PlusCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              {!collapsed && (
                <span className="truncate">Thêm bài học mới</span>
              )}
            </button>
          </div>
        </nav>

        {/* Stats summary */}
        <div className="border-t border-[var(--border-subtle)] p-3">
          {collapsed ? (
            <div
              className="flex flex-col items-center gap-2 py-1 text-xs text-[var(--text-secondary)]"
              title={`Đã làm: ${completedLessonsCount}/${totalLessonsCount} bài · Từ vựng: ${vocabCount}`}
            >
              <div className="flex items-center gap-1 font-semibold text-emerald-400">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                <span>{completedLessonsCount}</span>
              </div>
              <div className="flex items-center gap-1 font-semibold text-[var(--accent-primary)]">
                <BookMarked className="h-4 w-4" aria-hidden="true" />
                <span>{vocabCount}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Thống kê học tập</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-[var(--bg-secondary)] px-2.5 py-2">
                  <div className="text-lg font-bold text-emerald-400">
                    {completedLessonsCount}
                    <span className="text-xs font-normal text-[var(--text-muted)]">
                      /{totalLessonsCount}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Bài đã làm
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--bg-secondary)] px-2.5 py-2">
                  <div className="text-lg font-bold text-[var(--accent-primary)]">
                    {vocabCount}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Từ đã lưu
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
