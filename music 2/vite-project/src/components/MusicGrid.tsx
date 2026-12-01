import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Grid, Disc, Mic, Play, Heart, Activity, Layout, Loader2, ChevronDown, ArrowRight, TrendingUp, Plus, ListPlus, Sparkles, ChevronRight } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { searchTracks, getTrackFallbackArtwork } from '../services/musicService';
import { CoverFlow } from './CoverFlow';
import { LyricsEngine } from './LyricsEngine';
import { VisualizerCanvas } from './VisualizerCanvas';
import { QuickAccessGrid } from './QuickAccessGrid';
import { playerCore } from '../services/playerCore';
import { resolvedTracksStorage } from '../services/resolvedTracksStorage';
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
    visualizerMode,
    setVisualizerMode,
    setCurrentTime,
    setActiveView,
    openSearchModal,
    activeSubTab,
    setActiveSubTab,
    userProfile,
    openAddToPlaylistModal,
    showToast
  } = useMusicStore();

  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);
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

  const handlePlayCard = (song: Song) => {
    playSong(song);
  };

  const activePreview = activeTrack || (filteredSongs.length > 0 ? filteredSongs[0] : null);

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
          {activePreview.albumArt && (
            <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
              <img
                key={activePreview.id}
                src={activePreview.albumArt}
                alt={activePreview.title || ''}
                className="w-full h-full object-cover object-center brightness-[0.6] transition-all duration-700 animate-in fade-in scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d12] via-black/25 to-black/85" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-transparent to-black/85" />
            </div>
          )}

          {/* Invisible spacer to balance vertical flex centering */}
          <div className="w-full h-2" />

          {/* Centered Hero Content */}
          <div className="max-w-4xl flex flex-col items-center my-auto animate-in fade-in duration-300">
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
        className={`px-6 md:px-8 py-8 relative z-10 bg-[#0c0d12]/80 backdrop-blur-md ${
          searchQuery.trim() ? 'pt-24' : ''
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

        {/* Top Main Header */}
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
              className={`px-3 py-1 rounded-full transition flex items-center gap-1 font-bold ${
                activeSubTab === 'split'
                  ? 'bg-white/25 text-white shadow-md border border-white/20'
                  : 'hover:text-white hover:bg-white/10'
              }`}
            >
              <Layout className="w-3.5 h-3.5 text-emerald-400" /> Split 3D View
            </button>
            <button
              onClick={() => setActiveSubTab('lyrics')}
              className={`px-3 py-1 rounded-full transition flex items-center gap-1 font-bold ${
                activeSubTab === 'lyrics'
                  ? 'bg-white/25 text-white shadow-md border border-white/20'
                  : 'hover:text-white hover:bg-white/10'
              }`}
            >
              <Mic className="w-3.5 h-3.5 text-indigo-400" /> Live Lyrics
            </button>
          </div>
        </div>

        {/* Sub-Views: Grid Cards vs Split 3D View vs Live Lyrics */}
        {activeSubTab === 'split' ? (
          /* 2-Column Split Cards View */
          <div className="grid grid-cols-12 gap-5 flex-1 overflow-hidden">
            {/* Left Column: 3D CoverFlow & Spectrum Visualizer */}
            <div className="col-span-12 lg:col-span-8 flex flex-col gap-5 overflow-hidden">
              <CoverFlow />

              <div className="flex-1 bg-white/10 border border-white/15 rounded-3xl p-4 flex flex-col justify-between overflow-hidden relative">
                <div className="flex items-center justify-between z-10 mb-2">
                  <span className="text-xs font-bold flex items-center gap-1.5 text-white">
                    <Activity className="w-4 h-4 text-emerald-400" /> Web Audio Spectrum Visualizer
                  </span>
                  <div className="flex gap-1.5">
                    {(['bars', 'circular', 'particles'] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setVisualizerMode(mode)}
                        className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase transition ${
                          visualizerMode === mode
                            ? 'bg-emerald-500 text-black shadow-md'
                            : 'bg-white/10 text-white/60 hover:text-white'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="w-full h-[180px] relative rounded-2xl overflow-hidden bg-black/40 border border-white/10 p-2">
                  <VisualizerCanvas />
                </div>
              </div>
            </div>

            {/* Right Column: Live Synced Lyrics Card */}
            <div className="col-span-12 lg:col-span-4 bg-white/10 border border-white/15 rounded-3xl p-5 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-white/15 mb-2">
                <span className="text-xs font-bold flex items-center gap-1.5 text-white">
                  <Mic className="w-4 h-4 text-amber-300" /> Live Karaoke Synced Lyrics
                </span>
                <span className="text-[10px] text-white/50">Line Jumping</span>
              </div>

              <LyricsEngine onSeekTime={(t) => playerCore.seekTo(t)} />
            </div>
          </div>
        ) : activeSubTab === 'lyrics' ? (
          <div className="flex-1 bg-white/10 border border-white/15 rounded-3xl p-6 overflow-hidden">
            <LyricsEngine onSeekTime={(t) => playerCore.seekTo(t)} />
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
