import { Keyboard, Menu, Moon, Search, Settings, Sun, X } from 'lucide-react';
import type { ThemeMode } from '../../storage/types';
import type { AppView } from './Sidebar';

interface TopbarProps {
  currentView: AppView;
  theme: ThemeMode;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onOpenMobileMenu: () => void;
  onNavigateHome: () => void;
}

export function Topbar({
  currentView,
  theme,
  searchQuery,
  onSearchChange,
  onToggleTheme,
  onOpenSettings,
  onOpenShortcuts,
  onOpenMobileMenu,
  onNavigateHome,
}: TopbarProps) {
  const handleSearchInput = (value: string) => {
    onSearchChange(value);
    if (currentView !== 'home' && value.trim()) {
      onNavigateHome();
    }
  };

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 md:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Quick Search */}
        <div className="relative w-full max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder="Tìm bài học theo tên hoặc chủ đề..."
            aria-label="Tìm kiếm nhanh bài học"
            className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-8 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-amber-600" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Phím tắt"
          aria-label="Cấu hình phím tắt"
          className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Keyboard className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Phím tắt</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Cài đặt"
          aria-label="Mở cài đặt"
          className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Cài đặt</span>
        </button>
      </div>
    </header>
  );
}
