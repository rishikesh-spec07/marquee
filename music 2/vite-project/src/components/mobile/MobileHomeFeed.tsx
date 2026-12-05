import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Play, ArrowRight, ChevronDown, Heart, Plus, Loader2, RefreshCw, Sparkles, TrendingUp, ChevronRight } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import { MarqueeWaveLogo } from '../MarqueeWaveLogo';
import { QuickAccessGrid } from '../QuickAccessGrid';
import { FALLBACK_SONGS_CATALOG, getTrackFallbackArtwork } from '../../services/musicService';
import { resolvedTracksStorage } from '../../services/resolvedTracksStorage';
import { runBackgroundResolutionPass } from '../../services/youtubeResolver';
import type { Song } from '../../types';

export const MobileHomeFeed: React.FC = () => {
  const {
    activeTrack,
    songsCatalog,
    activeSongIndex,
    playSong,
    favoriteSongs,
    toggleSongFavorite,
    setActiveView,
    openAddToPlaylistModal,
    recentlyPlayed,
    showToast,
    loadingTrack,
    audioState,
    loadAllTimeSongs
  } = useMusicStore();

  const shelvesRef = useRef<HTMLDivElement>(null);

  // Filter out unavailable tracks from home rows (hide, don't delete from data)
  const availableCatalog = useMemo(() => {
    return songsCatalog.filter((s) => !resolvedTracksStorage.isMarkedUnavailable(s));
  }, [songsCatalog]);

  // Home hero cover: always show the user's most played song (deterministic, never random on reload)
  const featuredSong: Song | null = useMemo(() => {
    try {
      const rawCounts = localStorage.getItem('marquee_song_play_counts_v1');
      if (rawCounts) {
        const countsMap: Record<string, { count: number; seconds: number; song: Song }> = JSON.parse(rawCounts);
        const entries = Object.values(countsMap).filter((e) => e && e.song && e.song.albumArt && (e.count > 0 || e.seconds > 0));
        if (entries.length > 0) {
          entries.sort((a, b) => (b.count - a.count) || (b.seconds - a.seconds));
          return entries[0].song;
        }
      }
      const rawRecent = localStorage.getItem('recently_played');
      if (rawRecent) {
        const recent: Song[] = JSON.parse(rawRecent);
        const validRecent = Array.isArray(recent) ? recent.find((r) => r?.title && r?.albumArt) : null;
        if (validRecent) {
          return validRecent;
        }
      }
    } catch {}

    const baseList =
      availableCatalog && availableCatalog.length > 0
        ? availableCatalog
        : FALLBACK_SONGS_CATALOG.filter((s) => !resolvedTracksStorage.isMarkedUnavailable(s));
    return baseList[0] || FALLBACK_SONGS_CATALOG[0] || null;
  }, [availableCatalog, activeTrack?.id]);

  // Reliable hero artwork URL with instant fallback
  const heroArtworkUrl = useMemo(() => {
    if (!featuredSong) return '';
    if (featuredSong.albumArt) return featuredSong.albumArt;
    const ytId = featuredSong.youtubeId || (featuredSong.id?.startsWith('youtube:') ? featuredSong.id.slice(8) : null);
    if (ytId) return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    return '';
  }, [featuredSong]);

  const [isRetryingLoad, setIsRetryingLoad] = useState(false);

  const handleRetryData = async () => {
    setIsRetryingLoad(true);
    try {
      await loadAllTimeSongs();
      showToast('Loaded fresh track catalog', 'check');
    } catch {
      showToast('Failed to refresh data', 'info');
    } finally {
      setIsRetryingLoad(false);
    }
  };

  // Rich gradient palette fallback if all images fail
  const richGradient = useMemo(() => {
    if (featuredSong?.themeGradient) return featuredSong.themeGradient;
    if (featuredSong?.themeColor) {
      return `radial-gradient(circle at 50% 35%, ${featuredSong.themeColor}aa 0%, #1e1b4b 60%, #0c0d12 100%)`;
    }
    return 'radial-gradient(circle at 50% 35%, #7c3aed99 0%, #1e1b4b 60%, #0c0d12 100%)';
  }, [featuredSong?.themeGradient, featuredSong?.themeColor]);

  // Organize shelves data from verified available catalog
  const trendingSongs = useMemo(() => {
    return [...availableCatalog].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0)).slice(0, 10);
  }, [availableCatalog]);

  const newReleases = useMemo(() => {
    return [...availableCatalog].slice(6, 16);
  }, [availableCatalog]);

  const topHindi = useMemo(() => {
    const list = availableCatalog.filter(
      (s) => s.language?.toLowerCase() === 'hindi' || s.genre?.toLowerCase() === 'bollywood'
    );
    return list.length > 0 ? list : availableCatalog.slice(0, 8);
  }, [availableCatalog]);

  const topEnglish = useMemo(() => {
    const list = availableCatalog.filter(
      (s) => s.language?.toLowerCase() === 'english' || s.genre?.toLowerCase() === 'pop' || s.genre?.toLowerCase() === 'r&b'
    );
    return list.length > 0 ? list : availableCatalog.slice(4, 12);
  }, [availableCatalog]);

  const madeForYou = useMemo(() => {
    const list: Song[] = [];
    const addedIds = new Set<string>();

    const blindingLights = availableCatalog.find((s) => s.title.toLowerCase().includes('blinding lights'));
    const starboy = availableCatalog.find((s) => s.title.toLowerCase().includes('starboy'));

    if (blindingLights) {
      list.push(blindingLights);
      addedIds.add(blindingLights.canonicalTrackId || blindingLights.id);
    }
    if (starboy) {
      list.push(starboy);
      addedIds.add(starboy.canonicalTrackId || starboy.id);
    }

    for (const song of availableCatalog) {
      const id = song.canonicalTrackId || song.id;
      if (!addedIds.has(id)) {
        addedIds.add(id);
        list.push(song);
      }
    }

    return list.slice(0, 12);
  }, [availableCatalog]);

  const becauseYouPlayed = useMemo(() => {
    const lastPlayed = recentlyPlayed[0];
    if (lastPlayed) {
      const related = availableCatalog.filter(
        (s) => s.id !== lastPlayed.id && (s.artist === lastPlayed.artist || s.genre === lastPlayed.genre)
      );
      if (related.length >= 4) return related.slice(0, 8);
    }
    return availableCatalog.slice(1, 9);
  }, [availableCatalog, recentlyPlayed]);

  // Background resolution pass for the hero and first shelf
  useEffect(() => {
    if (featuredSong && trendingSongs.length > 0) {
      runBackgroundResolutionPass(featuredSong, trendingSongs);
    }
  }, [featuredSong?.id]);

  const shelves = [
    { id: 'made-for-you', title: 'Made For You', icon: 'sparkles', songs: madeForYou },
    { id: 'trending', title: 'Trending & Popular', icon: 'trending', songs: trendingSongs },
    { id: 'new-releases', title: 'New Releases', icon: 'disc', songs: newReleases },
    { id: 'top-hindi', title: 'Top Hindi', icon: 'music', songs: topHindi },
    { id: 'top-english', title: 'Top English', icon: 'globe', songs: topEnglish },
    { id: 'because-you-played', title: 'Because You Played', icon: 'play', songs: becauseYouPlayed }
  ];

  const handleScrollToShelves = () => {
    shelvesRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSeeAll = (shelfTitle: string) => {
    showToast(`Showing all tracks for ${shelfTitle}`, 'disc');
  };

  const isTrackLoading = (audioState === 'buffering' || Boolean(loadingTrack)) && activeTrack?.id === featuredSong?.id;

  return (
    <div className="w-full flex flex-col select-none overflow-x-hidden">
      {/* =========================================================================
          HERO SECTION (Mobile)
          Starts at very top behind transparent header.
          min-height: 100svh (fallbacks 100dvh, 100vh).
          Artwork on z-0, dark gradient on z-1, content on z-2.
          ========================================================================= */}
      <section
        id="mobile-hero"
        className="relative w-full flex flex-col justify-between items-center text-center px-4 shrink-0 overflow-hidden"
        style={{
          minHeight: '100svh',
          height: '100svh'
        }}
      >
        {/* =======================================================================
            LAYER 0: Artwork Cover & Palette Fallback (z-index 0)
            Never behind parent background!
            ======================================================================= */}
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          {/* 1. Rich Gradient Fallback Background (Always active underneath) */}
          <div
            className="absolute inset-0 flex items-center justify-center transition-colors duration-700"
            style={{ background: richGradient }}
          >
            {/* Faint MARQUEE waveform mark in fallback gradient */}
            <MarqueeWaveLogo isPlaying={false} height={110} />
          </div>

          {/* 2. Full-Bleed Artwork Image */}
          {heroArtworkUrl && (
            <img
              key={featuredSong?.id || heroArtworkUrl}
              src={heroArtworkUrl}
              alt={featuredSong?.title || 'Featured track artwork'}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center brightness-[0.75] transition-opacity duration-500"
              onError={(e) => {
                const target = e.currentTarget;
                const ytId = featuredSong?.youtubeId || (featuredSong?.id?.startsWith('youtube:') ? featuredSong?.id.slice(8) : null);
                if (ytId && !target.src.includes('ytimg.com')) {
                  target.src = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
                }
              }}
            />
          )}

          {/* 3. Skeleton Shimmer while initial songsCatalog data is empty */}
          {!featuredSong && (
            <div className="absolute inset-0 bg-[#12131a] animate-pulse" />
          )}
        </div>

        {/* =======================================================================
            LAYER 1: Dark Gradient Overlay (z-index 1)
            ~rgba(0,0,0,0.55) top, light in middle (rgba(0,0,0,0.25)), rgba(0,0,0,0.8) bottom
            ======================================================================= */}
        <div
          className="absolute inset-0 z-[1] pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 45%, rgba(0,0,0,0.35) 65%, rgba(0,0,0,0.82) 100%)'
          }}
        />

        {/* =======================================================================
            LAYER 2: Interactive Hero Content (z-index 2)
            Centered between header and floating bottom bars
            ======================================================================= */}
        <div className="relative z-[2] w-full h-full flex flex-col justify-between items-center text-center">
          {/* Top Spacer to offset the floating header (56px) + safe area */}
          <div
            className="w-full shrink-0"
            style={{ height: 'calc(56px + env(safe-area-inset-top, 0px) + 20px)' }}
          />

          {/* Centered Content Block */}
          {featuredSong ? (
            <div className="w-full max-w-sm flex flex-col items-center my-auto px-2">
              {/* Very large bold title (clamp 2.25rem to 3.25rem, up to 2 lines) */}
              <h1
                className="font-black text-white tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] text-center mb-2.5 leading-[1.08] line-clamp-2"
                style={{
                  fontSize: 'clamp(2.25rem, 10vw, 3.25rem)'
                }}
              >
                {featuredSong.title}
              </h1>

              {/* Meta line: Song • Artist • Album */}
              <div className="flex items-center justify-center gap-2 text-xs text-white/90 font-medium mb-3">
                <span className="font-bold text-white">Song</span>
                <span className="text-white/40">•</span>
                <span className="font-bold text-white/95 truncate max-w-[140px]">
                  {featuredSong.artist}
                </span>
                {featuredSong.album && (
                  <>
                    <span className="text-white/40">•</span>
                    <span className="text-white/80 truncate max-w-[120px]">
                      {featuredSong.album}
                    </span>
                  </>
                )}
              </div>

              {/* 2-line description */}
              <p className="text-xs text-white/80 leading-relaxed font-normal mb-6 text-center line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] px-2">
                Enjoy this amazing track by {featuredSong.artist}. Add it to your favorites and explore more music!
              </p>

              {/* Action Buttons Row: 52px tall, white-space: nowrap */}
              <div className="flex items-center justify-center gap-3 w-full">
                {/* 1. Solid WHITE "Play Now" Pill Button */}
                <button
                  id="hero-play-now-btn"
                  onClick={() => playSong(featuredSong)}
                  disabled={isTrackLoading}
                  className="h-[52px] min-h-[52px] px-8 rounded-full bg-white text-black font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-[0_8px_30px_rgba(255,255,255,0.4)] active:scale-95 transition cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: '#ffffff',
                    color: '#000000'
                  }}
                  title="Play Now"
                >
                  {isTrackLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                  ) : (
                    <Play className="w-4 h-4 fill-black text-black" />
                  )}
                  <span>Play Now</span>
                </button>

                {/* 2. Translucent Dark Glass "Details" Pill Button */}
                <button
                  onClick={() => setActiveView('categories')}
                  className="h-[52px] min-h-[52px] px-8 rounded-full bg-black/40 hover:bg-black/60 border border-white/25 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xl active:scale-95 transition backdrop-blur-md cursor-pointer whitespace-nowrap"
                  title="Details"
                >
                  <span>Details</span>
                  <ArrowRight className="w-4 h-4 text-white/90" />
                </button>
              </div>
            </div>
          ) : (
            /* Loading / Error Recovery Fallback Block */
            <div className="w-full max-w-sm flex flex-col items-center my-auto px-4 gap-3 text-center">
              <span className="text-sm font-bold text-white/80">Loading featured music...</span>
              <button
                onClick={handleRetryData}
                disabled={isRetryingLoad}
                className="px-5 py-2.5 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold flex items-center gap-2 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRetryingLoad ? 'animate-spin' : ''}`} />
                <span>Retry Connection</span>
              </button>
            </div>
          )}

          {/* Bottom Explore Titles Trigger (Above mini-player and bottom nav) */}
          <div
            className="w-full flex flex-col items-center justify-center pb-4 shrink-0"
            style={{
              marginBottom: 'calc(var(--nav-h, 60px) + var(--mini-h, 64px) + env(safe-area-inset-bottom, 0px))'
            }}
          >
            <button
              onClick={handleScrollToShelves}
              className="flex flex-col items-center gap-1 text-white/70 hover:text-white transition active:scale-95 cursor-pointer"
              title="Explore Titles"
            >
              <span className="text-[10px] uppercase font-bold tracking-widest text-white/60">
                EXPLORE TITLES
              </span>
              <ChevronDown className="w-4 h-4 animate-bounce text-amber-400" />
            </button>
          </div>
        </div>
      </section>

      {/* =========================================================================
          HORIZONTAL SCROLLING SHELVES (Mobile)
          140-160px cards, scroll-snap, 2.3 cards visible so the next one peeks in
          ========================================================================= */}
      <section
        ref={shelvesRef}
        id="shelves-section"
        className="w-full flex flex-col gap-7 pt-4 px-4 scroll-mt-28"
        style={{
          scrollPaddingTop: '110px',
          scrollMarginTop: '110px',
          paddingBottom: 'calc(var(--nav-h, 60px) + var(--mini-h, 64px) + 24px + env(safe-area-inset-bottom, 0px))'
        }}
      >
        {/* Good Day & 6-Item Quick Access Tiles */}
        <QuickAccessGrid isDesktop={false} />

        {shelves.map((shelf) => (
          <div key={shelf.id} className="w-full flex flex-col gap-3">
            {/* Shelf Title Row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {shelf.id === 'made-for-you' && <Sparkles className="w-4 h-4 text-amber-400" />}
                {shelf.id === 'trending' && <TrendingUp className="w-4 h-4 text-emerald-400" />}
                <h2 className="text-base font-extrabold text-white tracking-tight">
                  {shelf.title}
                </h2>
              </div>
              <button
                onClick={() => handleSeeAll(shelf.title)}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 active:opacity-75 transition cursor-pointer flex items-center gap-0.5"
              >
                <span>See all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Horizontal Scrolling Shelf with Scroll-Snap */}
            <div
              className="flex items-center gap-3.5 overflow-x-auto scrollbar-none snap-x snap-mandatory -mx-4 px-4 py-1"
              style={{
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                WebkitOverflowScrolling: 'touch',
                contain: 'layout'
              }}
            >
              {shelf.songs.map((song) => {
                const isFav = favoriteSongs.has(song.id);
                const isCurrent = activeTrack?.id === song.id || activeTrack?.canonicalTrackId === song.canonicalTrackId;

                return (
                  <div
                    key={`${shelf.id}-${song.id}`}
                    onClick={() => playSong(song)}
                    className="snap-start shrink-0 flex flex-col gap-2 cursor-pointer active:scale-95 transition-transform"
                    style={{
                      width: 'calc((100vw - 32px - 14px) / 2.3)',
                      minWidth: '142px',
                      maxWidth: '160px'
                    }}
                  >
                    {/* 140-160px Rounded Square Card Artwork */}
                    <div
                      className={`relative aspect-square w-full rounded-2xl overflow-hidden bg-white/5 shadow-md transition-all ${
                        isCurrent
                          ? 'border-2 border-amber-500 shadow-[0_0_16px_rgba(245,158,11,0.4)]'
                          : 'border border-white/10'
                      }`}
                    >
                      <img
                        src={song.albumArt || getTrackFallbackArtwork(song.title, song.artist)}
                        alt={song.title}
                        decoding="async"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getTrackFallbackArtwork(song.title, song.artist);
                        }}
                      />

                      {/* Top Right Heart Favorite Action */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSongFavorite(song.id);
                        }}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 active:scale-90 transition z-10 cursor-pointer"
                        title={isFav ? 'Remove Favorite' : 'Save Favorite'}
                        aria-label="Favorite"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                      </button>

                      {/* Top Left Add to Playlist Action */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openAddToPlaylistModal(song);
                        }}
                        className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 active:scale-90 transition z-10 cursor-pointer"
                        title="Add to Playlist"
                        aria-label="Add to Playlist"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>

                      {/* Playing Indicator Overlay */}
                      {isCurrent && (
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none">
                          <Play className="w-6 h-6 fill-amber-400 text-amber-400" />
                        </div>
                      )}
                    </div>

                    {/* Title & Artist Lines with Ellipsis */}
                    <div className="flex flex-col min-w-0 px-0.5">
                      <span className="text-xs font-bold text-white truncate leading-tight">
                        {song.title}
                      </span>
                      <span className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
                        {song.artist}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
