import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Grid, Disc, Play, Pause, Heart, Layout, Loader2, ChevronDown, ChevronLeft, ArrowRight, TrendingUp, Plus, ListPlus, Sparkles, ChevronRight, Home, ListMusic, SkipBack, SkipForward, Maximize2, Minimize2 } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { searchTracks, getTrackFallbackArtwork } from '../services/musicService';
import { QuickAccessGrid } from './QuickAccessGrid';
import { playerCore } from '../services/playerCore';
import { resolvedTracksStorage } from '../services/resolvedTracksStorage';
import { enrichPlaylistTrack } from '../services/youtubeResolver';
import type { Song } from '../types';

export const MusicGrid: React.FC = () => {
  const {
    activeTrack,
    songsCatalog,
    activeSongIndex,
    playSong,
    favoriteSongs,
    toggleSongFavorite,
    searchQuery,
    setSearchQuery,
    setCurrentTime,
    setActiveView,
    openSearchModal,
    activeSubTab,
    setActiveSubTab,
    userProfile,
    openAddToPlaylistModal,
    showToast,
    playlists,
    playPlaylist,
    isPlayingAudio,
    togglePlay,
    currentTime,
    duration
  } = useMusicStore();

  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selected3DPlaylistId, setSelected3DPlaylistId] = useState<string>('');
  const [focused3DIndex, setFocused3DIndex] = useState<number>(0);
  const [is3DFullScreen, setIs3DFullScreen] = useState<boolean>(false);
  const [hydratedCovers, setHydratedCovers] = useState<Record<string, { albumArt: string; audioUrl?: string }>>({});
  const stage3DRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);
  const mouseStartXRef = useRef<number | null>(null);
  const didDrag3DRef = useRef(false);
  const play3DTimerRef = useRef<number | null>(null);
  const wheelLockRef = useRef<number>(0);
  const [isNarrowScreen, setIsNarrowScreen] = useState<boolean>(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsNarrowScreen(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIs3DFullScreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && is3DFullScreen) {
        setIs3DFullScreen(false);
      } else if (is3DFullScreen && activeSubTab === 'split') {
        if (e.key === 'ArrowLeft') {
          setFocused3DIndex((prev) => (prev - 1 + Math.max(playlist3DSongs.length, 1)) % Math.max(playlist3DSongs.length, 1));
        } else if (e.key === 'ArrowRight') {
          setFocused3DIndex((prev) => (prev + 1) % Math.max(playlist3DSongs.length, 1));
        }
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [is3DFullScreen, activeSubTab]);

  const toggle3DFullScreen = async () => {
    if (!is3DFullScreen) {
      setIs3DFullScreen(true);
      try {
        if (stage3DRef.current?.requestFullscreen) {
          await stage3DRef.current.requestFullscreen();
        }
      } catch {}
    } else {
      setIs3DFullScreen(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {}
    }
  };
  const catalogRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to top of main song page when search query changes
  useEffect(() => {
    if (searchQuery.trim()) {
      containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [searchQuery]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchTracks(searchQuery);
      setSearchResults(results);
      setIsSearching(false);
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Filter out unavailable tracks from home catalog rows (hide, don't delete from data)
  const availableBaseCatalog = songsCatalog.filter((s) => !resolvedTracksStorage.isMarkedUnavailable(s));

  // Compute Made For You (starting with Blinding Lights & Starboy)
  const madeForYouSongs = useMemo(() => {
    const list: Song[] = [];
    const addedIds = new Set<string>();

    const blindingLights = availableBaseCatalog.find((s) => s.title.toLowerCase().includes('blinding lights'));
    const starboy = availableBaseCatalog.find((s) => s.title.toLowerCase().includes('starboy'));

    if (blindingLights) {
      list.push(blindingLights);
      addedIds.add(blindingLights.canonicalTrackId || blindingLights.id);
    }
    if (starboy) {
      list.push(starboy);
      addedIds.add(starboy.canonicalTrackId || starboy.id);
    }

    for (const song of availableBaseCatalog) {
      const id = song.canonicalTrackId || song.id;
      if (!addedIds.has(id)) {
        addedIds.add(id);
        list.push(song);
      }
    }

    return list.slice(0, 10);
  }, [availableBaseCatalog]);

  // Compute Trending & Popular
  const trendingSongsList = useMemo(() => {
    return [...availableBaseCatalog].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0)).slice(0, 10);
  }, [availableBaseCatalog]);

  // Combine local matching catalog songs with live API results
  let filteredSongs: Song[] = availableBaseCatalog;
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    const localMatches = songsCatalog.filter(
      (s) => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q) || s.album.toLowerCase().includes(q)
    );

    const existingIds = new Set(localMatches.map((s) => s.id));
    const uniqueApiResults = searchResults.filter((s: Song) => !existingIds.has(s.id));
    filteredSongs = [...localMatches, ...uniqueApiResults];
  }

  // 3D Playlist Stage data (uses selected user playlist, or falls back to Made For You if playlists are empty)
  const active3DPlaylist = useMemo(() => {
    if (!playlists || playlists.length === 0) return null;
    if (selected3DPlaylistId) {
      const found = playlists.find((p) => p.id === selected3DPlaylistId);
      if (found) return found;
    }
    return playlists.find((p) => p.songs.length > 0) || playlists[0];
  }, [playlists, selected3DPlaylistId]);

  const playlist3DSongs = useMemo(() => {
    if (active3DPlaylist && active3DPlaylist.songs.length > 0) {
      return active3DPlaylist.songs.map((item) => {
        const enriched = enrichPlaylistTrack(item, songsCatalog);
        const key = `${enriched.title}::${enriched.artist}`.toLowerCase().trim();
        const hydrated = hydratedCovers[key];
        const hasRealArt =
          enriched.albumArt &&
          !enriched.albumArt.includes('images.unsplash.com/photo-1511671782779') &&
          !enriched.albumArt.startsWith('data:image/svg+xml');
        return {
          ...enriched,
          albumArt: hasRealArt ? enriched.albumArt : hydrated?.albumArt || enriched.albumArt,
          audioUrl: enriched.audioUrl || hydrated?.audioUrl || ''
        };
      });
    }
    return [];
  }, [active3DPlaylist, songsCatalog, hydratedCovers]);

  useEffect(() => {
    if (activeSubTab !== 'split' || playlist3DSongs.length === 0) return;
    let cancelled = false;
    const missing = playlist3DSongs.filter((s) => {
      const key = `${s.title}::${s.artist}`.toLowerCase().trim();
      if (hydratedCovers[key]) return false;
      const art = s.albumArt || '';
      return !art || art.includes('images.unsplash.com/photo-1511671782779') || art.startsWith('data:image/svg+xml');
    });
    if (missing.length === 0) return;

    (async () => {
      for (const s of missing) {
        if (cancelled) break;
        const key = `${s.title}::${s.artist}`.toLowerCase().trim();
        try {
          const term = `${s.title} ${s.artist}`.trim();
          const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=3`);
          if (res.ok) {
            const data = await res.json();
            const first = Array.isArray(data?.results) ? data.results.find((r: any) => r.artworkUrl100) : null;
            if (first?.artworkUrl100 && !cancelled) {
              const coverUrl = String(first.artworkUrl100).replace('100x100bb', '600x600bb');
              setHydratedCovers((prev) => ({
                ...prev,
                [key]: { albumArt: coverUrl, audioUrl: first.previewUrl || '' }
              }));
              continue;
            }
          }
          const results = await searchTracks(term);
          const normTitle = s.title.toLowerCase().replace(/[^a-z0-9]/g, '');
          const best = results.find((r) => {
            const rt = (r.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return r.albumArt && normTitle && (rt.includes(normTitle) || normTitle.includes(rt));
          });
          if (best && !cancelled) {
            setHydratedCovers((prev) => ({
              ...prev,
              [key]: { albumArt: best.albumArt, audioUrl: best.audioUrl }
            }));
          }
        } catch {}
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeSubTab, playlist3DSongs]);

  useEffect(() => {
    if (focused3DIndex >= playlist3DSongs.length) {
      setFocused3DIndex(0);
    }
  }, [playlist3DSongs.length, focused3DIndex]);

  // Sync 3D cover focus when the user changes the song from the playbar
  useEffect(() => {
    if (activeSubTab !== 'split' || !activeTrack || playlist3DSongs.length === 0) return;
    const activeId = (activeTrack.canonicalTrackId || activeTrack.id || '').toLowerCase();
    const activeTitle = (activeTrack.title || '').toLowerCase().trim();
    const matchIdx = playlist3DSongs.findIndex((s) => {
      const sId = (s.canonicalTrackId || s.id || '').toLowerCase();
      return (activeId && sId === activeId) || (activeTitle && (s.title || '').toLowerCase().trim() === activeTitle);
    });
    if (matchIdx >= 0 && matchIdx !== focused3DIndex) {
      setFocused3DIndex(matchIdx);
    }
  }, [activeSubTab, activeTrack?.id, activeTrack?.canonicalTrackId, activeTrack?.title, playlist3DSongs]);

  const handlePlayCard = (song: Song) => {
    playSong(song);
  };

  // Home hero cover: always show the user's most played song (deterministic, never random on reload)
  const heroBannerSong = useMemo(() => {
    const enrichFromCatalog = (candidate: Song): Song => {
      const match = filteredSongs.find(
        (s) =>
          (candidate.canonicalTrackId && s.canonicalTrackId === candidate.canonicalTrackId) ||
          s.id === candidate.id ||
          (candidate.title && s.title.toLowerCase() === candidate.title.toLowerCase())
      );
      if (!match) return candidate;
      return {
        ...candidate,
        albumArt: match.albumArt || candidate.albumArt,
        youtubeId: match.youtubeId || candidate.youtubeId
      };
    };

    try {
      const rawCounts = localStorage.getItem('marquee_song_play_counts_v1');
      if (rawCounts) {
        const countsMap: Record<string, { count: number; seconds: number; song: Song }> = JSON.parse(rawCounts);
        const entries = Object.values(countsMap).filter((e) => e && e.song && (e.count > 0 || e.seconds > 0));
        if (entries.length > 0) {
          entries.sort((a, b) => (b.count - a.count) || (b.seconds - a.seconds));
          return enrichFromCatalog(entries[0].song);
        }
      }
      const rawRecent = localStorage.getItem('recently_played');
      if (rawRecent) {
        const recent: Song[] = JSON.parse(rawRecent);
        if (Array.isArray(recent) && recent.length > 0 && recent[0]?.title) {
          return enrichFromCatalog(recent[0]);
        }
      }
    } catch {}

    return filteredSongs[0] || null;
  }, [filteredSongs, activeTrack?.id]);

  const activePreview = heroBannerSong || activeTrack || null;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop;
    if (scrollTop > 50 && !useMusicStore.getState().isScrolled) {
      useMusicStore.setState({ isScrolled: true });
    } else if (scrollTop <= 50 && useMusicStore.getState().isScrolled) {
      useMusicStore.setState({ isScrolled: false });
    }
  };

  return (
    <div ref={containerRef} onScroll={handleScroll} className="flex-1 h-full overflow-y-auto relative custom-scrollbar scroll-smooth">
      {/* PAGE 1: FULL SCREEN CINEMATIC HERO COVER (only shown on normal browse, hidden during search) */}
      {activePreview && activeSubTab === 'grid' && !searchQuery.trim() && (
        <section
          style={{ minHeight: 'calc(min(92vh, 940px))', height: 'calc(min(92vh, 940px))' }}
          className="relative w-full flex flex-col justify-between items-center text-center px-6 pt-[108px] pb-6 md:px-16 select-none shrink-0"
        >
          {/* Hero Ambient Cover Backdrop stretched across 100% of Page 1 */}
          <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
            <img
              key={activePreview.id}
              src={activePreview.albumArt || getTrackFallbackArtwork(activePreview.title, activePreview.artist)}
              alt={activePreview.title || ''}
              decoding="async"
              onError={(e) => {
                const target = e.currentTarget;
                const ytId = activePreview.youtubeId || (activePreview.id?.startsWith('youtube:') ? activePreview.id.slice(8) : null);
                if (ytId && !target.src.includes('ytimg.com')) {
                  target.src = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
                  return;
                }
                target.onerror = null;
                target.src = getTrackFallbackArtwork(activePreview.title, activePreview.artist);
              }}
              className="w-full h-full object-cover object-center brightness-[0.6] transition-all duration-700 animate-in fade-in scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d12] via-black/25 to-black/85" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-transparent to-black/85" />
          </div>

          {/* Invisible spacer to balance vertical flex centering */}
          <div className="relative z-10 w-full h-2" />

          {/* Centered Hero Content */}
          <div className="relative z-10 max-w-4xl flex flex-col items-center my-auto animate-in fade-in duration-300">
            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-white tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] text-center mb-3 leading-tight">
              {activePreview.title}
            </h1>

            <div className="flex items-center justify-center gap-3 text-sm md:text-base text-white/90 font-medium mb-3">
              <span className="font-semibold text-white/95">Song</span>
              <span className="text-white/40">•</span>
              <span className="flex items-center gap-1.5 font-bold text-white">
                {activePreview.artist}
              </span>
              <span className="text-white/40">•</span>
              <span className="flex items-center gap-1.5 text-white/80">
                {activePreview.album}
              </span>
            </div>

            <p className="max-w-2xl text-center text-xs sm:text-sm md:text-base text-white/85 leading-relaxed font-normal mb-6 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] line-clamp-3 md:line-clamp-4">
              Enjoy this amazing track by {activePreview.artist}. Add it to your favorites and explore more music!
            </p>

            <div className="flex items-center justify-center gap-4">
              <button
                onClick={() => handlePlayCard(activePreview)}
                className="px-8 py-3 rounded-xl bg-white text-black font-extrabold text-sm md:text-base flex items-center gap-2.5 hover:bg-white/90 shadow-[0_8px_30px_rgba(0,0,0,0.8)] hover:scale-105 active:scale-95 transition cursor-pointer"
                title="Play Now"
              >
                <Play className="w-4 h-4 fill-black" />
                <span>Play Now</span>
              </button>

              <button
                onClick={() => setActiveView('categories')}
                className="px-8 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm md:text-base flex items-center gap-2.5 shadow-xl hover:scale-105 active:scale-95 transition backdrop-blur-md cursor-pointer"
                title="Details"
              >
                <span>Details</span>
                <ArrowRight className="w-4 h-4 text-white/80" />
              </button>
            </div>
          </div>

          <button
            onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="flex flex-col items-center gap-1 text-white/50 hover:text-white transition duration-300 group cursor-pointer pb-4 z-10"
            title="Explore titles below"
          >
            <span className="text-[10px] uppercase font-bold tracking-widest text-white/40 group-hover:text-white/80 transition">
              Explore Titles
            </span>
            <ChevronDown className="w-4 h-4 animate-bounce text-amber-400/80 group-hover:text-amber-400" />
          </button>
        </section>
      )}

      {/* Grid section */}
      <section
        ref={catalogRef}
        className={`relative z-10 ${
          activeSubTab === 'split'
            ? 'p-0 min-h-full h-full flex flex-col bg-transparent'
            : `px-6 md:px-8 py-8 bg-[#0c0d12]/80 backdrop-blur-md ${searchQuery.trim() ? 'pt-24' : ''}`
        }`}
      >
        {/* Good Day, 6 Quick-Access Tiles & Shelves (Only when browsing normally without search) */}
        {!searchQuery.trim() && activeSubTab === 'grid' && (
          <div className="flex flex-col gap-7 mb-10">
            <QuickAccessGrid isDesktop={true} />

            {/* Shelf 1: Made For You */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    Made For You
                  </h3>
                </div>
                <button
                  onClick={() => showToast('Showing all tracks for Made For You', 'disc')}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 transition cursor-pointer flex items-center gap-0.5"
                >
                  <span>See all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Horizontal Scroll Shelf */}
              <div className="flex items-center gap-4 overflow-x-auto scrollbar-none snap-x py-1">
                {madeForYouSongs.map((song) => {
                  const isCurrent = activeTrack?.id === song.id || activeTrack?.canonicalTrackId === song.canonicalTrackId;
                  const isFav = favoriteSongs.has(song.id);
                  return (
                    <div
                      key={`desktop-mfy-${song.id}`}
                      onClick={() => handlePlayCard(song)}
                      className="snap-start shrink-0 w-[155px] sm:w-[170px] flex flex-col cursor-pointer group active:scale-95 transition-all"
                    >
                      <div
                        className={`relative aspect-square w-full rounded-2xl overflow-hidden bg-white/5 shadow-md transition-all ${
                          isCurrent
                            ? 'border-2 border-amber-500 shadow-[0_0_16px_rgba(245,158,11,0.4)]'
                            : 'border border-white/10 group-hover:border-white/25'
                        }`}
                      >
                        <img
                          src={song.albumArt}
                          alt={song.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSongFavorite(song.id);
                          }}
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 hover:text-rose-400 active:scale-90 transition z-10 cursor-pointer"
                          title="Favorite"
                        >
                          <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openAddToPlaylistModal(song);
                          }}
                          className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 hover:text-emerald-400 active:scale-90 transition z-10 cursor-pointer"
                          title="Add to Playlist"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {isCurrent && (
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none">
                            <Play className="w-6 h-6 fill-amber-400 text-amber-400" />
                          </div>
                        )}
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-white truncate leading-tight mt-2 block group-hover:text-amber-300 transition-colors">
                        {song.title}
                      </span>
                      <span className="text-[11px] sm:text-xs text-white/60 truncate leading-tight mt-0.5 block">
                        {song.artist}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Shelf 2: Trending & Popular */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    Trending & Popular
                  </h3>
                </div>
                <button
                  onClick={() => showToast('Showing all tracks for Trending & Popular', 'disc')}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 transition cursor-pointer flex items-center gap-0.5"
                >
                  <span>See all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Horizontal Scroll Shelf */}
              <div className="flex items-center gap-4 overflow-x-auto scrollbar-none snap-x py-1">
                {trendingSongsList.map((song) => {
                  const isCurrent = activeTrack?.id === song.id || activeTrack?.canonicalTrackId === song.canonicalTrackId;
                  const isFav = favoriteSongs.has(song.id);
                  return (
                    <div
                      key={`desktop-trend-${song.id}`}
                      onClick={() => handlePlayCard(song)}
                      className="snap-start shrink-0 w-[155px] sm:w-[170px] flex flex-col cursor-pointer group active:scale-95 transition-all"
                    >
                      <div
                        className={`relative aspect-square w-full rounded-2xl overflow-hidden bg-white/5 shadow-md transition-all ${
                          isCurrent
                            ? 'border-2 border-amber-500 shadow-[0_0_16px_rgba(245,158,11,0.4)]'
                            : 'border border-white/10 group-hover:border-white/25'
                        }`}
                      >
                        <img
                          src={song.albumArt}
                          alt={song.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSongFavorite(song.id);
                          }}
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 hover:text-rose-400 active:scale-90 transition z-10 cursor-pointer"
                          title="Favorite"
                        >
                          <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openAddToPlaylistModal(song);
                          }}
                          className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 hover:text-emerald-400 active:scale-90 transition z-10 cursor-pointer"
                          title="Add to Playlist"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {isCurrent && (
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none">
                            <Play className="w-6 h-6 fill-amber-400 text-amber-400" />
                          </div>
                        )}
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-white truncate leading-tight mt-2 block group-hover:text-amber-300 transition-colors">
                        {song.title}
                      </span>
                      <span className="text-[11px] sm:text-xs text-white/60 truncate leading-tight mt-0.5 block">
                        {song.artist}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Top Main Header (hidden inside 3D Playlist view) */}
        {activeSubTab !== 'split' && (
          <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
          {searchQuery.trim() ? (
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white leading-tight">
                  Search Results for "{searchQuery}"
                </h2>
                {isSearching && <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />}
              </div>
              <p className="text-[11px] text-white/60">
                Found {filteredSongs.length} matching songs in music catalog
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-base font-extrabold text-white leading-tight">
                  Popular & Trending Songs
                </h2>
              </div>
              <p className="text-[11px] text-white/60 mt-0.5">Top charts, viral hits & trending spatial tracks</p>
            </div>
          )}

          {/* Music View Mode Switcher Chips */}
          <div className="flex items-center gap-1 bg-white/10 border border-white/15 p-1 rounded-full text-xs font-medium text-white/70">
            <button
              onClick={() => setActiveSubTab('grid')}
              className={`px-3 py-1 rounded-full transition flex items-center gap-1 font-bold ${
                activeSubTab === 'grid'
                  ? 'bg-white/25 text-white shadow-md border border-white/20'
                  : 'hover:text-white hover:bg-white/10'
              }`}
            >
              <Grid className="w-3.5 h-3.5 text-amber-400" /> Grid Cards
            </button>
            <button
              onClick={() => setActiveSubTab('split')}
              className="px-3 py-1 rounded-full transition flex items-center gap-1 font-bold hover:text-white hover:bg-white/10"
            >
              <Layout className="w-3.5 h-3.5 text-slate-300" /> 3D Playlist
            </button>
          </div>
        </div>
        )}

        {/* Sub-Views: Grid Cards vs Full-Screen 3D Playlist */}
        {activeSubTab === 'split' ? (
          /* 3D Playlist Song List (no extra inner border in normal view) */
          <div
            ref={stage3DRef}
            className={`${
              is3DFullScreen
                ? 'fixed inset-0 z-[200] w-screen h-[100dvh] rounded-none border-none p-5 md:p-10 bg-gradient-to-br from-[#2a2e36] via-[#13151a] to-[#060709]'
                : 'flex-1 min-h-screen md:min-h-full h-full w-full px-4 pt-6 md:p-8 pb-36 md:pb-24 bg-transparent'
            } flex flex-col justify-between gap-4 overflow-hidden relative`}
          >
            {/* Ambient single-line light moving around screen corners in Full Screen */}
            {is3DFullScreen && <div className="fullscreen-ambient-border-light" />}

            {/* Lightweight Dynamic Cover Color Gradient Background (zero GPU blur tearing) */}
            {playlist3DSongs[focused3DIndex] && (
              <div
                className="absolute inset-0 pointer-events-none z-0 transition-all duration-700"
                style={{
                  background: `radial-gradient(circle at 50% 32%, ${
                    playlist3DSongs[focused3DIndex].themeColor || '#64748b'
                  }55 0%, rgba(19, 21, 26, 0.92) 60%, #060709 100%)`
                }}
              />
            )}

            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 z-20">
              {!is3DFullScreen ? (
                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-extrabold tracking-wider uppercase text-slate-200">
                    <ListMusic className="w-3.5 h-3.5 text-slate-300" />
                    <span>{active3DPlaylist ? active3DPlaylist.name : 'My Playlist'}</span>
                    <span className="text-white/45 font-semibold">({playlist3DSongs.length})</span>
                  </div>

                  {playlists.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {playlists.map((pl) => (
                        <button
                          key={pl.id}
                          onClick={() => {
                            setSelected3DPlaylistId(pl.id);
                            setFocused3DIndex(0);
                          }}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                            active3DPlaylist?.id === pl.id
                              ? 'bg-gradient-to-r from-zinc-200 to-slate-400 text-black font-bold shadow'
                              : 'bg-white/5 hover:bg-white/15 text-white/70 border border-white/10'
                          }`}
                        >
                          {pl.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={toggle3DFullScreen}
                  className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white font-bold text-xs flex items-center gap-2 shadow-lg hover:scale-105 active:scale-95 transition cursor-pointer backdrop-blur-md"
                  title={is3DFullScreen ? 'Exit Full Screen' : 'Full Screen 3D View'}
                >
                  {is3DFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  {is3DFullScreen ? 'Exit Full Screen' : 'Full Screen'}
                </button>
              </div>
            </div>

            {playlist3DSongs.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/15 flex items-center justify-center">
                  <ListMusic className="w-8 h-8 text-slate-300/70" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="text-base font-bold text-white">Your Playlist is Empty</h3>
                  <p className="text-xs text-white/55">
                    Add songs to your playlist first to view and play them here in 3D.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setActiveSubTab('grid');
                    setActiveView('home');
                  }}
                  className="px-5 py-2.5 rounded-full bg-gradient-to-r from-zinc-100 via-slate-300 to-zinc-400 text-black font-extrabold text-xs flex items-center gap-2 shadow-lg hover:scale-105 transition cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  Browse Home Songs
                </button>
              </div>
            ) : (
              <>
                {/* 3D Perspective Stage (supports touch swipe, mouse drag, and touchpad horizontal scroll) */}
                <div
                  className="relative flex-1 min-h-[250px] md:min-h-[270px] flex items-center justify-center touch-pan-y select-none overflow-hidden cursor-grab active:cursor-grabbing"
                  style={{
                    perspective: isNarrowScreen ? 'none' : '1200px',
                    isolation: 'isolate',
                    contain: 'layout paint'
                  }}
                  onMouseDown={(e) => {
                    didDrag3DRef.current = false;
                    mouseStartXRef.current = e.clientX;
                  }}
                  onMouseUp={(e) => {
                    if (mouseStartXRef.current === null || playlist3DSongs.length <= 1) return;
                    const deltaX = e.clientX - mouseStartXRef.current;
                    mouseStartXRef.current = null;
                    if (Math.abs(deltaX) < 35) return;
                    didDrag3DRef.current = true;
                    const nextIdx =
                      deltaX < 0
                        ? (focused3DIndex + 1) % playlist3DSongs.length
                        : (focused3DIndex - 1 + playlist3DSongs.length) % playlist3DSongs.length;
                    setFocused3DIndex(nextIdx);
                    if (active3DPlaylist) {
                      if (play3DTimerRef.current) window.clearTimeout(play3DTimerRef.current);
                      const playlistSnapshot = { ...active3DPlaylist, songs: playlist3DSongs };
                      play3DTimerRef.current = window.setTimeout(() => {
                        playPlaylist(playlistSnapshot, nextIdx);
                      }, 220);
                    }
                  }}
                  onMouseLeave={() => {
                    mouseStartXRef.current = null;
                  }}
                  onWheel={(e) => {
                    if (playlist3DSongs.length <= 1) return;
                    const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : 0;
                    if (Math.abs(delta) < 18) return;
                    const now = Date.now();
                    if (now - wheelLockRef.current < 220) return;
                    wheelLockRef.current = now;
                    const nextIdx =
                      delta > 0
                        ? (focused3DIndex + 1) % playlist3DSongs.length
                        : (focused3DIndex - 1 + playlist3DSongs.length) % playlist3DSongs.length;
                    setFocused3DIndex(nextIdx);
                    if (active3DPlaylist) {
                      if (play3DTimerRef.current) window.clearTimeout(play3DTimerRef.current);
                      const playlistSnapshot = { ...active3DPlaylist, songs: playlist3DSongs };
                      play3DTimerRef.current = window.setTimeout(() => {
                        playPlaylist(playlistSnapshot, nextIdx);
                      }, 220);
                    }
                  }}
                  onTouchStart={(e) => {
                    didDrag3DRef.current = false;
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (touchStartXRef.current === null || playlist3DSongs.length <= 1) return;
                    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                    const deltaX = endX - touchStartXRef.current;
                    touchStartXRef.current = null;
                    if (Math.abs(deltaX) < 35) return;
                    didDrag3DRef.current = true;
                    const nextIdx =
                      deltaX < 0
                        ? (focused3DIndex + 1) % playlist3DSongs.length
                        : (focused3DIndex - 1 + playlist3DSongs.length) % playlist3DSongs.length;
                    setFocused3DIndex(nextIdx);
                    if (active3DPlaylist) {
                      if (play3DTimerRef.current) window.clearTimeout(play3DTimerRef.current);
                      const playlistSnapshot = { ...active3DPlaylist, songs: playlist3DSongs };
                      play3DTimerRef.current = window.setTimeout(() => {
                        playPlaylist(playlistSnapshot, nextIdx);
                      }, 220);
                    }
                  }}
                >
                  <button
                    onClick={() => {
                      const prevIdx = (focused3DIndex - 1 + playlist3DSongs.length) % playlist3DSongs.length;
                      setFocused3DIndex(prevIdx);
                      if (active3DPlaylist && playlist3DSongs.length > 1) {
                        if (play3DTimerRef.current) window.clearTimeout(play3DTimerRef.current);
                        const playlistSnapshot = { ...active3DPlaylist, songs: playlist3DSongs };
                        play3DTimerRef.current = window.setTimeout(() => {
                          playPlaylist(playlistSnapshot, prevIdx);
                        }, 220);
                      }
                    }}
                    className="hidden sm:flex absolute left-1 md:left-4 z-30 w-10 h-10 rounded-full bg-black/60 hover:bg-white/20 border border-white/20 items-center justify-center text-white transition cursor-pointer"
                    title="Previous track"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div
                    className={`relative w-full flex items-center justify-center ${
                      is3DFullScreen ? 'h-[340px] sm:h-[390px] md:h-[440px]' : 'h-[280px] sm:h-[320px] md:h-[350px]'
                    }`}
                    style={{ transformStyle: isNarrowScreen ? 'flat' : 'preserve-3d' }}
                  >
                    {playlist3DSongs.map((song, idx) => {
                      const total = playlist3DSongs.length;
                      let offset = idx - focused3DIndex;
                      if (total > 2) {
                        if (offset > total / 2) offset -= total;
                        if (offset < -total / 2) offset += total;
                      }

                      const maxVisible = isNarrowScreen ? 2 : 3;
                      if (Math.abs(offset) > maxVisible + 1) return null;
                      const isHidden = Math.abs(offset) > maxVisible;

                      const isCenter = offset === 0;
                      const stepX = isNarrowScreen ? 92 : is3DFullScreen ? 255 : 210;
                      const translateX = offset * stepX;
                      const translateZ = isCenter ? 80 : -Math.abs(offset) * 95;
                      const rotateY = offset * -22;
                      const scale = isCenter ? 1.06 : Math.max(0.7, 1 - Math.abs(offset) * 0.14);
                      const opacity = isHidden ? 0 : isCenter ? 1 : Math.max(0.38, 1 - Math.abs(offset) * 0.25);

                      return (
                        <div
                          key={`${song.id}-${idx}`}
                          onClick={() => {
                            if (didDrag3DRef.current) {
                              didDrag3DRef.current = false;
                              return;
                            }
                            if (isHidden) return;
                            setFocused3DIndex(idx);
                            if (active3DPlaylist) {
                              playPlaylist({ ...active3DPlaylist, songs: playlist3DSongs }, idx);
                            }
                          }}
                          style={{
                            transform: isNarrowScreen
                              ? `translate3d(${translateX}px, 0px, 0px) scale(${scale})`
                              : `translate3d(${translateX}px, 0px, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                            opacity,
                            visibility: isHidden ? 'hidden' : 'visible',
                            pointerEvents: isHidden ? 'none' : 'auto',
                            zIndex: 20 - Math.abs(offset),
                            willChange: isHidden ? 'auto' : 'transform, opacity',
                            backfaceVisibility: 'hidden',
                            WebkitBackfaceVisibility: 'hidden',
                            transition: isHidden
                              ? 'none'
                              : 'transform 0.38s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease'
                          }}
                          className={`absolute rounded-2xl overflow-hidden cursor-pointer select-none ${
                            is3DFullScreen
                              ? 'w-64 h-68 sm:w-80 sm:h-80 md:w-[360px] md:h-[360px] lg:w-[390px] lg:h-[390px]'
                              : 'w-56 h-60 sm:w-64 sm:h-68 md:w-72 md:h-72'
                          } ${
                            isCenter ? 'ring-2 ring-slate-200/80 shadow-2xl' : 'ring-1 ring-white/20 shadow-md'
                          }`}
                        >
                          <img
                            src={song.albumArt || getTrackFallbackArtwork(song.title, song.artist)}
                            alt={song.title}
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent flex flex-col justify-end p-3.5 text-center">
                            <p className="text-xs font-extrabold text-white truncate">{song.title}</p>
                            <p className="text-[11px] text-slate-300/80 truncate">{song.artist}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    onClick={() => {
                      const nextIdx = (focused3DIndex + 1) % playlist3DSongs.length;
                      setFocused3DIndex(nextIdx);
                      if (active3DPlaylist && playlist3DSongs.length > 1) {
                        playPlaylist({ ...active3DPlaylist, songs: playlist3DSongs }, nextIdx);
                      }
                    }}
                    className="hidden sm:flex absolute right-1 md:right-4 z-30 w-10 h-10 rounded-full bg-black/60 hover:bg-white/20 border border-white/20 items-center justify-center text-white transition cursor-pointer"
                    title="Next track"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Floating Glass Pill Player Bar with Seek Slide Bar (ONLY shown in Full Screen) */}
                {is3DFullScreen && playlist3DSongs[focused3DIndex] && (
                  <div className="z-20 mx-auto w-full max-w-md rounded-3xl bg-white/10 backdrop-blur-2xl border border-white/20 px-4 py-2.5 flex flex-col gap-2 shadow-xl">
                    {/* Seekable Progress Slide Bar */}
                    <div className="flex items-center gap-2.5 w-full">
                      <span className="text-[10px] font-mono text-white/65 w-8 text-right shrink-0">
                        {Math.floor((currentTime || 0) / 60)}:{String(Math.floor((currentTime || 0) % 60)).padStart(2, '0')}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={duration && duration > 0 ? duration : 100}
                        value={Math.min(currentTime || 0, duration && duration > 0 ? duration : 100)}
                        onChange={(e) => playerCore.seekTo(Number(e.target.value))}
                        className="flex-1 h-1.5 bg-white/25 rounded-full appearance-none cursor-pointer accent-white"
                        aria-label="Seek track position"
                      />
                      <span className="text-[10px] font-mono text-white/65 w-8 shrink-0">
                        {Math.floor((duration || 0) / 60)}:{String(Math.floor((duration || 0) % 60)).padStart(2, '0')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          const prevIdx = (focused3DIndex - 1 + playlist3DSongs.length) % playlist3DSongs.length;
                          setFocused3DIndex(prevIdx);
                          if (active3DPlaylist && playlist3DSongs.length > 1) {
                            playPlaylist({ ...active3DPlaylist, songs: playlist3DSongs }, prevIdx);
                          }
                        }}
                        className="p-1.5 rounded-full hover:bg-white/15 text-white/80 hover:text-white transition cursor-pointer"
                        title="Previous"
                      >
                        <SkipBack className="w-4 h-4 fill-current" />
                      </button>
                      <button
                        onClick={() => {
                          const focusedSong = playlist3DSongs[focused3DIndex];
                          const isSameTrack = activeTrack && (activeTrack.canonicalTrackId || activeTrack.id) === (focusedSong.canonicalTrackId || focusedSong.id);
                          if (isSameTrack) {
                            togglePlay();
                          } else if (active3DPlaylist) {
                            playPlaylist({ ...active3DPlaylist, songs: playlist3DSongs }, focused3DIndex);
                          }
                        }}
                        className="w-9 h-9 rounded-full bg-gradient-to-br from-zinc-100 to-slate-300 text-black flex items-center justify-center shadow hover:scale-105 transition cursor-pointer"
                        title="Play / Pause"
                      >
                        {activeTrack && (activeTrack.canonicalTrackId || activeTrack.id) === (playlist3DSongs[focused3DIndex].canonicalTrackId || playlist3DSongs[focused3DIndex].id) && isPlayingAudio ? (
                          <Pause className="w-4 h-4 fill-black" />
                        ) : (
                          <Play className="w-4 h-4 fill-black ml-0.5" />
                        )}
                      </button>
                      <button
                        onClick={() => {
                          const nextIdx = (focused3DIndex + 1) % playlist3DSongs.length;
                          setFocused3DIndex(nextIdx);
                          if (active3DPlaylist && playlist3DSongs.length > 1) {
                            playPlaylist({ ...active3DPlaylist, songs: playlist3DSongs }, nextIdx);
                          }
                        }}
                        className="p-1.5 rounded-full hover:bg-white/15 text-white/80 hover:text-white transition cursor-pointer"
                        title="Next"
                      >
                        <SkipForward className="w-4 h-4 fill-current" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5 min-w-0 flex-1 bg-black/35 rounded-full px-3 py-1 border border-white/10">
                      <img
                        src={playlist3DSongs[focused3DIndex].albumArt || getTrackFallbackArtwork(playlist3DSongs[focused3DIndex].title, playlist3DSongs[focused3DIndex].artist)}
                        alt={playlist3DSongs[focused3DIndex].title}
                        className="w-7 h-7 rounded-md object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-white truncate">{playlist3DSongs[focused3DIndex].title}</p>
                        <p className="text-[10px] text-white/55 truncate">{playlist3DSongs[focused3DIndex].artist}</p>
                      </div>
                    </div>
                  </div>
                  </div>
                )}

                {/* Bottom Playlist Song Strip (hidden in Full Screen so only 3D covers show) */}
                {!is3DFullScreen && (
                <div className="z-20 max-h-[165px] overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
                  {playlist3DSongs.map((song, idx) => {
                    const isFocused = idx === focused3DIndex;
                    const isPlayingThis = activeTrack && (activeTrack.canonicalTrackId || activeTrack.id) === (song.canonicalTrackId || song.id);
                    return (
                      <div
                        key={`row-${song.id}-${idx}`}
                        onClick={() => {
                          setFocused3DIndex(idx);
                          if (active3DPlaylist) {
                            playPlaylist({ ...active3DPlaylist, songs: playlist3DSongs }, idx);
                          }
                        }}
                        className={`flex items-center justify-between px-4 py-2 rounded-xl border transition-all cursor-pointer ${
                          isFocused || isPlayingThis
                            ? 'bg-gradient-to-r from-white/15 via-slate-400/10 to-transparent border-slate-300/40 shadow-md'
                            : 'bg-white/[0.03] hover:bg-white/10 border-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono text-white/45 w-5 text-center">{idx + 1}</span>
                          <img
                            src={song.albumArt || getTrackFallbackArtwork(song.title, song.artist)}
                            alt={song.title}
                            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/10"
                          />
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${isPlayingThis ? 'text-slate-100' : 'text-white'}`}>
                              {song.title}
                            </p>
                            <p className="text-[11px] text-white/55 truncate">{song.artist}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] text-white/45 hidden sm:inline">{song.album}</span>
                          <Play className="w-3.5 h-3.5 text-slate-200 fill-slate-200" />
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </>
            )}
          </div>
        ) : filteredSongs.length === 0 && !isSearching ? (
          /* Empty Search Results UI State */
          <div className="flex-1 flex flex-col items-center justify-center p-8 glass-panel rounded-3xl border border-white/15 text-center my-auto min-h-[360px]">
            <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-3">
              <Disc className="w-8 h-8 text-amber-400 animate-spin-slow" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">No songs found for "{searchQuery}"</h3>
            <p className="text-xs text-white/60 max-w-sm mb-5">
              Try searching for another song title, artist, or clear the search filter to view your full music collection.
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="px-5 py-2 rounded-full bg-amber-400 text-black font-extrabold text-xs shadow-lg hover:bg-amber-300 transition"
            >
              Clear Search Filter
            </button>
          </div>
        ) : (
          /* 4-Column Music Album Cards Grid */
          <div className="flex-1 w-full min-w-full overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 pb-20">
              {filteredSongs.map((song) => {
                const actualIndex = songsCatalog.findIndex((s) => (s.canonicalTrackId || s.id) === (song.canonicalTrackId || song.id));
                const isActive = (activeTrack && (activeTrack.id === song.id || activeTrack.canonicalTrackId === song.canonicalTrackId)) || (actualIndex >= 0 && actualIndex === activeSongIndex);
                const isFav = favoriteSongs.has(song.id);

                return (
                  <div
                    key={song.canonicalTrackId || song.id}
                    onClick={() => handlePlayCard(song)}
                    className={`group relative rounded-3xl overflow-hidden p-3 flex flex-col justify-between cursor-pointer transition-all duration-300 transform hover:-translate-y-1 hover:scale-[1.01] shadow-xl border ${
                      isActive
                        ? 'border-emerald-500/90 ring-1 ring-emerald-500/50 bg-emerald-950/20 shadow-emerald-500/10'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    {/* Clean 1:1 Square Artwork Frame (Consistent with VisionOS Spec) */}
                    <div className="relative aspect-square w-full rounded-2xl overflow-hidden mb-2.5 shadow-lg border border-white/10 bg-black/50">
                      <img
                        src={song.albumArt}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover filter blur-md scale-110 opacity-40 pointer-events-none"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />

                      <img
                        src={song.albumArt}
                        alt={song.title}
                        loading="lazy"
                        className="relative w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 z-0"
                        onError={(e) => {
                          e.currentTarget.src = getTrackFallbackArtwork(song.title, song.artist);
                        }}
                      />

                      {/* Top Left Add to Playlist Action */}
                      <div className="absolute top-2 left-2 pointer-events-none z-10">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openAddToPlaylistModal(song);
                          }}
                          className="pointer-events-auto w-7 h-7 rounded-full bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-center text-white/70 hover:text-emerald-400 hover:bg-black/75 hover:scale-110 transition shadow-md"
                          title="Add to Playlist"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Top Right Heart Favorite Action */}
                      <div className="absolute top-2 right-2 pointer-events-none z-10">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSongFavorite(song.id);
                          }}
                          className="pointer-events-auto w-7 h-7 rounded-full bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-center text-white/70 hover:text-rose-400 hover:bg-black/75 hover:scale-110 transition shadow-md"
                          title="Favorite Track"
                        >
                          <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                        </button>
                      </div>

                      {/* Center Play Button Overlay on Hover */}
                      <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-10 pointer-events-none">
                        <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-2xl transform scale-80 group-hover:scale-100 transition duration-300">
                          <Play className="w-4 h-4 fill-black ml-0.5" />
                        </div>
                      </div>
                    </div>

                    {/* Clean Song Meta Details (Title & Artist) */}
                    <div className="flex flex-col min-w-0 px-1 pb-0.5">
                      <h4 className="text-xs font-bold text-white truncate leading-snug group-hover:text-amber-300 transition-colors drop-shadow-sm">
                        {song.title}
                      </h4>
                      <p className="text-[11px] text-white/60 truncate font-medium leading-tight mt-0.5">
                        {song.artist}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
