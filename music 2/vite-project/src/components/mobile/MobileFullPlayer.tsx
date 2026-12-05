import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { getTrackFallbackArtwork } from '../../services/musicService';
import {
  ChevronDown,
  Plus,
  MoreHorizontal,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Heart,
  Volume2,
  VolumeX,
  Mic,
  ListMusic,
  SlidersHorizontal,
  Music,
  Loader2,
  Sparkles,
  ListPlus,
  ExternalLink
} from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import { formatTime, musicPlayer, playerCore, PlaybackClock } from '../../services/playerCore';
import { fetchLyricsForTrack, TrackLyrics } from '../../services/lyricsService';
import { findActiveLyricIndex } from '../LyricsEngine';
import { useLivingCover } from '../../hooks/useLivingCover';
import { RunningColorGlassBackground } from '../RunningColorGlassBackground';
import type { LyricLine } from '../../types';

export const MobileFullPlayer: React.FC = () => {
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
    toggleSongFavorite,
    showFullPlayerModal,
    toggleFullPlayerModal,
    openAddToPlaylistModal,
    toggleQueueModal,
    showToast
  } = useMusicStore();

  const currentSong = activeTrack || songsCatalog[activeSongIndex];

  // Living Cover hook
  const livingCover = useLivingCover(currentSong, isPlayingAudio, showFullPlayerModal);

  // Lyrics state
  const [trackLyrics, setTrackLyrics] = useState<TrackLyrics | null>(null);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [showOffsetControls, setShowOffsetControls] = useState(false);
  const [lyricsOffset, setLyricsOffset] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('lyrics_sync_offset');
      if (saved !== null) {
        const val = parseFloat(saved);
        if (!isNaN(val)) return val;
      }
    } catch {}
    return 0;
  });

  const [clock, setClock] = useState<PlaybackClock>(() => playerCore.getPlaybackClock());
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [liteMode, setLiteMode] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const el = titleRef.current;
      if (el && el.getBoundingClientRect().height === 0) {
        setLiteMode(true);
        showToast('Lite mode enabled', 'info');
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [currentSong?.id]);
  const lyricsSectionRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);

  // Authoritative Playback Clock subscription
  useEffect(() => {
    const unsub = playerCore.subscribeClock((newClock: PlaybackClock) => {
      setClock(newClock);
    });
    return unsub;
  }, []);

  // Fetch lyrics when track changes
  useEffect(() => {
    if (!currentSong || !showFullPlayerModal) return;

    let isMounted = true;
    setIsLoadingLyrics(true);
    setTrackLyrics(null);

    fetchLyricsForTrack(currentSong).then((res) => {
      if (!isMounted) return;
      setTrackLyrics(res);
      setIsLoadingLyrics(false);
    });

    return () => {
      isMounted = false;
    };
  }, [currentSong?.id, showFullPlayerModal]);

  // Active lyric line index
  const activeLyricIdx = useMemo(() => {
    if (!trackLyrics?.lines || trackLyrics.lines.length === 0) return -1;
    const effectiveTime = clock.currentTime - lyricsOffset;
    return findActiveLyricIndex(trackLyrics.lines, effectiveTime);
  }, [trackLyrics?.lines, clock.currentTime, lyricsOffset]);

  // Auto-scroll active lyric ONLY if user has manually scrolled down to lyrics section
  useEffect(() => {
    if (activeLyricIdx >= 0 && activeLineRef.current && containerRef.current) {
      // Screen 1 is 100svh. Never pull the page down to lyrics unless user is already scrolled to lyrics
      const isViewingLyrics = containerRef.current.scrollTop >= window.innerHeight * 0.45;
      if (!isViewingLyrics) return;

      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [activeLyricIdx]);

  if (!showFullPlayerModal || !currentSong) return null;

  const isFav = favoriteSongs.has(currentSong.id);
  const totalSecs = (duration && Number.isFinite(duration) && duration > 0) ? duration : (currentSong.duration || 0);
  const progressPercent = totalSecs > 0 ? Math.min(100, Math.max(0, (currentTime / totalSecs) * 100)) : 0;

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    musicPlayer.seek(val);
  };

  const handleScrollToLyrics = () => {
    lyricsSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAdjustOffset = (delta: number) => {
    setLyricsOffset((prev) => {
      const next = Math.round((prev + delta) * 10) / 10;
      try {
        localStorage.setItem('lyrics_sync_offset', next.toString());
      } catch {}
      return next;
    });
  };

  const dominantBg = livingCover.dominantColor || currentSong.themeColor || '#1c1917';
  const accentColor = livingCover.accentColor || '#ffffff';

  return (
    <div
      ref={containerRef}
      id="mobile-fullscreen-player"
      className="fixed inset-0 z-[100] w-full overflow-y-auto overscroll-y-contain text-white select-none"
      style={{
        height: 'var(--app-height, 100%)',
        background: `linear-gradient(180deg, ${dominantBg}dd 0%, #0a0b10 55%, #07080f 100%)`,
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        WebkitOverflowScrolling: 'touch'
      }}
    >

      {/* =========================================================================
          SCREEN 1: NOW PLAYING VIEW (Exactly 100svh)
          Equal left/right padding, nothing clipped on right or bottom
          ========================================================================= */}
      <div
        className="w-full flex flex-col justify-between px-5 py-4 shrink-0"
        style={{
          minHeight: '100svh',
          height: '100svh'
        }}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between w-full shrink-0">
          <button
            onClick={toggleFullPlayerModal}
            className="w-10 h-10 rounded-full glass-retina-pill active:scale-95 flex items-center justify-center text-white transition cursor-pointer"
            title="Collapse Player"
            aria-label="Collapse Player"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          <span className="text-xs uppercase font-extrabold tracking-widest text-white/70">
            NOW PLAYING
          </span>

          <div className="flex items-center gap-2 relative">
            <button
              onClick={() => openAddToPlaylistModal(currentSong)}
              className="w-10 h-10 rounded-full glass-retina-pill active:scale-95 flex items-center justify-center text-white transition cursor-pointer"
              title="Add to Playlist"
              aria-label="Add to Playlist"
            >
              <Plus className="w-5 h-5" />
            </button>

            <button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className="w-10 h-10 rounded-full glass-retina-pill active:scale-95 flex items-center justify-center text-white transition cursor-pointer"
              title="More Options"
              aria-label="More Options"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            {/* Options Popup */}
            {showMoreMenu && (
              <div
                className="absolute right-0 top-12 z-50 w-52 bg-[#161722]/95 border border-white/20 rounded-2xl p-2 shadow-2xl backdrop-blur-xl flex flex-col gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    openAddToPlaylistModal(currentSong);
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10 rounded-xl"
                >
                  <ListPlus className="w-4 h-4 text-emerald-400" />
                  Add to Playlist
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    toggleQueueModal();
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10 rounded-xl"
                >
                  <ListMusic className="w-4 h-4 text-amber-400" />
                  View Queue
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    const ytId = currentSong.youtubeId || (currentSong.id?.startsWith('youtube:') ? currentSong.id.replace('youtube:', '') : null);
                    const url = ytId ? `https://www.youtube.com/watch?v=${ytId}` : `https://www.youtube.com/results?search_query=${encodeURIComponent(currentSong.title + ' ' + currentSong.artist)}`;
                    window.open(url, '_blank', 'noopener,noreferrer');
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10 rounded-xl"
                >
                  <ExternalLink className="w-4 h-4 text-red-400" />
                  Open on YouTube
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Center Album Artwork (width min(100%, 52svh), square, centered) */}
        <div className="flex-1 flex items-center justify-center my-auto py-2">
          <div
            className={`aspect-square rounded-3xl overflow-hidden border border-white/20 shadow-2xl relative transition-transform ${
              livingCover.isAnimated && !liteMode ? 'animate-artwork-float' : ''
            }`}
            style={{
              width: 'min(100%, 48svh)',
              maxWidth: '340px',
              boxShadow: `0 20px 50px rgba(0,0,0,0.85), 0 0 40px ${dominantBg}55`
            }}
          >
            <img
              src={currentSong.albumArt || getTrackFallbackArtwork(currentSong.title, currentSong.artist)}
              alt={currentSong.title}
              decoding="async"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = getTrackFallbackArtwork(currentSong.title, currentSong.artist);
              }}
            />
          </div>
        </div>

        {/* Song Meta (Title, Artist & Heart) */}
        <div className="flex items-center justify-between w-full pt-1 mb-2">
          <div className="flex flex-col min-w-0 pr-3">
            <h2
              ref={titleRef}
              className="text-xl sm:text-2xl font-black text-white truncate leading-tight tracking-tight"
            >
              {currentSong.title}
            </h2>
            <p className="text-sm font-semibold text-white/70 truncate leading-tight mt-1">
              {currentSong.artist}
            </p>
          </div>

          <button
            onClick={() => toggleSongFavorite(currentSong.id)}
            className="w-11 h-11 rounded-full bg-white/10 border border-white/15 flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
            title={isFav ? 'Remove Favorite' : 'Save Favorite'}
            aria-label="Favorite"
          >
            <Heart className={`w-5 h-5 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-white/70'}`} />
          </button>
        </div>

        {/* Progress Scrubber Row: [0:00] [bar] [total] */}
        <div className="flex flex-col gap-1 w-full mb-3">
          <div className="flex items-center gap-3 w-full">
            <span className="text-[11px] font-mono text-white/50 w-9 text-left">
              {formatTime(currentTime)}
            </span>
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
            <span className="text-[11px] font-mono text-white/50 w-9 text-right">
              {formatTime(totalSecs)}
            </span>
          </div>
        </div>

        {/* Frosted Playback Controls Pill: shuffle, previous, large white play/pause, next, repeat */}
        <div className="w-full h-18 px-4 rounded-full glass-retina-card shadow-xl flex items-center justify-between gap-2 mb-3">
          <button
            onClick={toggleShuffle}
            className={`p-2 rounded-full transition active:scale-90 ${
              isShuffle ? 'text-amber-400 bg-white/15' : 'text-white/50'
            }`}
            title="Shuffle"
            aria-label="Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            onClick={playPrev}
            className="p-2 text-white/80 active:scale-90 transition"
            title="Previous Track"
            aria-label="Previous Track"
          >
            <SkipBack className="w-6 h-6 fill-white" />
          </button>

          {/* Large White Circular Play/Pause Button */}
          <button
            onClick={togglePlay}
            className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_25px_rgba(255,255,255,0.7)] active:scale-90 transition cursor-pointer"
            title={isPlayingAudio ? 'Pause' : 'Play'}
            aria-label={isPlayingAudio ? 'Pause' : 'Play'}
          >
            {isPlayingAudio ? (
              <Pause className="w-6 h-6 fill-black" />
            ) : (
              <Play className="w-6 h-6 fill-black ml-1" />
            )}
          </button>

          <button
            onClick={playNext}
            className="p-2 text-white/80 active:scale-90 transition"
            title="Next Track"
            aria-label="Next Track"
          >
            <SkipForward className="w-6 h-6 fill-white" />
          </button>

          <button
            onClick={() => {
              if (repeatMode === 'off') setRepeatMode('all');
              else if (repeatMode === 'all') setRepeatMode('one');
              else setRepeatMode('off');
            }}
            className={`p-2 rounded-full transition active:scale-90 ${
              repeatMode !== 'off' ? 'text-amber-400 bg-white/15' : 'text-white/50'
            }`}
            title="Repeat Mode"
            aria-label="Repeat Mode"
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Utility Row: Volume Slider, "Sing Lyrics" Pill, Queue Icon */}
        <div className="flex items-center justify-between w-full pt-1 pb-1 border-t border-white/10">
          {/* Volume Slider */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="text-white/60 active:scale-90 transition"
              title="Mute/Unmute"
              aria-label="Mute/Unmute"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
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

          <div className="flex items-center gap-3">
            {/* Sing Lyrics Pill */}
            <button
              onClick={handleScrollToLyrics}
              className="px-3.5 py-1.5 rounded-full bg-white/15 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition shadow-sm"
              title="Sing Lyrics"
            >
              <Mic className="w-3.5 h-3.5 text-amber-300" />
              <span>Sing Lyrics</span>
            </button>

            {/* Queue Icon */}
            <button
              onClick={toggleQueueModal}
              className="p-2 text-white/70 active:scale-90 transition"
              title="Queue"
              aria-label="Queue"
            >
              <ListMusic className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Bottom Chevron Hint for Lyrics */}
        <button
          onClick={handleScrollToLyrics}
          className="flex flex-col items-center justify-center pt-1 pb-1 text-white/40 active:scale-95 transition cursor-pointer"
          title="Scroll down for Lyrics"
        >
          <span className="text-[10px] uppercase font-bold tracking-widest text-white/50">
            LYRICS
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-amber-400 animate-bounce" />
        </button>
      </div>

      {/* =========================================================================
          SCREEN 2: LYRICS SECTION (Scroll Down)
          Synced lyrics, active line highlighted & auto-scrolled, tap-to-seek,
          "Align lyrics" & +/-0.5s offset controls, living cover toggle
          ========================================================================= */}
      <div
        ref={lyricsSectionRef}
        id="mobile-lyrics-section"
        className="w-full px-5 py-8 flex flex-col justify-start bg-[#07080f]/95"
        style={{ minHeight: 'var(--app-height, 100%)' }}
      >
        {/* Lyrics Toolbar */}
        <div className="flex items-center justify-between pb-4 border-b border-white/15 mb-6">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-amber-400" />
            <span className="text-sm font-extrabold uppercase tracking-wider text-white">
              Live Lyrics
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowOffsetControls(!showOffsetControls)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                showOffsetControls
                  ? 'bg-amber-400 text-black border-amber-400'
                  : 'bg-white/10 text-white/70 border-white/15'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3 inline mr-1" />
              Align
            </button>

          </div>
        </div>

        {/* Sync Offset Controls */}
        {showOffsetControls && (
          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/10 border border-white/15 mb-5 animate-in fade-in">
            <span className="text-xs text-white/70 font-semibold">Lyrics Sync Offset</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleAdjustOffset(-0.5)}
                className="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-mono font-bold active:scale-95"
              >
                -0.5s
              </button>
              <span className="text-xs font-mono font-bold w-14 text-center">
                {lyricsOffset >= 0 ? `+${lyricsOffset.toFixed(1)}s` : `${lyricsOffset.toFixed(1)}s`}
              </span>
              <button
                onClick={() => handleAdjustOffset(+0.5)}
                className="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-mono font-bold active:scale-95"
              >
                +0.5s
              </button>
            </div>
          </div>
        )}

        {/* Lyrics Content */}
        {isLoadingLyrics ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 text-white/50">
            <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
            <span className="text-xs">Loading lyrics...</span>
          </div>
        ) : trackLyrics?.lines && trackLyrics.lines.length > 0 ? (
          <div className="flex flex-col gap-6 py-6 pb-32">
            {trackLyrics.lines.map((line: LyricLine, index: number) => {
              const isActive = trackLyrics.type === 'synced' && index === activeLyricIdx;
              return (
                <div
                  key={index}
                  ref={isActive ? activeLineRef : null}
                  onClick={() => {
                    if (trackLyrics.type === 'synced') {
                      playerCore.seekTo(Math.max(0, line.time));
                      showToast(`Seek to ${formatTime(line.time)}`, 'play');
                    }
                  }}
                  className={`transition-all duration-300 transform select-none ${
                    trackLyrics.type === 'synced' ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isActive
                      ? 'text-white text-xl sm:text-2xl font-black scale-[1.02] drop-shadow-[0_0_15px_rgba(255,255,255,0.7)] opacity-100'
                      : 'text-white/40 text-base sm:text-lg font-semibold hover:text-white/80 opacity-60'
                  }`}
                >
                  {line.text}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-24 gap-3 text-center text-white/50">
            <Music className="w-10 h-10 text-white/20" />
            <h3 className="text-base font-bold text-white/80">Lyrics Not Available</h3>
            <p className="text-xs text-white/40 max-w-xs">
              We couldn't locate synced lyrics for this song. Enjoy the audio!
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
