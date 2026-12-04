import React, { useEffect } from 'react';
import { useMusicStore } from './store/useMusicStore';
import { HeaderNav } from './components/HeaderNav';
import { SidebarDock } from './components/SidebarDock';
import { MusicGrid } from './components/MusicGrid';
import { BrowseCategories } from './components/BrowseCategories';
import { AudioPlayer } from './components/AudioPlayer';
import { EqualizerDrawer } from './components/EqualizerDrawer';
import { SoundtrackExplorer } from './components/SoundtrackExplorer';
const MoviesHub = React.lazy(() => import('./components/movies/MoviesHub').then((m) => ({ default: m.MoviesHub })));
const AnimationHub = React.lazy(() => import('./components/movies/AnimationHub').then((m) => ({ default: m.AnimationHub })));
import { FavoriteMusicView } from './components/FavoriteMusicView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { VideoWatchView } from './components/VideoWatchView';
import { TrackOverviewModal } from './components/TrackOverviewModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AuthModal } from './components/AuthModal';
import { SearchModal } from './components/SearchModal';
import { ToastContainer } from './components/ToastContainer';
import { IntroLogoSplash } from './components/IntroLogoSplash';
import { ConnectionAndLoadingFeedback } from './components/ConnectionAndLoadingFeedback';
import { SpotifyPlaylistView } from './components/SpotifyPlaylistView';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { MobileHeader } from './components/mobile/MobileHeader';
import { MobileHomeFeed } from './components/mobile/MobileHomeFeed';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ServerWakeBanner } from './components/ServerWakeBanner';
import { useIsMobile } from './hooks/useIsMobile';
import { RunningColorGlassBackground } from './components/RunningColorGlassBackground';

export const App: React.FC = () => {
  const isMobile = useIsMobile();
  const {
    activeTrack,
    viewMode,
    activeView,
    activeSubTab,
    activeVideo,
    loadAllTimeSongs,
    currentCategory,
    appSettings,
    isScrolled,
    setIsScrolled,
    isHeaderVisible,
    setIsHeaderVisible,
    hasPlaybackStarted,
    isPlayingAudio,
    showIntroSplash,
    setShowIntroSplash,
    initBackendSync
  } = useMusicStore();

  const isHeaderHidden =
    activeView === 'profile' ||
    activeView === 'playlist' ||
    activeView === 'favorite-music' ||
    activeView === 'settings' ||
    activeView === 'categories' ||
    activeView === 'watch' ||
    (activeView === 'home' && viewMode === 'music' && (activeSubTab === 'split' || activeSubTab === 'lyrics'));

  useEffect(() => {
    initBackendSync();
    loadAllTimeSongs();
  }, [initBackendSync, loadAllTimeSongs]);

  useEffect(() => {
    // Dynamic Artist Theme Color variable on :root
    const color = appSettings?.artistThemeColor || '#1DB954';
    document.documentElement.style.setProperty('--artist-theme-color', color);
  }, [appSettings?.artistThemeColor]);

  // Reset header visibility when changing views
  useEffect(() => {
    setIsHeaderVisible(true);
    setIsScrolled(false);
  }, [activeView, viewMode, currentCategory, setIsHeaderVisible, setIsScrolled]);

  // Smart Scroll Listener: Hides header when scrolling down, shows header in glass when scrolling up!
  useEffect(() => {
    let lastScrollTop = 0;

    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      if (!target || typeof target.scrollTop !== 'number') return;
      if (target.scrollHeight <= target.clientHeight + 10) return;

      const currentScrollTop = target.scrollTop;

      // When near the top, always show header
      if (currentScrollTop <= 35) {
        setIsHeaderVisible(true);
        setIsScrolled(false);
        lastScrollTop = currentScrollTop;
        return;
      }

      setIsScrolled(true);

      const diff = currentScrollTop - lastScrollTop;
      // Filter out micro-jitter
      if (Math.abs(diff) < 8) return;

      if (diff > 0) {
        // Scrolling DOWN -> Hide the bar
        setIsHeaderVisible(false);
      } else {
        // Scrolling UP -> Reveal the bar in glass!
        setIsHeaderVisible(true);
      }

      lastScrollTop = currentScrollTop;
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', handleScroll, { capture: true });
  }, [setIsHeaderVisible, setIsScrolled]);

  useEffect(() => {
    // Rolls-Royce inspired minimalist luxury cursor
    if (appSettings?.enableCursorFollower === false) return;

    const ring = document.getElementById('spatial-cursor-follower');
    const dot = document.getElementById('spatial-cursor-dot');

    const handleMouseMove = (e: MouseEvent) => {
      if (ring) {
        ring.style.opacity = '1';
        ring.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0px)`;
        const target = e.target as HTMLElement | null;
        const isInteractive = Boolean(
          target?.closest('a, button, [role="button"], input, select, textarea, .cursor-pointer')
        );
        ring.classList.toggle('is-hovering', isInteractive);
      }
      if (dot) {
        dot.style.opacity = '1';
        dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0px)`;
      }
    };

    const handleMouseLeave = () => {
      if (ring) ring.style.opacity = '0';
      if (dot) dot.style.opacity = '0';
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [appSettings?.enableCursorFollower]);

  return (
    <>
      <ServerWakeBanner />
      {/* =====================================================================
          MOBILE APPLICATION SHELL (Viewport < 768px)
          No left icon rail, no desktop top pill header, no rounded outer frame.
          Full width with 16px side padding and zero horizontal scroll.
          Rendered strictly when isMobile is true.
          ===================================================================== */}
      {isMobile && (
        <div id="mobile-app-shell" className="md:hidden flex flex-col w-full min-h-screen relative bg-gradient-to-br from-[#2b2f36] via-[#121418] to-[#050608] text-white overflow-x-hidden">
          {/* Subtle Ambient Running Color Aurora for Mobile Shell in Music View */}
          {viewMode === 'music' && (
            <RunningColorGlassBackground
              dominantColor={activeTrack?.themeColor || '#4f46e5'}
              accentColor={activeTrack?.themeColor || '#ec4899'}
              albumArt={activeTrack?.albumArt}
              isPlaying={isPlayingAudio}
              intensity="subtle"
              className="fixed inset-0 pointer-events-none -z-10"
            />
          )}

          {/* Top Header (hidden on full-bleed mobile 3D Playlist page) */}
          {!(activeView === 'home' && viewMode === 'music' && activeSubTab === 'split') && <MobileHeader />}

          {/* Mobile View Container */}
          <div className="w-full flex-1 flex flex-col overflow-x-hidden">
            {activeView === 'watch' ? (
              <div className="w-full pt-14 pb-[calc(var(--nav-h)+var(--mini-h)+20px)] overflow-x-hidden min-h-screen">
                <VideoWatchView />
              </div>
            ) : activeView === 'profile' ? (
              <div className="w-full max-w-full pt-28 px-4 pb-[calc(var(--nav-h)+var(--mini-h)+24px)] overflow-x-hidden min-h-screen touch-pan-y overscroll-x-none">
                <ProfileView />
              </div>
            ) : activeView === 'playlist' ? (
              <div className="w-full pt-28 px-4 pb-[calc(var(--nav-h)+var(--mini-h)+24px)] overflow-x-hidden min-h-screen">
                <SpotifyPlaylistView />
              </div>
            ) : activeView === 'settings' ? (
              <div className="w-full pt-28 px-4 pb-[calc(var(--nav-h)+var(--mini-h)+24px)] overflow-x-hidden min-h-screen">
                <SettingsView />
              </div>
            ) : activeView === 'favorite-music' ? (
              <div className="w-full pt-28 px-4 pb-[calc(var(--nav-h)+var(--mini-h)+24px)] overflow-x-hidden min-h-screen">
                <FavoriteMusicView />
              </div>
            ) : activeView === 'categories' ? (
              <div className="w-full pt-28 px-4 pb-[calc(var(--nav-h)+var(--mini-h)+24px)] overflow-x-hidden min-h-screen">
                <BrowseCategories />
              </div>
            ) : viewMode === 'movie' ? (
              <div className="w-full min-h-screen overflow-x-hidden pt-14 pb-[calc(var(--nav-h)+var(--mini-h)+24px)]">
                <React.Suspense fallback={<div className="p-8 text-white/50 text-xs text-center">Loading...</div>}>
                  {currentCategory === 'Animation' ? <AnimationHub /> : <MoviesHub />}
                </React.Suspense>
              </div>
            ) : activeSubTab === 'split' ? (
              <div className="w-full p-0 overflow-x-hidden min-h-screen flex flex-col">
                <MusicGrid />
              </div>
            ) : (
              <MobileHomeFeed />
            )}
          </div>

          {/* Floating Bottom Nav Bar */}
          <MobileBottomNav />
        </div>
      )}

      {/* =====================================================================
          DESKTOP & TABLET VISIONOS SHELL (Viewport >= 768px / 1024px+)
          Preserves exact desktop frame, sidebar dock, header nav, glass panel
          Rendered strictly when isMobile is false.
          ===================================================================== */}
      {!isMobile && (
        <div id="desktop-vision-shell" className="hidden md:flex h-screen w-screen overflow-hidden items-center justify-center p-3 lg:p-6 text-white select-none relative bg-gradient-to-br from-[#2b2f36] via-[#121418] to-[#050608]">
          {/* Subtle Ambient Grey-Silver Aurora behind the VisionOS Desktop Shell */}
          {viewMode === 'music' && (
            <RunningColorGlassBackground
              dominantColor={activeTrack?.themeColor || '#9ca3af'}
              accentColor={activeTrack?.themeColor || '#4b5563'}
              albumArt={activeTrack?.albumArt}
              isPlaying={isPlayingAudio}
              intensity="subtle"
              className="fixed inset-0 pointer-events-none -z-10"
            />
          )}

          {/* Minimalist Luxury Cursor (Rolls-Royce style) */}
          {appSettings?.enableCursorFollower !== false && (
            <>
              <div id="spatial-cursor-follower" className="spatial-cursor" />
              <div id="spatial-cursor-dot" className="spatial-cursor-dot" />
            </>
          )}

          {/* Main VisionOS Spatial Container */}
          <div className="relative flex gap-5 w-full max-w-[1560px] h-[92vh] max-h-[940px] z-10">
            {/* Floating Side Dock */}
            <SidebarDock />

            {/* Main Vision Glass Panel */}
            <main className="flex-1 glass-panel rounded-[40px] shadow-2xl flex flex-col overflow-hidden relative border border-white/20">
              {/* Floating Glass Header Bar - Only shows when scrolling up or near the top on main home feed */}
              {!isHeaderHidden && (
                <div
                  className={`absolute top-4 left-6 right-6 z-40 transition-all duration-300 ease-out transform pointer-events-none ${
                    isHeaderVisible ? 'translate-y-0 opacity-100' : '-translate-y-28 opacity-0'
                  }`}
                >
                  <div className="pointer-events-auto w-full">
                    <HeaderNav />
                  </div>
                </div>
              )}

              <div className="flex-1 h-full w-full overflow-hidden relative flex flex-col">
                {/* View Container: Watch Video vs Profile vs Settings vs Favorite Music vs Categories vs Movie Mode vs Music Mode */}
                {activeView === 'watch' ? (
                  <VideoWatchView />
                ) : activeView === 'profile' ? (
                  <ProfileView />
                ) : activeView === 'playlist' ? (
                  <SpotifyPlaylistView />
                ) : activeView === 'settings' ? (
                  <SettingsView />
                ) : activeView === 'favorite-music' ? (
                  <FavoriteMusicView />
                ) : activeView === 'categories' ? (
                  <BrowseCategories />
                ) : viewMode === 'movie' ? (
                  <div className="w-full h-full overflow-y-auto pt-20 custom-scrollbar">
                    <React.Suspense fallback={<div className="p-8 text-white/50 text-xs text-center">Loading...</div>}>
                      {currentCategory === 'Animation' ? <AnimationHub /> : <MoviesHub />}
                    </React.Suspense>
                  </div>
                ) : (
                  <MusicGrid />
                )}
              </div>
            </main>
          </div>
        </div>
      )}

      {/* Floating Bottom Audio Player */}
      {!activeVideo && activeView !== 'watch' && (hasPlaybackStarted || isPlayingAudio || activeTrack) && <AudioPlayer />}

      {/* Full Screen Immersive Now Playing & Live Lyrics Overlay */}
      <TrackOverviewModal />

      {/* Dialog Modals */}
      <EqualizerDrawer />
      <ApiKeyModal />
      <AuthModal />
      <SearchModal />
      <AddToPlaylistModal />
      <ToastContainer />
      <ConnectionAndLoadingFeedback />

      {/* 2 to 3 Sec Animated Logo Interface Popup Page */}
      {showIntroSplash && (
        <IntroLogoSplash onFinish={() => setShowIntroSplash(false)} />
      )}
    </>
  );
};
