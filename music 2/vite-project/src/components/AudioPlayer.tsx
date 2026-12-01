import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Shuffle,
  Repeat,
  Heart,
  Sliders,
  Loader2,
  Infinity,
  ListPlus
} from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { musicPlayer, formatTime } from '../services/playerCore';
import { PlayerDebugPanel } from './PlayerDebugPanel';
import { MarqueeWaveLogo } from './MarqueeWaveLogo';
import { MobileMiniPlayer } from './mobile/MobileMiniPlayer';
import { useIsMobile } from '../hooks/useIsMobile';

export const AudioPlayer: React.FC = () => {
  const {
    appSettings,
    activeTrack,
    songsCatalog,
    activeSongIndex,
    isPlayingAudio,
    hasPlaybackStarted,
    volume,
    isMuted,
    repeatMode,
    isShuffle,
    currentTime,
    duration,
    audioState,
    loadingTrack,
    favoriteSongs,
    togglePlay,
    playNext,
    playPrev,
    setVolume,
    toggleMute,
    setRepeatMode,
    toggleShuffle,
    toggleSongFavorite,
    toggleEqualizer,
    openFullPlayerModal,
    isContinuousPlayEnabled,
    toggleContinuousPlay,
    openAddToPlaylistModal
  } = useMusicStore();

  const isMobile = useIsMobile();
  const hasStarted = hasPlaybackStarted || isPlayingAudio || currentTime > 0;
  const currentSong = activeTrack || songsCatalog[activeSongIndex];

  if (!hasStarted || !currentSong) return null;

  const isFav = favoriteSongs.has(currentSong.id);
  // Ensure duration is read from authentic loaded media (guarded against stale/zero values)
  const totalSecs = (duration && Number.isFinite(duration) && duration > 0) ? duration : (currentSong.duration || 0);
  const progressPercent = totalSecs > 0 ? Math.min(100, Math.max(0, (currentTime / totalSecs) * 100)) : 0;

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    musicPlayer.seek(val);
  };

  return (
    <>
      {/* Mobile Floating Mini Player */}
      {isMobile && (
        <div id="mobile-mini-player-container" className="md:hidden">
          <MobileMiniPlayer />
        </div>
      )}

      {/* Desktop / Tablet Floating Player Bar (768px+) */}
      {!isMobile && (
        <div id="desktop-player-bar" className="hidden md:block fixed bottom-4 left-1/2 -translate-x-1/2 w-[95%] max-w-[1440px] z-50 animate-in fade-in slide-in-from-bottom-6 duration-300">
      <PlayerDebugPanel />

      <div className="relative glass-retina-floating-bar rounded-full px-6 py-3 shadow-[0_25px_60px_rgba(0,0,0,0.95)] flex items-center justify-between gap-4 overflow-hidden">
        {/* Ambient multi-color glow */}
        <div className="absolute inset-0 bg-gradient-to-r from-purple-900/10 via-rose-900/5 to-transparent pointer-events-none -z-10" />

        {/* Track Thumbnail & Metadata Info - Consistent Square Aspect Ratio */}
        <div className="flex items-center gap-3 min-w-0 w-64">
          <div
            onClick={openFullPlayerModal}
            className="flex items-center gap-3 min-w-0 cursor-pointer group flex-1"
            title="Click to view Immersive Player & Synced Lyrics"
          >
            <div className="relative w-12 h-12 rounded-full aspect-square overflow-hidden shadow-lg border border-white/10 group-hover:scale-105 transition flex-shrink-0 bg-black/40">
              <img
                src={currentSong.albumArt}
                alt={currentSong.title}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.src = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';
                }}
              />
              {(audioState === 'buffering' || Boolean(loadingTrack)) && (
                <div className="absolute inset-0 bg-black/75 rounded-full flex items-center justify-center p-1 backdrop-blur-xs">
                  <MarqueeWaveLogo isPlaying={true} height={16} />
                </div>
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <h4 className="text-sm font-bold text-white truncate leading-tight group-hover:text-amber-300 transition">
                {currentSong.title}
              </h4>
              <span className="text-xs text-white/60 truncate leading-tight mt-0.5 group-hover:text-white/80 transition">
                {currentSong.artist}
              </span>
            </div>
          </div>
          <button
            onClick={() => toggleSongFavorite(currentSong.id)}
            className="ml-2 text-white/50 hover:text-rose-400 transition"
            title="Toggle Favorite"
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
          <button
            onClick={() => openAddToPlaylistModal(currentSong)}
            className="ml-1 text-white/50 hover:text-emerald-400 transition"
            title="Add to Playlist"
          >
            <ListPlus className="w-4 h-4" />
          </button>
        </div>

        {/* Animated Music M Moving Waves Logo inside the Player Bar */}
        <div
          onClick={openFullPlayerModal}
          className="hidden md:flex items-center justify-center px-2 shrink-0 cursor-pointer group hover:scale-105 transition-transform"
          title="Marquee Live Audio Engine"
        >
          <MarqueeWaveLogo
            themeColor={appSettings?.artistThemeColor || '#1DB954'}
            isPlaying={isPlayingAudio}
            height={26}
          />
        </div>

        {/* Center Controls & Progress Scrub Bar */}
        <div className="flex flex-col items-center flex-1 max-w-xl gap-1">
          <div className="flex items-center gap-4">
            <button
              onClick={toggleShuffle}
              className={`p-1.5 rounded-full transition ${isShuffle ? 'text-amber-400 bg-white/10' : 'text-white/50 hover:text-white'}`}
              title="Shuffle"
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button onClick={playPrev} className="text-white/70 hover:text-white transition" title="Previous Track">
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={togglePlay}
              className="w-11 h-11 rounded-full text-black flex items-center justify-center shadow-lg hover:scale-105 transition relative bg-white"
              title={isPlayingAudio ? 'Pause' : 'Play'}
            >
              {audioState === 'buffering' || Boolean(loadingTrack) ? (
                <div className="flex items-center justify-center scale-90">
                  <MarqueeWaveLogo isPlaying={true} height={14} />
                </div>
              ) : isPlayingAudio ? (
                <Pause className="w-5 h-5 fill-black" />
              ) : (
                <Play className="w-5 h-5 fill-black ml-0.5" />
              )}
            </button>
            <button onClick={playNext} className="text-white/70 hover:text-white transition" title="Next Track">
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                if (repeatMode === 'off') setRepeatMode('all');
                else if (repeatMode === 'all') setRepeatMode('one');
                else setRepeatMode('off');
              }}
              className={`p-1.5 rounded-full transition ${repeatMode !== 'off' ? 'text-amber-400 bg-white/10' : 'text-white/50 hover:text-white'}`}
              title="Repeat Mode"
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3 w-full">
            <span className="text-[10px] text-white/50 font-mono w-9 text-right">{formatTime(currentTime)}</span>
            <input
              type="range"
              min="0"
              max="100"
              step="0.1"
              value={progressPercent}
              onChange={handleScrub}
              className="flex-1 accent-white h-1 bg-white/20 rounded-full cursor-pointer"
            />
            <span className="text-[10px] text-white/50 font-mono w-9">{formatTime(totalSecs)}</span>
          </div>
        </div>

        {/* Right Tools & Volume */}
        <div className="flex items-center gap-3 w-64 justify-end">
          <button
            onClick={toggleContinuousPlay}
            className={`p-1.5 rounded-full transition ${
              isContinuousPlayEnabled
                ? 'text-emerald-400 bg-emerald-500/10 hover:text-emerald-300'
                : 'text-white/30 hover:text-white/60'
            }`}
            title={`Continuous Autoplay: ${isContinuousPlayEnabled ? 'ON (Non-stop back-to-back)' : 'OFF'}`}
          >
            <Infinity className="w-4 h-4" />
          </button>
          <button onClick={toggleEqualizer} className="text-white/60 hover:text-white transition" title="Spatial EQ">
            <Sliders className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 border-l border-white/15 pl-3">
            <button onClick={toggleMute} className="text-white/60 hover:text-white transition" title="Mute/Unmute">
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-16 accent-white h-1 bg-white/20 rounded-full cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
      )}
    </>
  );
};
