import React from 'react';
import { Home, LayoutGrid, Bookmark, Search, Layers } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';

export const MobileBottomNav: React.FC = () => {
  const {
    activeView,
    setActiveView,
    viewMode,
    setViewMode,
    setCategory,
    activeSubTab,
    setActiveSubTab,
    openSearchModal,
    showSearchModal,
    showFullPlayerModal
  } = useMusicStore();

  if (showFullPlayerModal) return null;

  const isHomeActive =
    activeView === 'home' &&
    viewMode === 'music' &&
    activeSubTab !== 'split' &&
    activeSubTab !== 'lyrics';

  const isCategoriesActive = activeView === 'categories';
  const isLibraryActive = activeView === 'favorite-music' || activeView === 'playlist';
  const isPlaylist3DActive = activeView === 'home' && viewMode === 'music' && activeSubTab === 'split';
  const isSearchActive = showSearchModal;

  const handleHome = () => {
    setActiveView('home');
    setViewMode('music');
    setCategory('Music');
    setActiveSubTab('grid');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaylist3D = () => {
    setActiveView('home');
    setViewMode('music');
    setCategory('Music');
    setActiveSubTab('split');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCategories = () => {
    setActiveView('categories');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLibrary = () => {
    setActiveView('favorite-music');
  };

  const handleSearch = () => {
    openSearchModal();
  };

  return (
    <nav
      id="mobile-bottom-nav"
      aria-label="Mobile navigation bar"
      className="fixed left-4 right-4 z-48 rounded-[28px] bg-[#101116]/95 backdrop-blur-2xl border border-white/10 shadow-[0_15px_40px_rgba(0,0,0,0.85)] flex items-center justify-around px-3 select-none box-border"
      style={{
        bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))',
        height: 'var(--nav-h, 60px)'
      }}
    >
      {/* 1. Home Tab */}
      <button
        onClick={handleHome}
        className={`w-12 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
          isHomeActive
            ? 'bg-white/15 text-white shadow-inner border border-white/15'
            : 'text-white/50 hover:text-white'
        }`}
        aria-label="Home"
        title="Home"
      >
        <Home className="w-5 h-5" />
      </button>

      {/* 2. Browse Categories Tab */}
      <button
        onClick={handleCategories}
        className={`w-12 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
          isCategoriesActive
            ? 'bg-white/15 text-white shadow-inner border border-white/15'
            : 'text-white/50 hover:text-white'
        }`}
        aria-label="Browse Categories"
        title="Browse Categories"
      >
        <LayoutGrid className="w-5 h-5" />
      </button>

      {/* 3. 3D Playlist Tab */}
      <button
        onClick={handlePlaylist3D}
        className={`w-12 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
          isPlaylist3DActive
            ? 'bg-white/15 text-white shadow-inner border border-white/15'
            : 'text-white/50 hover:text-white'
        }`}
        aria-label="3D Playlist"
        title="3D Playlist"
      >
        <Layers className="w-5 h-5" />
      </button>

      {/* 4. Library Tab */}
      <button
        onClick={handleLibrary}
        className={`w-12 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
          isLibraryActive
            ? 'bg-white/15 text-white shadow-inner border border-white/15'
            : 'text-white/50 hover:text-white'
        }`}
        aria-label="My Library"
        title="My Library"
      >
        <Bookmark className="w-5 h-5" />
      </button>

      {/* 4. Search Tab */}
      <button
        onClick={handleSearch}
        className={`w-12 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
          isSearchActive
            ? 'bg-white/15 text-white shadow-inner border border-white/15'
            : 'text-white/50 hover:text-white'
        }`}
        aria-label="Search"
        title="Search"
      >
        <Search className="w-5 h-5" />
      </button>
    </nav>
  );
};
