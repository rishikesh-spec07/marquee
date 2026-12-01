import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Play, Pause, Music, Sparkles, TrendingUp, Heart, Loader2, Disc, Flame } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { searchTracks } from '../services/musicService';
import type { Song } from '../types';
import { MobileSearchPage } from './mobile/MobileSearchPage';
import { useIsMobile } from '../hooks/useIsMobile';

export const SearchModal: React.FC = () => {
  const isMobile = useIsMobile();
  const {
    showSearchModal,
    closeSearchModal,
    searchQuery,
    setSearchQuery,
    songsCatalog,
    playSong,
    togglePlay,
    activeTrack,
    isPlayingAudio,
    favoriteSongs,
    toggleSongFavorite,
    appSettings,
    showToast
  } = useMusicStore();

  const [inputVal, setInputVal] = useState(searchQuery);
  const [activeFilter, setActiveFilter] = useState<'all' | 'tracks' | 'artists' | 'soundtracks'>('all');
  const [apiResults, setApiResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Sync external search query
  useEffect(() => {
    if (showSearchModal) {
      setInputVal(searchQuery);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [showSearchModal, searchQuery]);

  // Global shortcut to open modal (Cmd+K, Ctrl+K, or /)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useMusicStore.getState().toggleSearchModal();
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        useMusicStore.getState().openSearchModal();
      } else if (e.key === 'Escape' && showSearchModal) {
        closeSearchModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSearchModal, closeSearchModal]);

  // Debounced search query fetching up to 24 tracks from iTunes API
  useEffect(() => {
    const q = inputVal.trim();
    if (!q) {
      setApiResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchTracks(q, 24);
      setApiResults(results);
      setIsSearching(false);
    }, 280);

    return () => clearTimeout(timer);
  }, [inputVal]);

  if (!showSearchModal) return null;

  // Filter catalog and API results based on query and filter mode
  const q = inputVal.trim().toLowerCase();

  const filterMatches = (songs: Song[]) => {
    if (!q) return songs;
    return songs.filter((s) => {
      const matchTitle = s.title.toLowerCase().includes(q);
      const matchArtist = s.artist.toLowerCase().includes(q);
      const matchAlbum = s.album.toLowerCase().includes(q);
      const matchGenre = Boolean(s.genre && s.genre.toLowerCase().includes(q));

      if (activeFilter === 'artists') return matchArtist;
      if (activeFilter === 'soundtracks') return matchAlbum || (s.genre && s.genre.toLowerCase().includes('soundtrack'));
      if (activeFilter === 'tracks') return matchTitle;
      return matchTitle || matchArtist || matchAlbum || matchGenre;
    });
  };

  const localMatches = q ? filterMatches(songsCatalog) : [];
  const existingIds = new Set(localMatches.map((s) => s.id));
  const uniqueApi = filterMatches(apiResults).filter((s) => !existingIds.has(s.id));
  const allResults = [...localMatches, ...uniqueApi];

  // Quick picks when query is empty
  const quickPicks = songsCatalog.slice(0, 6);
  const trendingTags = ['The Weeknd', 'Synthwave', 'Interstellar', 'Hans Zimmer', 'Daft Punk', 'Pop Anthems'];

  const handlePlaySong = (song: Song, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const isCurrent = activeTrack?.id === song.id || activeTrack?.canonicalTrackId === song.id;
    if (isCurrent) {
      togglePlay();
    } else {
      playSong(song);
      showToast(`Playing ${song.title}`, 'music');
    }
  };

  const handleArrowNavigation = (e: React.KeyboardEvent) => {
    const total = q ? allResults.length : quickPicks.length;
    if (total === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + total) % total);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const currentList = q ? allResults : quickPicks;
      if (currentList[selectedIndex]) {
        handlePlaySong(currentList[selectedIndex]);
      }
    }
  };

  const themeColor = appSettings?.artistThemeColor || '#1DB954';

  return (
    <>
      {/* Mobile Full Screen Search Page */}
      {isMobile && (
        <div id="mobile-search-page-container" className="md:hidden">
          <MobileSearchPage />
        </div>
      )}

      {/* Desktop Search Dialog (768px+) */}
      {!isMobile && (
        <div id="desktop-search-dialog" className="hidden md:flex fixed inset-0 z-[250] items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200 select-none">
          {/* Click backdrop outside to close */}
          <div className="absolute inset-0 z-0" onClick={closeSearchModal} />

      {/* Main Search Dialog Box */}
      <div
        onKeyDown={handleArrowNavigation}
        className="relative z-10 w-full max-w-2xl bg-[#14131d] border border-white/10 rounded-[28px] shadow-[0_30px_90px_rgba(0,0,0,0.9)] overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col my-auto"
        style={{
          boxShadow: `0 25px 80px -15px ${themeColor}15, 0 0 50px rgba(0,0,0,0.9)`
        }}
      >
        {/* Top Search Input Bar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.08] relative z-10">
          <div className="text-white/50 shrink-0">
            {isSearching ? (
              <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
            ) : (
              <Search className="w-5 h-5 text-white/50" />
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            value={inputVal}
            onChange={(e) => {
              setInputVal(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search songs, artists, soundtracks..."
            className="flex-1 bg-transparent border-none text-white text-base md:text-lg placeholder-white/40 focus:outline-none font-normal"
          />

          {inputVal && (
            <button
              onClick={() => {
                setInputVal('');
                inputRef.current?.focus();
              }}
              className="p-1 rounded-full text-white/40 hover:text-white transition mr-1"
              title="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={closeSearchModal}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition cursor-pointer shrink-0"
            title="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Chips Bar */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-white/[0.06] bg-black/20 overflow-x-auto scrollbar-none">
          <span className="text-[10px] font-bold text-white/40 uppercase tracking-wider mr-2 shrink-0">FILTER:</span>
          {(['all', 'tracks', 'artists', 'soundtracks'] as const).map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <button
                key={filter}
                onClick={() => setActiveFilter(filter)}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold capitalize transition shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white/15 text-white border border-white/25 shadow-sm'
                    : 'bg-transparent text-white/60 hover:text-white border border-transparent hover:bg-white/5'
                }`}
              >
                {filter === 'all' ? 'All Results' : filter}
              </button>
            );
          })}
        </div>

        {/* Results Body Container */}
        <div ref={listRef} className="max-h-[440px] overflow-y-auto px-4 py-3 custom-scrollbar flex flex-col gap-1.5 relative z-10">
          {/* STATE 1: Empty Query -> Popular Searches & Suggested */}
          {!q && (
            <div className="p-3 flex flex-col gap-5">
              {/* Popular Searches */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  <Flame className="w-3.5 h-3.5" /> Popular Searches
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {trendingTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => setInputVal(tag)}
                      className="px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-xs text-white/80 hover:text-white transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      <span>{tag}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Picks */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white/50">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Quick Picks For You
                </div>
                <div className="flex flex-col gap-1.5">
                  {quickPicks.map((song, idx) => {
                    const isCurrent = activeTrack?.id === song.id || activeTrack?.canonicalTrackId === song.id;
                    const isFav = favoriteSongs.has(song.id);
                    return (
                      <div
                        key={song.id}
                        onClick={() => handlePlaySong(song)}
                        className={`flex items-center justify-between p-2.5 px-3 rounded-2xl cursor-pointer transition group border ${
                          isCurrent
                            ? 'bg-white/15 border-white/20 shadow-md'
                            : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img
                            src={song.albumArt}
                            alt={song.title}
                            className="w-12 h-12 rounded-xl object-cover shadow-md shrink-0 group-hover:scale-105 transition"
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-bold text-white group-hover:text-amber-300 truncate transition leading-tight">
                              {song.title}
                            </span>
                            <span className="text-xs text-white/60 truncate leading-tight mt-1 flex items-center gap-2">
                              <span>{song.artist}</span>
                              <span className="text-white/30">•</span>
                              <span>{song.album}</span>
                              {song.genre && (
                                <>
                                  <span className="text-white/30">•</span>
                                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] uppercase font-bold text-white/70">
                                    {song.genre}
                                  </span>
                                </>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSongFavorite(song.id);
                            }}
                            className={`p-2 rounded-full transition ${
                              isFav ? 'text-rose-500 fill-rose-500' : 'text-white/40 hover:text-white'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500' : ''}`} />
                          </button>

                          <button
                            onClick={(e) => handlePlaySong(song, e)}
                            className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg group-hover:scale-105 transition cursor-pointer"
                            title={isCurrent && isPlayingAudio ? 'Pause' : 'Play'}
                          >
                            {isCurrent && isPlayingAudio ? (
                              <Pause className="w-4 h-4 fill-black text-black" />
                            ) : (
                              <Play className="w-4 h-4 fill-black ml-0.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STATE 2: Active Results Display */}
          {q && (
            <>
              <div className="px-2 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/40">
                <span>SEARCH RESULTS</span>
                <span>{allResults.length} FOUND</span>
              </div>

              {allResults.map((song, idx) => {
                const isCurrent = activeTrack?.id === song.id || activeTrack?.canonicalTrackId === song.id;
                const isFav = favoriteSongs.has(song.id);
                return (
                  <div
                    key={song.id + idx}
                    onClick={() => handlePlaySong(song)}
                    className={`flex items-center justify-between p-2.5 px-3 rounded-2xl cursor-pointer transition group border ${
                      isCurrent
                        ? 'bg-white/15 border-white/30 shadow-lg ring-1 ring-white/15'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="relative shrink-0">
                        <img
                          src={song.albumArt}
                          alt={song.title}
                          className="w-12 h-12 rounded-xl object-cover shadow-md group-hover:scale-105 transition"
                        />
                        <div className="absolute inset-0 bg-black/40 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                          <Play className="w-4 h-4 fill-white text-white" />
                        </div>
                      </div>

                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="text-sm font-bold text-white group-hover:text-amber-300 truncate transition leading-tight">
                          {song.title}
                        </span>
                        <span className="text-xs text-white/60 truncate leading-tight mt-1 flex items-center gap-2">
                          <span>{song.artist}</span>
                          <span className="text-white/30">•</span>
                          <span className="truncate">{song.album}</span>
                          {song.genre && (
                            <>
                              <span className="text-white/30">•</span>
                              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] uppercase font-bold text-white/70 shrink-0">
                                {song.genre}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSongFavorite(song.id);
                        }}
                        className={`p-2 rounded-full transition ${
                          isFav ? 'text-rose-500' : 'text-white/40 hover:text-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500' : ''}`} />
                      </button>

                      <button
                        onClick={(e) => handlePlaySong(song, e)}
                        className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg group-hover:scale-105 transition cursor-pointer"
                        title={isCurrent && isPlayingAudio ? 'Pause' : 'Play'}
                      >
                        {isCurrent && isPlayingAudio ? (
                          <Pause className="w-4 h-4 fill-black text-black" />
                        ) : (
                          <Play className="w-4 h-4 fill-black ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              {allResults.length === 0 && !isSearching && (
                <div className="py-16 flex flex-col items-center justify-center text-center text-white/50">
                  <Disc className="w-12 h-12 mb-3 opacity-20 animate-spin" />
                  <p className="text-sm font-bold text-white/80">No tracks found for "{q}"</p>
                  <p className="text-xs text-white/40 mt-1 max-w-xs">
                    Try searching by artist name, movie soundtrack, or genre.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer Keyboard Shortcuts */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-black/30 flex items-center justify-between text-[11px] text-white/50">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-mono text-[10px]">↑↓</kbd>
              <span>Navigate</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-mono text-[10px]">↵</kbd>
              <span>Play</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-mono text-[10px]">ESC</kbd>
              <span>Close</span>
            </span>
          </div>

          <span className="text-[10px] text-white/30 hidden sm:inline">Wavelength Spatial Search</span>
        </div>
      </div>
    </div>
      )}
    </>
  );
};
