import React, { useState, useMemo, useRef } from 'react';
import {
  Play,
  Pause,
  Shuffle,
  Heart,
  MoreHorizontal,
  Clock,
  Trash2,
  Plus,
  ArrowLeft,
  Music,
  Check,
  Search,
  Edit2,
  Sparkles,
  Volume2
} from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { formatTime } from '../services/playerCore';
import { enrichPlaylistTrack } from '../services/youtubeResolver';
import type { Song } from '../types';

export const SpotifyPlaylistView: React.FC = () => {
  const {
    playlists,
    selectedPlaylistId,
    setActiveView,
    editPlaylist,
    removePlaylist,
    removeSongFromPlaylist,
    addSongToPlaylist,
    playPlaylist,
    songsCatalog,
    activeTrack,
    isPlayingAudio,
    togglePlay,
    favoriteSongs,
    toggleSongFavorite,
    userProfile,
    showToast
  } = useMusicStore();

  const [searchFilter, setSearchFilter] = useState('');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState('');
  const [showOptionsDropdown, setShowOptionsDropdown] = useState(false);
  const [recommendSearch, setRecommendSearch] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const recommendSectionRef = useRef<HTMLDivElement>(null);

  // Find the selected playlist
  const currentPlaylist = useMemo(() => {
    return playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;
  }, [playlists, selectedPlaylistId]);

  // Resolve raw playlist songs into rich, fully playable Song objects
  const resolvedPlaylistSongs: Song[] = useMemo(() => {
    if (!currentPlaylist) return [];
    return (currentPlaylist.songs || []).map((item) => enrichPlaylistTrack(item, songsCatalog));
  }, [currentPlaylist, songsCatalog]);


  // Filter songs by inline table filter
  const displayedSongs = useMemo(() => {
    if (!searchFilter.trim()) return resolvedPlaylistSongs;
    const q = searchFilter.toLowerCase();
    return resolvedPlaylistSongs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        (s.album && s.album.toLowerCase().includes(q))
    );
  }, [resolvedPlaylistSongs, searchFilter]);

  // Total duration in seconds and formatted
  const totalDurationSecs = useMemo(() => {
    return resolvedPlaylistSongs.reduce((acc, song) => acc + (song.duration || 180), 0);
  }, [resolvedPlaylistSongs]);

  const formattedTotalDuration = useMemo(() => {
    const hrs = Math.floor(totalDurationSecs / 3600);
    const mins = Math.floor((totalDurationSecs % 3600) / 60);
    const secs = Math.floor(totalDurationSecs % 60);
    if (hrs > 0) {
      return `${hrs} hr ${mins} min`;
    }
    return `${mins} min ${secs} sec`;
  }, [totalDurationSecs]);

  // Check if currently playing song belongs to this playlist
  const isThisPlaylistPlaying = useMemo(() => {
    if (!isPlayingAudio || !activeTrack || !currentPlaylist) return false;
    const trackId = activeTrack.canonicalTrackId || activeTrack.id;
    return resolvedPlaylistSongs.some(
      (s) => (s.canonicalTrackId || s.id) === trackId
    );
  }, [isPlayingAudio, activeTrack, currentPlaylist, resolvedPlaylistSongs]);

  // Playlist cover art
  const coverArt = useMemo(() => {
    if (currentPlaylist?.coverArt) return currentPlaylist.coverArt;
    if (resolvedPlaylistSongs.length > 0 && resolvedPlaylistSongs[0].albumArt) {
      return resolvedPlaylistSongs[0].albumArt;
    }
    return null;
  }, [currentPlaylist, resolvedPlaylistSongs]);

  // Recommended tracks for adding to this playlist
  const recommendedTracks = useMemo(() => {
    const playlistSongIds = new Set(
      resolvedPlaylistSongs.map((s) => s.canonicalTrackId || s.id)
    );
    let pool = songsCatalog.filter(
      (s) => !playlistSongIds.has(s.canonicalTrackId || s.id)
    );

    if (recommendSearch.trim()) {
      const q = recommendSearch.toLowerCase();
      pool = pool.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          (s.album && s.album.toLowerCase().includes(q))
      );
    }
    return pool.slice(0, 10);
  }, [resolvedPlaylistSongs, songsCatalog, recommendSearch]);

  const handleStartTitleEdit = () => {
    if (!currentPlaylist) return;
    setEditedTitle(currentPlaylist.name);
    setIsEditingTitle(true);
  };

  const handleSaveTitleEdit = () => {
    if (!currentPlaylist) return;
    const trimmed = editedTitle.trim();
    if (trimmed && trimmed !== currentPlaylist.name) {
      editPlaylist(currentPlaylist.id, trimmed);
      showToast(`Renamed to "${trimmed}"`, 'check');
    }
    setIsEditingTitle(false);
  };

  const handlePlaySong = (song: Song) => {
    if (!currentPlaylist || resolvedPlaylistSongs.length === 0) return;
    const trueIndex = resolvedPlaylistSongs.findIndex(
      (s) => (s.canonicalTrackId || s.id) === (song.canonicalTrackId || song.id)
    );
    const safeIndex = trueIndex >= 0 ? trueIndex : 0;
    playPlaylist({ ...currentPlaylist, songs: resolvedPlaylistSongs }, safeIndex);
  };

  const handlePlayFromIndex = (index: number) => {
    if (!currentPlaylist || resolvedPlaylistSongs.length === 0) return;
    const safeIndex = Math.max(0, Math.min(index, resolvedPlaylistSongs.length - 1));
    playPlaylist({ ...currentPlaylist, songs: resolvedPlaylistSongs }, safeIndex);
  };

  const handleToggleMainPlay = () => {
    if (!currentPlaylist || resolvedPlaylistSongs.length === 0) {
      showToast('Add songs to play this playlist', 'info');
      recommendSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (isThisPlaylistPlaying) {
      togglePlay();
    } else {
      playPlaylist({ ...currentPlaylist, songs: resolvedPlaylistSongs }, 0);
    }
  };

  const handleShufflePlay = () => {
    if (!currentPlaylist || resolvedPlaylistSongs.length === 0) return;
    const shuffled = [...resolvedPlaylistSongs].sort(() => Math.random() - 0.5);
    playPlaylist({ ...currentPlaylist, songs: shuffled }, 0);
  };


  const handleDeletePlaylist = () => {
    if (!currentPlaylist) return;
    if (window.confirm(`Are you sure you want to delete "${currentPlaylist.name}"?`)) {
      removePlaylist(currentPlaylist.id);
      setActiveView('profile');
    }
  };

  if (!currentPlaylist) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-white select-none">
        <Music className="w-16 h-16 text-white/30 mb-4 animate-pulse" />
        <h2 className="text-xl font-bold mb-2">No Playlist Selected</h2>
        <p className="text-sm text-white/50 mb-6">Create or select a playlist to view its songs.</p>
        <button
          onClick={() => setActiveView('profile')}
          className="px-6 py-2.5 rounded-full bg-gradient-to-br from-zinc-100 via-slate-300 to-zinc-400 text-black font-bold text-sm hover:scale-105 transition"
        >
          Go to My Playlists
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 h-full w-full overflow-y-auto custom-scrollbar select-none text-white relative flex flex-col bg-gradient-to-b from-[#16181c] via-[#0e1013] to-[#07080a]">
      {/* Grey-Black-Silver Gradient Banner Header */}
      <div className="relative w-full pt-6 pb-8 px-6 md:px-8 bg-gradient-to-br from-[#3f444d] via-[#1d2026] to-[#0b0c0f] flex flex-col justify-end border-b border-white/10">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between mb-6 z-10">
          <button
            onClick={() => setActiveView('profile')}
            className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/90 border border-white/10 flex items-center justify-center text-white/80 hover:text-white transition hover:scale-105 shadow-md cursor-pointer"
            title="Back to Profile"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-white/40 tracking-wider uppercase">
              Spotify Style Playlist
            </span>
          </div>
        </div>

        {/* Hero Section */}
        <div className="flex flex-col md:flex-row items-center md:items-end gap-6 z-10">
          {/* Playlist Artwork */}
          <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-lg overflow-hidden shadow-[0_16px_36px_rgba(0,0,0,0.6)] border border-white/10 flex-shrink-0 bg-gradient-to-br from-[#202530] to-[#0c0e14] flex items-center justify-center group relative">
            {coverArt ? (
              <img
                src={coverArt}
                alt={currentPlaylist.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-white/30 space-y-2">
                <Music className="w-16 h-16 text-white/20" />
                <span className="text-[10px] font-bold tracking-wider uppercase">Empty Playlist</span>
              </div>
            )}
            <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition duration-300" />
          </div>

          {/* Playlist Metadata Info */}
          <div className="flex-1 min-w-0 flex flex-col justify-end text-center md:text-left">
            <span className="text-xs font-bold tracking-widest text-white/80 uppercase mb-1">
              Playlist
            </span>

            {/* Editable Title */}
            {isEditingTitle ? (
              <div className="flex items-center gap-2 my-1">
                <input
                  type="text"
                  value={editedTitle}
                  onChange={(e) => setEditedTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTitleEdit();
                    if (e.key === 'Escape') setIsEditingTitle(false);
                  }}
                  autoFocus
                  className="text-2xl sm:text-4xl lg:text-5xl font-black bg-white/10 border border-white/30 rounded-xl px-3 py-1 text-white outline-none focus:border-slate-300 w-full"
                />
                <button
                  onClick={handleSaveTitleEdit}
                  className="px-4 py-2 rounded-xl bg-gradient-to-br from-zinc-100 via-slate-300 to-zinc-400 text-black font-bold text-xs hover:scale-105 transition"
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 group my-1 justify-center md:justify-start">
                <h1
                  onClick={handleStartTitleEdit}
                  className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-none drop-shadow-md truncate cursor-pointer hover:text-slate-300 transition-colors"
                  title="Click to rename"
                >
                  {currentPlaylist.name}
                </h1>
                <button
                  onClick={handleStartTitleEdit}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition"
                  title="Rename Playlist"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Description */}
            <p className="text-xs text-white/60 mt-2 line-clamp-2">
              {currentPlaylist.description ||
                'Continuous back-to-back playback playlist created with Wavelength.'}
            </p>

            {/* Sub Meta: Creator, Track Count, Duration */}
            <div className="flex items-center justify-center md:justify-start gap-2 text-xs font-semibold text-white/80 mt-3 flex-wrap">
              <div className="flex items-center gap-1.5">
                <img
                  src={
                    userProfile.avatarUrl ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
                  }
                  alt={userProfile.name}
                  className="w-5 h-5 rounded-full object-cover border border-white/20"
                />
                <span className="text-white font-bold">{userProfile.name || 'You'}</span>
              </div>
              <span>•</span>
              <span>
                {resolvedPlaylistSongs.length}{' '}
                {resolvedPlaylistSongs.length === 1 ? 'song' : 'songs'}
              </span>
              {resolvedPlaylistSongs.length > 0 && (
                <>
                  <span>•</span>
                  <span className="text-white/60 font-normal">{formattedTotalDuration}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Playlist Body & Controls */}
      <div className="flex-1 px-6 md:px-8 py-6 space-y-6">
        {/* Action Bar (Silver Play Button, Shuffle, More) */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-5">
            {/* Silver Play Button */}
            <button
              onClick={handleToggleMainPlay}
              className="w-14 h-14 rounded-full bg-gradient-to-br from-zinc-100 via-slate-300 to-zinc-400 hover:from-white hover:to-slate-300 text-black flex items-center justify-center shadow-[0_8px_20px_rgba(203,213,225,0.22)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
              title={isThisPlaylistPlaying ? 'Pause Playlist' : 'Play Full Playlist Back-to-Back'}
            >
              {isThisPlaylistPlaying ? (
                <Pause className="w-6 h-6 fill-black text-black" />
              ) : (
                <Play className="w-6 h-6 ml-0.5 fill-black text-black" />
              )}
            </button>

            {/* Shuffle Button */}
            <button
              onClick={handleShufflePlay}
              className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white/70 hover:text-slate-200 hover:scale-105 transition cursor-pointer"
              title="Shuffle & Play Playlist"
            >
              <Shuffle className="w-5 h-5" />
            </button>

            {/* Quick Add Songs Button */}
            <button
              onClick={() => {
                recommendSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                setTimeout(() => searchInputRef.current?.focus(), 300);
              }}
              className="px-4 py-2 rounded-full border border-white/20 hover:border-slate-300/70 bg-white/5 hover:bg-white/10 text-xs font-bold text-white hover:text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
              title="Add more songs"
            >
              <Plus className="w-4 h-4" /> Add Songs
            </button>

            {/* More Options Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowOptionsDropdown(!showOptionsDropdown)}
                className="w-9 h-9 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition cursor-pointer"
                title="More options"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {showOptionsDropdown && (
                <div className="absolute left-0 mt-2 w-48 bg-[#282828] border border-white/10 rounded-xl shadow-2xl py-1 z-30 animate-in fade-in zoom-in-95 duration-150">
                  <button
                    onClick={() => {
                      setShowOptionsDropdown(false);
                      handleStartTitleEdit();
                    }}
                    className="w-full px-4 py-2 text-left text-xs text-white hover:bg-white/10 flex items-center gap-2.5 transition"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Rename Playlist
                  </button>
                  <button
                    onClick={() => {
                      setShowOptionsDropdown(false);
                      handleDeletePlaylist();
                    }}
                    className="w-full px-4 py-2 text-left text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Playlist
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Quick Table Filter Search Input */}
          {resolvedPlaylistSongs.length > 5 && (
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter in playlist..."
                className="w-full bg-white/5 hover:bg-white/10 border border-white/10 rounded-full pl-9 pr-3 py-1.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-white/30 transition"
              />
            </div>
          )}
        </div>

        {/* Tracks Table */}
        {resolvedPlaylistSongs.length === 0 ? (
          /* Empty Playlist State */
          <div className="py-12 border border-dashed border-white/15 rounded-2xl flex flex-col items-center justify-center text-center p-6 bg-white/[0.02]">
            <div className="w-14 h-14 rounded-full bg-white/5 flex items-center justify-center mb-3">
              <Music className="w-7 h-7 text-white/30" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">Your playlist is empty</h3>
            <p className="text-xs text-white/50 max-w-sm mb-4">
              Search and add your favorite tracks below to start building your personal soundtrack.
            </p>
            <button
              onClick={() => {
                recommendSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                setTimeout(() => searchInputRef.current?.focus(), 300);
              }}
              className="px-5 py-2 rounded-full bg-gradient-to-br from-zinc-100 via-slate-300 to-zinc-400 text-black font-bold text-xs hover:scale-105 transition shadow-lg flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 fill-black" /> Find Songs to Add
            </button>
          </div>
        ) : (
          <div className="w-full">
            {/* Table Header */}
            <div className="grid grid-cols-12 px-4 py-2 border-b border-white/10 text-[11px] font-bold text-white/50 uppercase tracking-wider items-center">
              <div className="col-span-1 text-center">#</div>
              <div className="col-span-6 md:col-span-5">Title</div>
              <div className="hidden md:block md:col-span-4">Album</div>
              <div className="col-span-5 md:col-span-2 flex items-center justify-end pr-2 gap-4">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Track Rows */}
            <div className="divide-y divide-white/[0.03] mt-1">
              {displayedSongs.map((song, idx) => {
                const songId = song.canonicalTrackId || song.id;
                const isCurrentActive =
                  activeTrack && (activeTrack.canonicalTrackId || activeTrack.id) === songId;
                const isCurrentPlaying = isCurrentActive && isPlayingAudio;
                const isFav = favoriteSongs.has(song.id);

                return (
                  <div
                    key={`${songId}-${idx}`}
                    onClick={() => handlePlaySong(song)}
                    className={`grid grid-cols-12 px-4 py-2.5 rounded-lg items-center transition-colors duration-150 group cursor-pointer ${
                      isCurrentActive
                        ? 'bg-white/10'
                        : 'hover:bg-white/5'
                    }`}
                  >
                    {/* Column 1: Index or Play Indicator */}
                    <div className="col-span-1 flex items-center justify-center text-xs font-semibold">
                      {isCurrentPlaying ? (
                        <div className="flex items-end gap-[2px] h-3.5">
                          <span className="w-[3px] h-full bg-slate-200 rounded-full animate-bounce" />
                          <span className="w-[3px] h-2/3 bg-slate-200 rounded-full animate-bounce [animation-delay:0.15s]" />
                          <span className="w-[3px] h-4/5 bg-slate-200 rounded-full animate-bounce [animation-delay:0.3s]" />
                        </div>
                      ) : (
                        <>
                          <span className={`group-hover:hidden ${isCurrentActive ? 'text-slate-200' : 'text-white/50'}`}>
                            {idx + 1}
                          </span>
                          <Play className="w-3.5 h-3.5 fill-white text-white hidden group-hover:block ml-0.5" />
                        </>
                      )}
                    </div>

                    {/* Column 2: Artwork & Title & Artist */}
                    <div className="col-span-6 md:col-span-5 flex items-center gap-3 min-w-0 pr-2">
                      <div className="w-10 h-10 rounded overflow-hidden flex-shrink-0 bg-black/40 border border-white/10 relative">
                        <img
                          src={
                            song.albumArt ||
                            'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100&auto=format&fit=crop&q=80'
                          }
                          alt={song.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex flex-col">
                        <span
                          className={`text-xs font-bold truncate leading-tight ${
                            isCurrentActive ? 'text-slate-200' : 'text-white group-hover:text-slate-200'
                          }`}
                        >
                          {song.title}
                        </span>
                        <span className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
                          {song.artist}
                        </span>
                      </div>
                    </div>

                    {/* Column 3: Album */}
                    <div className="hidden md:block md:col-span-4 min-w-0 pr-4">
                      <span className="text-xs text-white/50 truncate block hover:underline hover:text-white/80">
                        {song.album || currentPlaylist.name}
                      </span>
                    </div>

                    {/* Column 4: Duration & Row Actions */}
                    <div className="col-span-5 md:col-span-2 flex items-center justify-end gap-3 text-xs text-white/50">
                      {/* Heart Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSongFavorite(song.id);
                        }}
                        className="p-1 rounded-full text-white/40 hover:text-rose-400 hover:scale-110 transition cursor-pointer"
                        title="Favorite"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                      </button>

                      {/* Duration */}
                      <span className="font-mono text-[11px] w-9 text-right">
                        {formatTime(song.duration || 195)}
                      </span>

                      {/* Remove from Playlist Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSongFromPlaylist(currentPlaylist.id, songId);
                        }}
                        className="p-1 rounded-full text-white/30 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        title="Remove from playlist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SPOTIFY-STYLE RECOMMENDED SECTION */}
        <div ref={recommendSectionRef} className="pt-8 border-t border-white/10 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-slate-300" /> Recommended Songs
              </h3>
              <p className="text-xs text-white/50">
                Quickly add top tracks directly into "{currentPlaylist.name}"
              </p>
            </div>

            {/* Search Input for Recommendations */}
            <div className="relative w-full md:w-72">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={recommendSearch}
                onChange={(e) => setRecommendSearch(e.target.value)}
                placeholder="Search tracks to add..."
                className="w-full bg-white/5 hover:bg-white/10 border border-white/10 rounded-full pl-9 pr-3 py-1.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-slate-300/60 transition"
              />
            </div>
          </div>

          <div className="divide-y divide-white/[0.04] bg-white/[0.02] border border-white/5 rounded-2xl overflow-hidden">
            {recommendedTracks.length === 0 ? (
              <div className="p-6 text-center text-xs text-white/40">
                No matching tracks found to add.
              </div>
            ) : (
              recommendedTracks.map((recSong) => {
                const recId = recSong.canonicalTrackId || recSong.id;
                const isAlreadyAdded = resolvedPlaylistSongs.some(
                  (s) => (s.canonicalTrackId || s.id) === recId
                );

                return (
                  <div
                    key={recId}
                    className="flex items-center justify-between p-3 hover:bg-white/5 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={recSong.albumArt}
                        alt={recSong.title}
                        className="w-10 h-10 rounded object-cover flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate leading-tight">
                          {recSong.title}
                        </p>
                        <p className="text-[11px] text-white/50 truncate leading-tight mt-0.5">
                          {recSong.artist}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] font-mono text-white/40 hidden sm:inline">
                        {formatTime(recSong.duration || 180)}
                      </span>

                      {isAlreadyAdded ? (
                        <span className="px-3 py-1 rounded-full text-xs font-bold text-slate-200 border border-slate-300/30 bg-white/10 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Added
                        </span>
                      ) : (
                        <button
                          onClick={() => addSongToPlaylist(currentPlaylist.id, recSong)}
                          className="px-3.5 py-1 rounded-full text-xs font-bold border border-white/20 hover:border-slate-200 hover:bg-gradient-to-br hover:from-zinc-100 hover:to-slate-300 hover:text-black text-white transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
