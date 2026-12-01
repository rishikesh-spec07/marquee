import React, { useState, useEffect, useRef } from 'react';
import { Search, User } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import { MarqueeWaveLogo } from '../MarqueeWaveLogo';

export const MobileHeader: React.FC = () => {
  const {
    activeView,
    setActiveView,
    viewMode,
    setViewMode,
    currentCategory,
    setCategory,
    userProfile,
    isAuthenticated,
    openAuthModal,
    openSearchModal,
    isPlayingAudio,
    appSettings
  } = useMusicStore();

  const [isScrolledPast8px, setIsScrolledPast8px] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollY = useRef(0);
  const rafId = useRef<number | null>(null);

  // Passive scroll listener + requestAnimationFrame for 60fps show/hide on scroll
  useEffect(() => {
    const handleScroll = () => {
      if (rafId.current !== null) return;

      rafId.current = requestAnimationFrame(() => {
        rafId.current = null;
        const currentY = window.scrollY || document.documentElement.scrollTop || 0;

        // Opaque threshold (~8px)
        setIsScrolledPast8px(currentY > 8);

        // Direction logic
        const diff = currentY - lastScrollY.current;
        if (currentY <= 20) {
          setIsVisible(true);
        } else if (diff > 6) {
          // Scrolling down -> hide header
          setIsVisible(false);
        } else if (diff < -6) {
          // Scrolling up -> reveal header
          setIsVisible(true);
        }

        lastScrollY.current = currentY;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', handleScroll, { capture: true });
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
    };
  }, []);

  const handleAvatarClick = () => {
    if (isAuthenticated) {
      setActiveView('profile');
    } else {
      openAuthModal();
    }
  };

  const [activeMobileTab, setActiveMobileTab] = useState('home');

  const tabs = [
    { id: 'home', label: 'Home' },
    { id: 'new', label: 'New' },
    { id: 'movies', label: 'Movies' },
    { id: 'animation', label: 'Animation' },
    { id: 'library', label: 'My Library' }
  ];

  const getIsTabActive = (tabId: string) => {
    if (tabId === 'home') {
      return activeView === 'home' && viewMode === 'music' && activeMobileTab !== 'new';
    }
    if (tabId === 'new') {
      return activeView === 'home' && viewMode === 'music' && activeMobileTab === 'new';
    }
    if (tabId === 'movies') {
      return viewMode === 'movie' && currentCategory === 'Movies';
    }
    if (tabId === 'animation') {
      return viewMode === 'movie' && currentCategory === 'Animation';
    }
    if (tabId === 'library') {
      return activeView === 'favorite-music' || activeView === 'playlist';
    }
    return false;
  };

  const handleTabClick = (tabId: string) => {
    setActiveMobileTab(tabId);
    if (tabId === 'home') {
      setActiveView('home');
      setViewMode('music');
      setCategory('Music');
      useMusicStore.getState().setActiveSubTab('grid');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tabId === 'new') {
      setActiveView('home');
      setViewMode('music');
      setCategory('Music');
      useMusicStore.getState().setActiveSubTab('grid');
      const el = document.getElementById('shelves-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    } else if (tabId === 'movies') {
      setViewMode('movie');
      setCategory('Movies');
      setActiveView('home');
    } else if (tabId === 'animation') {
      setViewMode('movie');
      setCategory('Animation');
      setActiveView('home');
    } else if (tabId === 'library') {
      setActiveView('favorite-music');
    }
  };

  return (
    <header
      id="mobile-app-header"
      className={`fixed top-0 left-0 right-0 z-40 transition-transform duration-300 ease-out select-none ${
        isVisible ? 'translate-y-0' : '-translate-y-full'
      } ${
        isScrolledPast8px
          ? 'bg-[#101014]/96 backdrop-blur-xl border-b border-white/10 shadow-lg'
          : 'bg-gradient-to-b from-black/75 via-black/30 to-transparent'
      }`}
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)'
      }}
    >
      {/* Top Header Row */}
      <div className="h-14 px-4 flex items-center justify-between gap-3 w-full">
        {/* Left: Avatar Button */}
        <button
          onClick={handleAvatarClick}
          className="w-9 h-9 rounded-full overflow-hidden border border-white/20 bg-white/10 flex items-center justify-center shrink-0 active:scale-95 transition shadow-sm"
          title={isAuthenticated ? userProfile.name : 'Sign In'}
          aria-label="Profile"
        >
          {isAuthenticated && userProfile.avatarUrl ? (
            <img
              src={userProfile.avatarUrl}
              alt={userProfile.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="w-4 h-4 text-white/80" />
          )}
        </button>

        {/* Center: Animated Logo & MARQUEE Brand Name */}
        <div
          onClick={() => {
            setActiveView('home');
            setViewMode('music');
            setCategory('Music');
          }}
          className="flex items-center gap-2 cursor-pointer active:scale-95 transition"
          title="MARQUEE Home"
        >
          <MarqueeWaveLogo
            themeColor={appSettings?.artistThemeColor || '#1DB954'}
            isPlaying={isPlayingAudio}
            height={22}
          />
          <span className="font-black text-sm tracking-widest text-white drop-shadow-md">
            MARQUEE
          </span>
        </div>

        {/* Right: Search Icon Button */}
        <button
          onClick={openSearchModal}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 border border-white/15 flex items-center justify-center text-white/90 transition shrink-0"
          title="Search"
          aria-label="Search"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* Pill Tabs Row (Horizontal Scroll with snap & hidden scrollbar) */}
      <nav
        aria-label="Mobile Navigation Tabs"
        className="px-4 pb-2.5 pt-0.5 flex items-center gap-2 overflow-x-auto scrollbar-none snap-x snap-mandatory"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {tabs.map((tab) => {
          const isActive = getIsTabActive(tab.id);
          return (
            <button
              key={tab.id}
              onClick={() => handleTabClick(tab.id)}
              className={`snap-start shrink-0 px-4 py-1.5 rounded-full text-xs font-bold transition-all duration-200 active:scale-95 whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-white text-black shadow-[0_0_16px_rgba(255,255,255,0.45)] border border-white'
                  : 'bg-white/10 text-white/70 hover:text-white border border-white/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
