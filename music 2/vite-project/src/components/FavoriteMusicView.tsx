import React, { useState, useEffect } from 'react';
import {
  Heart,
  Play,
  Shuffle,
  Search,
  Disc,
  Film,
  Sparkles,
  Bookmark,
  Trash2,
  Clock,
  Star,
  Tv,
} from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { MediaDetailsModal } from './movies/MediaDetailsModal';
import { MovieVideoPlayer } from './player/MovieVideoPlayer';
import { TMDB_POSTER_BASE_W342, type MovieItem } from '../services/mediaService';
import { resolvePlaybackSource, type PlaybackSource } from '../services/playbackResolver';
import { apiUrl } from '../services/apiClient';

export const FavoriteMusicView: React.FC = () => {
  const {
    songsCatalog,
    activeSongIndex,
    favoriteSongs,
    toggleSongFavorite,
    playSong,
    isPlayingAudio,
    setActiveView,
    setViewMode,
    setCategory,
    isAuthenticated,
    showToast,
  } = useMusicStore();

  const [activeTab, setActiveTab] = useState<'music' | 'movies' | 'animation'>('music');
  const [searchQuery, setSearchQuery] = useState('');

  // Movies & Animation Watchlist State
  const [movieWatchlist, setMovieWatchlist] = useState<any[]>([]);
  const [animationWatchlist, setAnimationWatchlist] = useState<any[]>([]);
  const [selectedMedia, setSelectedMedia] = useState<MovieItem | null>(null);
  const [activePlayerState, setActivePlayerState] = useState<{
    source?: PlaybackSource;
    movie: MovieItem;
    serverId?: string;
  } | null>(null);

  // Load Watchlist Data
  const loadWatchlists = () => {
    // 1. Local guest storage
    try {
      const local = localStorage.getItem('marquee_local_watchlist_v1');
      if (local) {
        const items = JSON.parse(local);
        setMovieWatchlist(items.filter((i: any) => i.media_type === 'movie'));
        setAnimationWatchlist(items.filter((i: any) => i.media_type === 'animation'));
      }
    } catch (e) {}

    // 2. Server sync if logged in
    if (isAuthenticated) {
      fetch(apiUrl('/api/watchlist'))
        .then((res) => res.json())
        .then((data) => {
          if (data.watchlist) {
            setMovieWatchlist(data.watchlist.filter((i: any) => i.media_type === 'movie'));
            setAnimationWatchlist(data.watchlist.filter((i: any) => i.media_type === 'animation'));
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    loadWatchlists();
  }, [isAuthenticated, activeTab]);

  const handleRemoveFromWatchlist = async (tmdbId: number, mediaType: string) => {
    // Local update
    try {
      const localKey = 'marquee_local_watchlist_v1';
      const raw = localStorage.getItem(localKey);
      if (raw) {
        const items = JSON.parse(raw).filter((i: any) => !(Number(i.tmdb_id) === tmdbId && i.media_type === mediaType));
        localStorage.setItem(localKey, JSON.stringify(items));
      }
    } catch (e) {}

    if (mediaType === 'animation') {
      setAnimationWatchlist((prev) => prev.filter((i) => Number(i.tmdb_id) !== tmdbId));
    } else {
      setMovieWatchlist((prev) => prev.filter((i) => Number(i.tmdb_id) !== tmdbId));
    }

    if (isAuthenticated) {
      try {
        await fetch(apiUrl(`/api/watchlist?tmdb_id=${tmdbId}&media_type=${mediaType}`), { method: 'DELETE' });
        showToast('Removed from My List', 'info');
      } catch (e) {}
    } else {
      showToast('Removed from My List', 'info');
    }
  };

  // Get all favorited songs from the catalog
  const favoriteSongsList = songsCatalog.filter((song) => favoriteSongs.has(song.id));

  // Filter favorited songs by search query if present
  const filteredFavoriteSongs = favoriteSongsList.filter((song) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      song.title.toLowerCase().includes(q) ||
      song.artist.toLowerCase().includes(q) ||
      song.album.toLowerCase().includes(q) ||
      (song.genre && song.genre.toLowerCase().includes(q))
    );
  });

  const handlePlayAll = () => {
    if (favoriteSongsList.length === 0) return;
    playSong(favoriteSongsList[0]);
  };

  const handleShufflePlay = () => {
    if (favoriteSongsList.length === 0) return;
    const randomIndex = Math.floor(Math.random() * favoriteSongsList.length);
    playSong(favoriteSongsList[randomIndex]);
  };

  return (
    <div className="flex-1 flex flex-col justify-between pt-4 md:pt-6 px-4 md:px-6 pb-6 overflow-hidden relative w-full h-full text-white select-none">
      {/* Top Header Banner with Tab Switcher */}
      <div className="flex flex-col gap-4 mb-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg ring-2 ring-white/20 ${
              activeTab === 'music'
                ? 'bg-gradient-to-br from-rose-500 via-pink-600 to-amber-500 shadow-rose-500/25'
                : activeTab === 'movies'
                ? 'bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-500 shadow-indigo-500/25'
                : 'bg-gradient-to-br from-purple-500 via-fuchsia-600 to-pink-500 shadow-purple-500/25'
            }`}>
              {activeTab === 'music' ? (
                <Heart className="w-6 h-6 text-white fill-white animate-pulse" />
              ) : activeTab === 'movies' ? (
                <Film className="w-6 h-6 text-white" />
              ) : (
                <Sparkles className="w-6 h-6 text-white" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white leading-tight flex items-center gap-2">
                My Library
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold border bg-white/10 border-white/20">
                  {activeTab === 'music'
                    ? `${favoriteSongsList.length} Tracks`
                    : activeTab === 'movies'
                    ? `${movieWatchlist.length} Movies`
                    : `${animationWatchlist.length} Anime & Animation`}
                </span>
              </h2>
              <p className="text-xs text-white/60">Your saved music, movie watchlist, and anime favorites.</p>
            </div>
          </div>

          {/* Action Buttons for Music */}
          {activeTab === 'music' && favoriteSongsList.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={handlePlayAll}
                className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs transition shadow-lg shadow-rose-500/30 flex items-center gap-1.5 hover:scale-105 active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-white" /> Play All
              </button>
              <button
                onClick={handleShufflePlay}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs transition flex items-center gap-1.5 hover:scale-105 active:scale-95"
              >
                <Shuffle className="w-3.5 h-3.5" /> Shuffle
              </button>
            </div>
          )}
        </div>

        {/* Library Sub-Tabs */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-2">
          <button
            onClick={() => setActiveTab('music')}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'music'
                ? 'bg-rose-500/25 text-rose-300 border border-rose-500/40 shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/10'
            }`}
          >
            <Disc className="w-3.5 h-3.5" /> Music ({favoriteSongsList.length})
          </button>

          <button
            onClick={() => setActiveTab('movies')}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'movies'
                ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-500/40 shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/10'
            }`}
          >
            <Film className="w-3.5 h-3.5" /> Movies ({movieWatchlist.length})
          </button>

          <button
            onClick={() => setActiveTab('animation')}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'animation'
                ? 'bg-purple-500/25 text-purple-300 border border-purple-500/40 shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Animation ({animationWatchlist.length})
          </button>
        </div>

        {/* Filter Search Input within Music */}
        {activeTab === 'music' && favoriteSongsList.length > 0 && (
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your favorite songs..."
              className="w-full bg-black/40 border border-white/15 rounded-full pl-10 pr-4 py-2 text-xs text-white placeholder-white/40 focus:outline-none focus:bg-black/60 focus:border-rose-400/50 transition shadow-inner"
            />
          </div>
        )}
      </div>

      {/* TAB 1: MUSIC CONTENT */}
      {activeTab === 'music' && (
        <>
          {favoriteSongsList.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 glass-panel rounded-3xl border border-white/15 text-center my-auto min-h-[380px]">
              <div className="w-20 h-20 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-4 shadow-2xl">
                <Heart className="w-10 h-10 text-rose-400 fill-rose-500/30" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">No liked tracks yet</h3>
              <p className="text-xs text-white/60 max-w-md mb-6 leading-relaxed">
                Tap the heart on any song to add it to your favorites.
              </p>
              <button
                onClick={() => {
                  setViewMode('music');
                  setActiveView('home');
                }}
                className="px-6 py-2.5 rounded-full bg-white text-black font-extrabold text-xs shadow-xl hover:bg-white/90 hover:scale-105 transition flex items-center gap-2"
              >
                <Disc className="w-4 h-4 text-black" /> Browse All Songs
              </button>
            </div>
          ) : filteredFavoriteSongs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 glass-panel rounded-3xl border border-white/15 text-center my-auto">
              <p className="text-sm font-semibold text-white/70">No favorite songs match &ldquo;{searchQuery}&rdquo;</p>
              <button
                onClick={() => setSearchQuery('')}
                className="mt-3 text-xs text-rose-400 hover:text-rose-300 underline font-medium"
              >
                Clear Search Filter
              </button>
            </div>
          ) : (
            <div className="flex-1 w-full overflow-y-auto pr-1 custom-scrollbar">
              {/* Mobile View */}
              <div className="block sm:hidden space-y-2.5 pb-24">
                {filteredFavoriteSongs.map((song) => {
                  const actualIndex = songsCatalog.findIndex((s) => s.id === song.id);
                  const isActive = actualIndex === activeSongIndex;

                  return (
                    <div
                      key={song.canonicalTrackId || song.id}
                      onClick={() => playSong(song)}
                      className={`flex items-center justify-between p-2.5 rounded-2xl transition active:scale-[0.99] gap-3 border cursor-pointer ${
                        isActive
                          ? 'bg-rose-950/30 border-rose-500/40 ring-1 ring-rose-500/30'
                          : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-black/40 border border-white/10 shadow-md">
                          <img
                            src={song.albumArt}
                            alt={song.title}
                            className="w-full h-full object-cover"
                          />
                          {isActive && isPlayingAudio && (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col min-w-0 flex-1">
                          <h4 className={`text-sm font-bold truncate leading-tight ${isActive ? 'text-rose-400' : 'text-white'}`}>
                            {song.title}
                          </h4>
                          <p className="text-xs text-white/50 truncate mt-0.5">
                            {song.artist} {song.album ? `• ${song.album}` : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSongFavorite(song.id);
                        }}
                        className="p-2 rounded-full text-rose-500 hover:text-rose-400 hover:bg-white/10 transition"
                      >
                        <Heart className="w-4 h-4 fill-rose-500" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Cards Grid */}
              <div className="hidden sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 pb-20">
                {filteredFavoriteSongs.map((song) => {
                  const actualIndex = songsCatalog.findIndex((s) => s.id === song.id);
                  const isActive = actualIndex === activeSongIndex;

                  return (
                    <div
                      key={song.canonicalTrackId || song.id}
                      onClick={() => playSong(song)}
                      className={`group relative rounded-3xl overflow-hidden p-3.5 flex flex-col justify-between cursor-pointer transition-all duration-300 transform hover:-translate-y-1.5 hover:scale-[1.02] shadow-xl border ${
                        isActive
                          ? 'border-rose-400/80 ring-2 ring-rose-400/40 bg-rose-950/20 shadow-rose-500/20'
                          : 'border-white/15 bg-white/5 hover:bg-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-2xl overflow-hidden mb-3 shadow-lg border border-white/10 bg-black/40">
                        <img
                          src={song.albumArt}
                          alt={song.title}
                          className="relative w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 z-0"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSongFavorite(song.id);
                          }}
                          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-rose-500/40 flex items-center justify-center text-rose-400 hover:text-white hover:bg-rose-600 transition shadow-md z-10"
                        >
                          <Heart className="w-4 h-4 fill-rose-500 text-rose-500 hover:fill-white" />
                        </button>
                      </div>

                      <div className="flex flex-col min-w-0 px-0.5">
                        <h4 className="text-xs font-extrabold text-white truncate leading-snug group-hover:text-rose-300 transition-colors">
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
        </>
      )}

      {/* TAB 2 & 3: MOVIES & ANIMATION WATCHLIST */}
      {(activeTab === 'movies' || activeTab === 'animation') && (
        <div className="flex-1 w-full overflow-y-auto pr-1 custom-scrollbar">
          {(activeTab === 'movies' ? movieWatchlist : animationWatchlist).length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 glass-panel rounded-3xl border border-white/15 text-center my-auto min-h-[380px]">
              <div className="w-20 h-20 rounded-full bg-white/5 border border-white/20 flex items-center justify-center mb-4 shadow-2xl">
                {activeTab === 'movies' ? (
                  <Film className="w-10 h-10 text-indigo-400" />
                ) : (
                  <Sparkles className="w-10 h-10 text-purple-400" />
                )}
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                Your {activeTab === 'movies' ? 'Movie' : 'Animation'} watchlist is empty
              </h3>
              <p className="text-xs text-white/60 max-w-md mb-6 leading-relaxed">
                Add movies or anime to your personal watchlist to stream them anytime.
              </p>
              <button
                onClick={() => {
                  setViewMode('movie');
                  setCategory(activeTab === 'movies' ? 'Movies' : 'Animation');
                  setActiveView('home');
                }}
                className="px-6 py-2.5 rounded-full bg-white text-black font-extrabold text-xs shadow-xl hover:bg-white/90 hover:scale-105 transition flex items-center gap-2"
              >
                {activeTab === 'movies' ? <Film className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                Browse {activeTab === 'movies' ? 'Movies' : 'Animation'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4 pb-20">
              {(activeTab === 'movies' ? movieWatchlist : animationWatchlist).map((item) => {
                const dummyItem: MovieItem = {
                  id: Number(item.tmdb_id),
                  title: item.title,
                  overview: '',
                  poster_path: item.poster_path,
                  backdrop_path: item.backdrop_path,
                  release_date: item.release_year ? `${item.release_year}-01-01` : '',
                  vote_average: Number(item.vote_average || 0),
                  genre_ids: activeTab === 'animation' ? [16] : [],
                  posterUrl: item.poster_path ? `${TMDB_POSTER_BASE_W342}${item.poster_path}` : null,
                  backdropUrl: null,
                  year: item.release_year || '',
                  rating: `${item.vote_average || '8.5'} ★`,
                  mediaType: item.media_type || (activeTab === 'animation' ? 'animation' : 'movie'),
                };

                return (
                  <div
                    key={`${item.media_type}-${item.tmdb_id}`}
                    onClick={() => setSelectedMedia(dummyItem)}
                    className="group relative flex flex-col gap-1.5 cursor-pointer select-none"
                  >
                    <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-white/5 border border-white/15 group-hover:border-white/40 transition duration-300 shadow-md">
                      {item.poster_path ? (
                        <img
                          src={`${TMDB_POSTER_BASE_W342}${item.poster_path}`}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-white/5">
                          <Film className="w-6 h-6 text-white/30 mb-1" />
                          <span className="text-[11px] font-bold text-white/70 line-clamp-2">{item.title}</span>
                        </div>
                      )}

                      {/* Remove from watchlist button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFromWatchlist(Number(item.tmdb_id), item.media_type || activeTab);
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 hover:bg-rose-600 text-white/80 hover:text-white transition shadow-lg"
                        title="Remove from My List"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-col px-0.5">
                      <h3 className="text-xs md:text-sm font-semibold text-white/90 group-hover:text-amber-400 line-clamp-1 transition">
                        {item.title}
                      </h3>
                      <p className="text-[10px] text-white/50">{item.release_year || '2024'}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedMedia && (
        <MediaDetailsModal
          movie={selectedMedia}
          isOpen={Boolean(selectedMedia)}
          onClose={() => {
            setSelectedMedia(null);
            loadWatchlists();
          }}
          onPlay={(movie, source, _season, _episode, serverId) => {
            setSelectedMedia(null);
            setActivePlayerState({ source, movie, serverId });
          }}
          onPlayTrailer={(movie, trailerKey) => {
            setSelectedMedia(null);
            setActivePlayerState({
              source: {
                kind: 'youtube',
                url: trailerKey,
                sourceName: 'Official Trailer',
                tmdbId: movie.id,
                mediaType: movie.mediaType,
                title: `${movie.title} (Trailer)`,
              },
              movie,
            });
          }}
        />
      )}

      {/* PLAYER */}
      {activePlayerState && (
        <MovieVideoPlayer
          source={activePlayerState.source}
          title={activePlayerState.movie.title}
          posterPath={activePlayerState.movie.poster_path}
          tmdbId={activePlayerState.movie.id}
          mediaType={activePlayerState.movie.mediaType || 'movie'}
          initialServerId={activePlayerState.serverId}
          onClose={() => setActivePlayerState(null)}
        />
      )}
    </div>
  );
};
