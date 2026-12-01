import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Search, X, Play, Plus, Clock, Sparkles, Loader2, Music } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import { searchTracks } from '../../services/musicService';
import { searchStorage, RecentSearchItem } from '../../services/searchStorage';
import type { Song } from '../../types';

export const MobileSearchPage: React.FC = () => {
  const {
    showSearchModal,
    closeSearchModal,
    songsCatalog,
    playSong,
    activeTrack,
    isPlayingAudio,
    openAddToPlaylistModal,
    showToast,
    viewMode,
    currentCategory
  } = useMusicStore();

  const [inputVal, setInputVal] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'songs' | 'artists' | 'playlists'>('all');
  const [recents, setRecents] = useState<RecentSearchItem[]>([]);
  const [apiResults, setApiResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  // Load recent searches on mount / open
  useEffect(() => {
    if (showSearchModal) {
      searchStorage.getRecentSearches().then(setRecents);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [showSearchModal]);

  // Debounced search query
  useEffect(() => {
    const q = inputVal.trim();
    if (!q) {
      setApiResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchTracks(q, 20);
      setApiResults(results);
      setIsSearching(false);
    }, 250);

    return () => clearTimeout(timer);
  }, [inputVal]);

  if (!showSearchModal) return null;

  const q = inputVal.trim().toLowerCase();

  // Filter local & API matches
  const filterMatches = (songs: Song[]) => {
    if (!q) return songs;
    return songs.filter((s) => {
      const matchTitle = s.title.toLowerCase().includes(q);
      const matchArtist = s.artist.toLowerCase().includes(q);
      const matchAlbum = s.album.toLowerCase().includes(q);

      if (activeFilter === 'artists') return matchArtist;
      if (activeFilter === 'songs') return matchTitle;
      return matchTitle || matchArtist || matchAlbum;
    });
  };

  const localMatches = q ? filterMatches(songsCatalog) : [];
  const existingIds = new Set(localMatches.map((s) => s.id));
  const uniqueApi = filterMatches(apiResults).filter((s) => !existingIds.has(s.id));
  const searchResults = [...localMatches, ...uniqueApi];

  // Quick picks (mixed Hindi + English)
  const hindiPicks = songsCatalog.filter((s) => s.language?.toLowerCase() === 'hindi').slice(0, 3);
  const englishPicks = songsCatalog.filter((s) => s.language?.toLowerCase() === 'english').slice(0, 3);
  const quickPicks = [...hindiPicks, ...englishPicks];

  const quickChips = ['Bollywood Hits', 'Global Pop', 'Punjabi Beats', 'Acoustic', 'Lofi Chill', 'EDM Anthems'];

  const handlePlayAndRecord = (song: Song) => {
    playSong(song);
    searchStorage.addRecentSearch({
      id: song.id,
      type: 'song',
      title: song.title,
      subtitle: song.artist,
      thumbnail: song.albumArt,
      songData: song
    }).then(setRecents);
    closeSearchModal();
  };

  const handleRemoveRecent = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = await searchStorage.removeRecentSearch(id);
    setRecents(updated);
  };

  const handleClearRecents = async () => {
    await searchStorage.clearRecentSearches();
    setRecents([]);
    showToast('Recent searches cleared', 'check-circle');
  };

  return (
    <div
      id="mobile-search-page"
      className="fixed inset-0 z-50 w-full h-[100svh] overflow-y-auto bg-[#0c0d12] text-white flex flex-col p-4 select-none animate-in fade-in duration-200"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)'
      }}
    >
      {/* Top Search Bar Row */}
      <div className="flex items-center gap-3 w-full shrink-0 mb-3">
        <button
          onClick={closeSearchModal}
          className="w-10 h-10 rounded-full bg-white/10 active:scale-95 border border-white/15 flex items-center justify-center text-white shrink-0 transition"
          title="Back"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="relative flex-1 flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-white/50 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="What do you want to listen to?"
            className="w-full h-12 pl-10 pr-10 rounded-full bg-white/10 border border-white/15 text-sm text-white placeholder-white/50 focus:outline-none focus:border-white/40 focus:ring-1 focus:ring-white/30 transition shadow-inner"
          />
          {inputVal.trim() && (
            <button
              onClick={() => setInputVal('')}
              className="absolute right-3.5 w-6 h-6 rounded-full bg-white/20 flex items-center justify-center text-white/80 active:scale-90"
              title="Clear text"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills (Appear while typing) */}
      {inputVal.trim() && (
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-2 mb-2 shrink-0">
          {(['all', 'songs', 'artists', 'playlists'] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize transition shrink-0 ${
                activeFilter === filter
                  ? 'bg-white text-black shadow-md border border-white'
                  : 'bg-white/10 text-white/70 border border-white/10'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      )}

      {/* Results or Recents */}
      <div className="flex-1 overflow-y-auto pt-2 pb-12">
        {inputVal.trim() ? (
          /* Live Search Results List */
          <div className="flex flex-col gap-2">
            {isSearching && (
              <div className="flex items-center gap-2 py-3 text-xs text-white/60">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                <span>Searching catalog...</span>
              </div>
            )}

            {searchResults.length > 0 ? (
              searchResults.map((song) => (
                <div
                  key={song.id}
                  onClick={() => handlePlayAndRecord(song)}
                  className="flex items-center justify-between p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/5 active:scale-[0.99] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      src={song.albumArt}
                      alt={song.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-black/40"
                    />
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-xs font-bold text-white truncate leading-tight">
                        {song.title}
                      </span>
                      <span className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
                        Song • {song.artist}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openAddToPlaylistModal(song);
                    }}
                    className="p-2 text-white/60 hover:text-emerald-400 active:scale-90 transition shrink-0"
                    title="Add to Playlist"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              ))
            ) : !isSearching ? (
              <div className="text-center py-16 text-white/50 text-xs">
                No matching results found for "{inputVal}".
              </div>
            ) : null}
          </div>
        ) : (
          /* Empty Search State: Recents + Quick Picks & Chips */
          <div className="flex flex-col gap-6">
            {/* Recents Section */}
            {recents.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-white/70">
                    Recents
                  </span>
                  <button
                    onClick={handleClearRecents}
                    className="text-xs font-semibold text-amber-400 hover:text-amber-300 active:opacity-75 transition cursor-pointer"
                  >
                    Clear recent searches
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {recents.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (item.songData) {
                          handlePlayAndRecord(item.songData);
                        } else {
                          setInputVal(item.title);
                        }
                      }}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-white/[0.04] border border-white/5 active:scale-[0.99] transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={item.title}
                            className="w-11 h-11 rounded-xl object-cover shrink-0 bg-black/40"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4 text-white/50" />
                          </div>
                        )}
                        <div className="flex flex-col min-w-0 pr-2">
                          <span className="text-xs font-bold text-white truncate leading-tight">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
                            Song • {item.subtitle}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.songData && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAddToPlaylistModal(item.songData!);
                            }}
                            className="p-1.5 text-white/60 hover:text-emerald-400 active:scale-90 transition"
                            title="Add to Playlist"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={(e) => handleRemoveRecent(item.id, e)}
                          className="p-1.5 text-white/50 hover:text-rose-400 active:scale-90 transition"
                          title="Remove from recents"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Picks & Chips (Mixed Hindi + English) */}
            <div className="flex flex-col gap-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white/70 px-1">
                Explore Genres & Moods
              </span>
              <div className="flex flex-wrap gap-2">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => setInputVal(chip)}
                    className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-white/90 hover:bg-white/20 active:scale-95 transition"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Suggested Top Tracks */}
            <div className="flex flex-col gap-2.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white/70 px-1">
                Popular Quick Picks
              </span>
              <div className="flex flex-col gap-2">
                {quickPicks.map((song) => (
                  <div
                    key={`quick-${song.id}`}
                    onClick={() => handlePlayAndRecord(song)}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-white/[0.04] border border-white/5 active:scale-[0.99] transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={song.albumArt}
                        alt={song.title}
                        className="w-11 h-11 rounded-xl object-cover shrink-0 bg-black/40"
                      />
                      <div className="flex flex-col min-w-0 pr-2">
                        <span className="text-xs font-bold text-white truncate leading-tight">
                          {song.title}
                        </span>
                        <span className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
                          Song • {song.artist}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openAddToPlaylistModal(song);
                      }}
                      className="p-1.5 text-white/60 hover:text-emerald-400 active:scale-90 transition shrink-0"
                      title="Add to Playlist"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
