import React from 'react';
import { Play, Pause, SkipForward, Heart } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import { MarqueeWaveLogo } from '../MarqueeWaveLogo';

export const MobileMiniPlayer: React.FC = () => {
  const {
    activeTrack,
    songsCatalog,
    activeSongIndex,
    isPlayingAudio,
    hasPlaybackStarted,
    currentTime,
    duration,
    audioState,
    loadingTrack,
    favoriteSongs,
    togglePlay,
    playNext,
    toggleSongFavorite,
    openFullPlayerModal,
    showFullPlayerModal,
    appSettings
  } = useMusicStore();

  const currentSong = activeTrack || songsCatalog[activeSongIndex];
  const hasStarted = hasPlaybackStarted || isPlayingAudio || currentTime > 0;

  // Don't render if full player is open or no track has started
  if (showFullPlayerModal || !hasStarted || !currentSong) {
    return null;
  }

  const isFav = favoriteSongs.has(currentSong.id);
  const totalSecs = (duration && Number.isFinite(duration) && duration > 0) ? duration : (currentSong.duration || 0);
  const progressPercent = totalSecs > 0 ? Math.min(100, Math.max(0, (currentTime / totalSecs) * 100)) : 0;
  const isLoading = audioState === 'buffering' || Boolean(loadingTrack);

  return (
    <div
      id="mobile-mini-player"
      onClick={openFullPlayerModal}
      className="fixed left-4 right-4 z-[45] rounded-2xl glass-retina-floating-bar overflow-hidden cursor-pointer active:scale-[0.99] transition-all select-none shadow-[0_16px_40px_rgba(0,0,0,0.95)]"
      style={{
        bottom: 'calc(var(--nav-h, 60px) + 12px + env(safe-area-inset-bottom, 0px))',
        height: 'var(--mini-h, 64px)'
      }}
      title="Tap to open full player"
    >
      {/* Thin Progress Line on the Top Edge */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/10">
        <div
          className="h-full bg-white transition-all duration-200"
          style={{
            width: `${progressPercent}%`,
            backgroundColor: appSettings?.artistThemeColor || '#ffffff'
          }}
        />
      </div>

      <div className="h-full px-3 flex items-center justify-between gap-3 pt-0.5">
        {/* Left: Round Artwork with Loader Inside */}
        <div className="relative w-11 h-11 rounded-full overflow-hidden shrink-0 border border-white/15 bg-black/40 shadow-md">
          <img
            src={currentSong.albumArt}
            alt={currentSong.title}
            className="w-full h-full object-cover"
            onError={(e) => {
              e.currentTarget.src = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';
            }}
          />
          {isLoading && (
            <div className="absolute inset-0 bg-black/70 flex items-center justify-center p-1">
              <MarqueeWaveLogo isPlaying={true} height={14} />
            </div>
          )}
        </div>

        {/* Middle: Title & Artist (one line each with ellipsis) */}
        <div className="flex flex-col min-w-0 flex-1 pr-1">
          <span className="text-xs font-bold text-white truncate leading-tight">
            {currentSong.title}
          </span>
          <span className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
            {currentSong.artist}
          </span>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
          {/* Heart Button */}
          <button
            onClick={() => toggleSongFavorite(currentSong.id)}
            className="p-1.5 text-white/60 hover:text-rose-400 active:scale-90 transition"
            title={isFav ? 'Remove Favorite' : 'Save Favorite'}
            aria-label="Favorite"
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>

          {/* Large White Circular Play/Pause Button */}
          <button
            onClick={togglePlay}
            className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-md active:scale-90 transition cursor-pointer"
            title={isPlayingAudio ? 'Pause' : 'Play'}
            aria-label={isPlayingAudio ? 'Pause' : 'Play'}
          >
            {isLoading ? (
              <MarqueeWaveLogo isPlaying={true} height={12} />
            ) : isPlayingAudio ? (
              <Pause className="w-4 h-4 fill-black" />
            ) : (
              <Play className="w-4 h-4 fill-black ml-0.5" />
            )}
          </button>

          {/* Next Button */}
          <button
            onClick={playNext}
            className="p-1.5 text-white/70 hover:text-white active:scale-90 transition cursor-pointer"
            title="Next Track"
            aria-label="Next Track"
          >
            <SkipForward className="w-5 h-5 fill-white/80" />
          </button>
        </div>
      </div>
    </div>
  );
};
