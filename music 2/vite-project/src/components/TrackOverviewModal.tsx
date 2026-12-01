import React, { useEffect, useState } from 'react';
import { ChevronDown, Plus, Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Volume2, Mic, ListMusic, Heart, MoreHorizontal, ListPlus, FolderPlus, Sparkles, ExternalLink } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { LyricsEngine } from './LyricsEngine';
import { formatTime, musicPlayer } from '../services/playerCore';
import { MobileFullPlayer } from './mobile/MobileFullPlayer';
import { useIsMobile } from '../hooks/useIsMobile';
import { useLivingCover } from '../hooks/useLivingCover';
import { RunningColorGlassBackground } from './RunningColorGlassBackground';

export const TrackOverviewModal: React.FC = () => {
  const isMobile = useIsMobile();
  const {
    activeTrack,
    songsCatalog,
    activeSongIndex,
    isPlayingAudio,
    volume,
    isMuted,
    repeatMode,
    isShuffle,
    currentTime,
    duration,
    favoriteSongs,
    togglePlay,
    playNext,
    playPrev,
    setVolume,
    toggleMute,
    setRepeatMode,
    toggleShuffle,
    setCurrentTime,
    toggleSongFavorite,
    showFullPlayerModal,
    toggleFullPlayerModal,
    togglePlaylistsModal,
    openAddToPlaylistModal,
    toggleQueueModal,
    showToast
  } = useMusicStore();

  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const currentSong = activeTrack || songsCatalog[activeSongIndex] || null;
  const livingCover = useLivingCover(currentSong, isPlayingAudio, showFullPlayerModal);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showFullPlayerModal) {
        if (showMoreMenu) {
          setShowMoreMenu(false);
        } else {
          toggleFullPlayerModal();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showFullPlayerModal, showMoreMenu, toggleFullPlayerModal]);

  if (!showFullPlayerModal) return null;
  if (!currentSong) return null;

  const dominantBg = livingCover.dominantColor || currentSong.themeColor || '#4f46e5';
  const accentBg = livingCover.accentColor || currentSong.themeColor || '#ec4899';

  const isFav = favoriteSongs.has(currentSong.id);

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    musicPlayer.seek(val);
  };

  return (
    <>
      {/* Mobile Full Screen Player View */}
      {isMobile && (
        <div id="mobile-fullscreen-player-container" className="md:hidden">
          <MobileFullPlayer />
        </div>
      )}

      {/* Desktop / Tablet Full Screen VisionOS Container (768px+) */}
      {!isMobile && (
        <div
          id="desktop-now-playing-container"
          className="hidden md:flex fixed inset-0 w-screen h-screen min-h-screen z-[100] items-center justify-center p-4 lg:p-8 overflow-hidden select-none transition-all duration-300 animate-slide-up"
          onClick={() => setShowMoreMenu(false)}
        >
          {/* Running Color Glass Retina Engine (Under the Glass) */}
          <RunningColorGlassBackground
            dominantColor={dominantBg}
            accentColor={accentBg}
            albumArt={currentSong.albumArt}
            isPlaying={isPlayingAudio}
            intensity="immersive"
            className="absolute inset-0 pointer-events-none -z-10"
          />

          {/* Main Full-Screen VisionOS Glass Retina Panel */}
          <div className="relative w-full max-w-[1480px] h-[92vh] max-h-[920px] flex flex-col justify-between p-6 lg:p-10 z-10 overflow-hidden glass-retina-panel rounded-[36px]">
        
            {/* Top Bar Navigation (Floating Glass Retina Badges) */}
            <div className="flex items-center justify-between w-full z-20 relative">
              <button
                onClick={toggleFullPlayerModal}
                className="w-12 h-12 rounded-full glass-retina-pill flex items-center justify-center text-white shadow-2xl hover:scale-110 active:scale-95 cursor-pointer"
                title="Minimize Immersive Player (Esc)"
              >
                <ChevronDown className="w-6 h-6" />
              </button>

              <div className="flex items-center gap-3 relative">
                <button
                  onClick={() => openAddToPlaylistModal(currentSong)}
                  className="w-12 h-12 rounded-full glass-retina-pill flex items-center justify-center text-white shadow-2xl hover:scale-110 active:scale-95 cursor-pointer hover:border-emerald-400/50"
                  title="Add this song to Playlist"
                >
                  <Plus className="w-6 h-6" />
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowMoreMenu(!showMoreMenu);
                  }}
                  className={`w-12 h-12 rounded-full glass-retina-pill flex items-center justify-center text-white/80 hover:text-white shadow-2xl hover:scale-110 active:scale-95 cursor-pointer ${
                    showMoreMenu ? 'bg-white/20 border-white/40 text-white' : ''
                  }`}
                  title="More Options"
                >
                  <MoreHorizontal className="w-6 h-6" />
                </button>

            {/* Floating More Options Menu */}
            {showMoreMenu && (
              <div
                className="absolute right-0 top-14 z-50 w-60 bg-[#161722]/95 border border-white/20 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-2 flex flex-col gap-1 backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    openAddToPlaylistModal(currentSong);
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500/20 hover:text-emerald-300 rounded-xl transition cursor-pointer"
                >
                  <ListPlus className="w-4 h-4 text-emerald-400" />
                  Add to Playlist
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    togglePlaylistsModal();
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold text-white/90 hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 text-purple-400" />
                  View All Playlists
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    toggleQueueModal();
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold text-white/90 hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  <ListMusic className="w-4 h-4 text-amber-400" />
                  Open Queue
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(`${currentSong.title} - ${currentSong.artist}`);
                      showToast('Copied song info to clipboard', 'check');
                    }
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold text-white/90 hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  Copy Song Title
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    const ytId = currentSong.youtubeId || (currentSong.id?.startsWith('youtube:') ? currentSong.id.replace('youtube:', '') : null);
                    const url = ytId ? `https://www.youtube.com/watch?v=${ytId}` : `https://www.youtube.com/results?search_query=${encodeURIComponent(currentSong.title + ' ' + currentSong.artist)}`;
                    window.open(url, '_blank', 'noopener,noreferrer');
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 text-xs font-bold text-white/90 hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 text-red-400" />
                  Open on YouTube
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Center 2-Column Immersive Split Layout */}
        <div className="grid grid-cols-12 gap-8 lg:gap-16 flex-1 items-center overflow-hidden my-auto py-4">
          
          {/* Left Column: 2. Glowing Vinyl / 3D Artwork Card & 3. Frosted Controls */}
          <div className="col-span-12 lg:col-span-5 flex flex-col items-center lg:items-start gap-6 max-w-[420px] mx-auto lg:mx-0 w-full">
            
            {/* Glowing 3D Artwork Card with Levitation Floating Animation */}
            <div
              className={`relative w-full aspect-square max-w-[360px] rounded-[28px] overflow-hidden border border-white/20 group transition-all duration-700 ${
                isPlayingAudio ? 'animate-artwork-float' : ''
              }`}
              style={{
                boxShadow: `0 25px 60px rgba(0, 0, 0, 0.8), 0 0 50px ${dominantBg}66, inset 0 1px 1px rgba(255, 255, 255, 0.25)`
              }}
            >
              <img
                src={currentSong.albumArt}
                alt={currentSong.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                onError={(e) => {
                  e.currentTarget.src = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';
                }}
              />
            </div>

            {/* Song Meta Title & Heart Favorite Action & Add to Playlist */}
            <div className="flex items-center justify-between w-full max-w-[360px] pt-1 gap-2">
              <div className="flex flex-col min-w-0 pr-1">
                <h2 className="text-2xl lg:text-3xl font-extrabold text-white truncate leading-tight drop-shadow-lg tracking-tight">
                  {currentSong.title}
                </h2>
                <p className="text-sm text-white/75 font-semibold truncate leading-tight mt-1">
                  {currentSong.artist}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={() => toggleSongFavorite(currentSong.id)}
                  className="w-10 h-10 rounded-full glass-retina-pill flex items-center justify-center text-white/80 hover:text-rose-400 transition cursor-pointer flex-shrink-0"
                  title={isFav ? "Remove from Favorites" : "Add to Favorites"}
                >
                  <Heart className={`w-5 h-5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>

                <button
                  onClick={() => openAddToPlaylistModal(currentSong)}
                  className="h-10 px-3.5 rounded-full glass-retina-pill flex items-center gap-2 text-white hover:text-emerald-300 transition cursor-pointer flex-shrink-0"
                  title="Add to Playlist"
                >
                  <ListPlus className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold tracking-tight">Add to Playlist</span>
                </button>
              </div>
            </div>

            {/* 3. Progress Scrubber with Glowing Gradient Fill */}
            {(() => {
              const totalSecs = (duration && Number.isFinite(duration) && duration > 0) ? duration : (currentSong?.duration || 0);
              const progressPercent = totalSecs > 0 ? Math.min(100, Math.max(0, (currentTime / totalSecs) * 100)) : 0;
              return (
                <div className="flex flex-col gap-2 w-full max-w-[360px]">
                  <div className="flex items-center gap-3 w-full">
                    <span className="text-xs text-white/60 font-mono w-10">{formatTime(currentTime)}</span>
                    <div className="relative flex-1 flex items-center">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        value={progressPercent}
                        onChange={handleScrub}
                        className="w-full accent-white h-1.5 bg-white/20 rounded-full cursor-pointer shadow-inner"
                      />
                    </div>
                    <span className="text-xs text-white/60 font-mono w-10 text-right">{formatTime(totalSecs)}</span>
                  </div>
                </div>
              );
            })()}

            {/* 3. Sleek Glass-Retina Media Playback Controls Pod */}
            <div className="flex items-center justify-between w-full max-w-[360px] p-2 rounded-3xl glass-retina-card">
              <button
                onClick={toggleShuffle}
                className={`p-2.5 rounded-full transition cursor-pointer ${isShuffle ? 'text-amber-300 bg-white/20' : 'text-white/60 hover:text-white'}`}
                title="Shuffle Mode"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                onClick={playPrev}
                className="p-2 text-white/80 hover:text-white hover:scale-110 transition cursor-pointer"
                title="Previous Track"
              >
                <SkipBack className="w-6 h-6 fill-white" />
              </button>

              {/* Glowing Pure White Circle Play/Pause Button */}
              <button
                onClick={togglePlay}
                className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center transition-all duration-300 cursor-pointer hover:scale-110 active:scale-95 shadow-[0_0_30px_rgba(255,255,255,0.7),0_0_60px_rgba(255,255,255,0.3)]"
                title={isPlayingAudio ? 'Pause' : 'Play'}
              >
                {isPlayingAudio ? (
                  <Pause className="w-6 h-6 fill-black" />
                ) : (
                  <Play className="w-6 h-6 fill-black ml-1" />
                )}
              </button>

              <button
                onClick={playNext}
                className="p-2 text-white/80 hover:text-white hover:scale-110 transition cursor-pointer"
                title="Next Track"
              >
                <SkipForward className="w-6 h-6 fill-white" />
              </button>

              <button
                onClick={() => {
                  if (repeatMode === 'off') setRepeatMode('all');
                  else if (repeatMode === 'all') setRepeatMode('one');
                  else setRepeatMode('off');
                }}
                className={`p-2.5 rounded-full transition cursor-pointer ${repeatMode !== 'off' ? 'text-amber-300 bg-white/20' : 'text-white/60 hover:text-white'}`}
                title="Repeat Mode"
              >
                <Repeat className="w-5 h-5" />
              </button>
            </div>

            {/* Bottom Utility Bar (Volume Slider | Live Lyrics Toggle | Queue) */}
            <div className="flex items-center justify-between w-full max-w-[360px] pt-2 border-t border-white/10">
              <div className="flex items-center gap-2">
                <button onClick={toggleMute} className="text-white/60 hover:text-white transition cursor-pointer">
                  <Volume2 className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  className="w-20 accent-white h-1 bg-white/20 rounded-full cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  className="px-3 py-1.5 rounded-full glass-retina-pill text-white text-xs font-bold transition flex items-center gap-1.5 shadow-lg"
                  title="Live Synced Lyrics"
                >
                  <Mic className="w-3.5 h-3.5 text-amber-300" /> Sing Lyrics
                </button>
                <button
                  onClick={toggleQueueModal}
                  className="p-2 text-white/60 hover:text-white transition cursor-pointer glass-retina-pill rounded-full"
                  title="Playback Queue"
                >
                  <ListMusic className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 4. Right Column: Interactive Apple Music Style Synced Lyrics */}
          <div className="col-span-12 lg:col-span-7 flex flex-col justify-center h-full max-h-[660px] overflow-hidden pr-2">
            <LyricsEngine onSeekTime={(t) => musicPlayer.seekTo(t)} />
          </div>
        </div>
      </div>
    </div>
      )}
    </>
  );
};
