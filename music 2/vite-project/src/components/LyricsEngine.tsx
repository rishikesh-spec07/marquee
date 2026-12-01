import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { Music, Loader2, SlidersHorizontal, Plus, Minus, ArrowDown, Play, Sparkles } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { fetchLyricsForTrack, cancelLyricsFetch, TrackLyrics } from '../services/lyricsService';
import { playerCore, PlaybackClock, formatTime } from '../services/playerCore';
import type { LyricLine } from '../types';

interface LyricsEngineProps {
  onSeekTime?: (time: number) => void;
}

/**
 * Fast binary search for active lyric index based on authoritative timestamp.
 * Returns the greatest index where lyrics[index].time <= effectiveTime.
 */
export function findActiveLyricIndex(lyrics: LyricLine[], effectiveTime: number): number {
  if (!lyrics || lyrics.length === 0) return -1;
  if (effectiveTime < lyrics[0].time) return -1;

  let low = 0;
  let high = lyrics.length - 1;
  let result = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lyrics[mid].time <= effectiveTime) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}

export const LyricsEngine: React.FC<LyricsEngineProps> = ({ onSeekTime }) => {
  const { activeTrack, songsCatalog, activeSongIndex } = useMusicStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);

  const [trackLyrics, setTrackLyrics] = useState<TrackLyrics | null>(null);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState<boolean>(false);
  const [showSyncControls, setShowSyncControls] = useState<boolean>(false);
  const [isAutoScroll, setIsAutoScroll] = useState<boolean>(true);
  const [userScrolledAway, setUserScrolledAway] = useState<boolean>(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Authoritative Playback Clock subscription
  const [clock, setClock] = useState<PlaybackClock>(() => playerCore.getPlaybackClock());

  // Configurable lyric offset (default: 0s, persisted in localStorage)
  const [lyricsOffset, setLyricsOffset] = useState<number>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem('lyrics_sync_offset');
        if (saved !== null) {
          const val = parseFloat(saved);
          if (!isNaN(val)) return val;
        }
      }
    } catch (e) {}
    return 0;
  });

  const currentSong = activeTrack || songsCatalog[activeSongIndex];
  const canonicalId = currentSong?.canonicalTrackId || currentSong?.id;

  // Single Authoritative Clock Subscription
  useEffect(() => {
    const unsubscribe = playerCore.subscribeClock((newClock: PlaybackClock) => {
      setClock(newClock);
    });
    return unsubscribe;
  }, []);

  // Track change & lifecycle handling
  useEffect(() => {
    if (!currentSong) return;

    let isMounted = true;
    cancelLyricsFetch();
    setIsLoadingLyrics(true);
    setTrackLyrics(null);
    setUserScrolledAway(false);

    fetchLyricsForTrack(currentSong).then((lyricsData) => {
      if (!isMounted) return;

      const currentCanonical = currentSong.canonicalTrackId || currentSong.id;
      if (lyricsData && lyricsData.canonicalTrackId === currentCanonical) {
        setTrackLyrics(lyricsData);
      } else {
        setTrackLyrics(null);
      }
      setIsLoadingLyrics(false);
    });

    return () => {
      isMounted = false;
      cancelLyricsFetch();
    };
  }, [canonicalId]);

  const lines = useMemo(() => trackLyrics?.lines || [], [trackLyrics]);
  const isSynced = trackLyrics?.type === 'synced';

  // Calculate effective authoritative playback time with user offset
  const effectiveTime = Math.max(0, clock.currentTime + lyricsOffset);

  // Calculate active lyric index via exact binary search
  const activeIndex = useMemo(() => {
    if (!isSynced || lines.length === 0) return -1;
    return findActiveLyricIndex(lines, effectiveTime);
  }, [isSynced, lines, effectiveTime]);

  // Smooth Auto-Centering strictly confined to containerRef
  const scrollToActiveLine = useCallback(() => {
    if (isSynced && activeIndex >= 0 && activeLineRef.current && containerRef.current) {
      const container = containerRef.current;
      const line = activeLineRef.current;
      const targetScrollTop =
        line.offsetTop - container.offsetTop - container.clientHeight / 2 + line.clientHeight / 2;

      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: 'smooth'
      });
      setUserScrolledAway(false);
    }
  }, [activeIndex, isSynced]);

  // Auto-scroll when active index changes and auto-scroll is enabled
  useEffect(() => {
    if (isAutoScroll && !userScrolledAway) {
      scrollToActiveLine();
    }
  }, [activeIndex, isAutoScroll, userScrolledAway, scrollToActiveLine]);

  // Detect user manual scrolling
  const handleScroll = () => {
    if (!containerRef.current || !activeLineRef.current || !isSynced || activeIndex < 0) return;
    const container = containerRef.current;
    const line = activeLineRef.current;
    const targetScrollTop =
      line.offsetTop - container.offsetTop - container.clientHeight / 2 + line.clientHeight / 2;
    const diff = Math.abs(container.scrollTop - targetScrollTop);
    if (diff > 120) {
      setUserScrolledAway(true);
    } else {
      setUserScrolledAway(false);
    }
  };

  const handleAdjustOffset = (delta: number) => {
    const next = Math.round((lyricsOffset + delta) * 100) / 100;
    setLyricsOffset(next);
    try {
      localStorage.setItem('lyrics_sync_offset', String(next));
    } catch (e) {}
  };

  const handleResetOffset = () => {
    setLyricsOffset(0);
    try {
      localStorage.setItem('lyrics_sync_offset', '0');
    } catch (e) {}
  };

  const handleLineClick = (lineTime: number) => {
    if (!isSynced) return;
    playerCore.seekTo(lineTime);
    onSeekTime?.(lineTime);
    setUserScrolledAway(false);
  };

  if (!currentSong) return null;

  if (isLoadingLyrics) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[320px] text-center p-8 select-none my-auto">
        <Loader2 className="w-8 h-8 text-amber-300 animate-spin mb-3" />
        <span className="text-sm font-semibold text-white/70">Searching synced lyrics for "{currentSong.title}"...</span>
      </div>
    );
  }

  if (!trackLyrics || lines.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[320px] text-center p-8 select-none my-auto">
        <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-4 shadow-2xl backdrop-blur-md">
          <Music className="w-8 h-8 text-amber-300 animate-pulse" />
        </div>
        <h3 className="text-lg md:text-xl font-extrabold text-white mb-1.5 drop-shadow-md">
          Synced lyrics unavailable
        </h3>
        <p className="text-xs text-white/50 max-w-xs leading-relaxed font-medium">
          Lyrics for "{currentSong.title}" by {currentSong.artist} could not be synchronized automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full relative">
      {/* Top Status & Interactive Controls Bar */}
      <div className="flex items-center justify-between gap-3 mb-3 px-2 flex-wrap z-10">
        <div className="flex items-center gap-2">
          {isSynced ? (
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] uppercase tracking-wider font-extrabold text-emerald-300 shadow-sm flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Synced Lyrics
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-[10px] uppercase tracking-wider font-extrabold text-amber-300">
              Plain Lyrics
            </span>
          )}

          {isSynced && (
            <button
              onClick={() => {
                const next = !isAutoScroll;
                setIsAutoScroll(next);
                if (next) scrollToActiveLine();
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer glass-retina-pill ${
                isAutoScroll
                  ? 'text-emerald-300 border-emerald-400/40 bg-emerald-500/20'
                  : 'text-white/50'
              }`}
              title="Toggle Auto-Scroll"
            >
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>Auto-scroll {isAutoScroll ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {isSynced && (
            <button
              onClick={() => setShowSyncControls(!showSyncControls)}
              className={`p-1.5 px-2.5 rounded-full text-xs transition flex items-center gap-1.5 cursor-pointer glass-retina-pill ${
                showSyncControls || lyricsOffset !== 0
                  ? 'bg-white/20 border-white/40 text-white'
                  : 'text-white/60'
              }`}
              title="Adjust Lyric Synchronization"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="text-[11px] font-mono font-medium">
                {lyricsOffset >= 0 ? `+${lyricsOffset.toFixed(2)}` : lyricsOffset.toFixed(2)}s
              </span>
            </button>
          )}
        </div>

        {/* Sync Controls Dropdown/Panel */}
        {isSynced && showSyncControls && (
          <div className="flex items-center gap-1.5 bg-black/75 backdrop-blur-xl border border-white/20 px-2.5 py-1 rounded-xl text-xs shadow-xl animate-in fade-in duration-200">
            <span className="text-[10px] text-white/50 uppercase font-bold mr-1">Sync:</span>
            <button
              onClick={() => handleAdjustOffset(-0.5)}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-mono text-[11px] transition cursor-pointer"
              title="-0.50 seconds"
            >
              -0.5s
            </button>
            <button
              onClick={() => handleAdjustOffset(-0.25)}
              className="p-1 rounded bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="-0.25 seconds"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={handleResetOffset}
              className={`px-2 py-0.5 rounded font-mono text-[11px] transition cursor-pointer ${
                lyricsOffset === 0
                  ? 'bg-emerald-500/30 text-emerald-300 font-bold border border-emerald-400/40'
                  : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'
              }`}
              title="Reset offset to 0.00s"
            >
              0s
            </button>
            <button
              onClick={() => handleAdjustOffset(0.25)}
              className="p-1 rounded bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="+0.25 seconds"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              onClick={() => handleAdjustOffset(0.5)}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-mono text-[11px] transition cursor-pointer"
              title="+0.50 seconds"
            >
              +0.5s
            </button>
          </div>
        )}
      </div>

      {/* Main Lyrics Scroll Area */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex flex-col gap-4 overflow-y-auto max-h-[620px] pr-6 py-6 select-none scrollbar-none scroll-smooth relative"
        style={{
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)'
        }}
      >
        {lines.map((line, idx) => {
          const isActive = isSynced && idx === activeIndex;
          const isPast = isSynced && idx < activeIndex;
          const dist = isSynced ? Math.abs(idx - activeIndex) : 99;
          const isHovered = hoveredIdx === idx;

          // Stable unique React key
          const stableKey = `${canonicalId}-${line.time}-${idx}`;

          let lineClass =
            'px-5 py-3.5 rounded-2xl transition-all duration-300 font-bold text-lg md:text-xl text-white/70 leading-relaxed relative group cursor-pointer';

          if (isSynced) {
            if (isActive) {
              lineClass =
                'px-6 py-4 rounded-2xl cursor-pointer transition-all duration-300 font-black text-2xl md:text-3xl lg:text-[32px] text-white opacity-100 drop-shadow-[0_0_35px_rgba(255,255,255,0.95)] scale-[1.03] origin-left leading-snug my-2 bg-white/20 border border-white/30 shadow-[0_10px_35px_rgba(0,0,0,0.5)] backdrop-blur-xl relative';
            } else if (dist === 1) {
              lineClass =
                'px-5 py-3.5 rounded-2xl cursor-pointer transition-all duration-300 font-extrabold text-xl md:text-2xl text-white/65 opacity-65 hover:opacity-100 hover:text-white leading-relaxed origin-left hover:bg-white/10 hover:translate-x-1';
            } else if (isPast) {
              lineClass =
                'px-5 py-3 rounded-2xl cursor-pointer transition-all duration-300 font-bold text-lg md:text-xl text-white/40 opacity-40 hover:opacity-90 hover:text-white leading-relaxed origin-left hover:bg-white/5 hover:translate-x-1';
            } else {
              lineClass =
                'px-5 py-3 rounded-2xl cursor-pointer transition-all duration-300 font-bold text-lg md:text-xl text-white/25 opacity-25 hover:opacity-85 hover:text-white leading-relaxed origin-left hover:bg-white/5 hover:translate-x-1';
            }
          }

          return (
            <div
              key={stableKey}
              ref={isActive ? activeLineRef : null}
              onClick={() => handleLineClick(line.time)}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={lineClass}
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-3">
                  {/* Active Equalizer Soundwave Bars */}
                  {isActive && (
                    <span className="inline-flex items-end gap-1 mr-1 h-5 text-emerald-400 flex-shrink-0" title="Now Singing">
                      <span className="w-1 h-3.5 bg-emerald-400 rounded-full animate-bounce [animation-duration:500ms]" />
                      <span className="w-1 h-5 bg-emerald-300 rounded-full animate-bounce [animation-duration:750ms] [animation-delay:150ms]" />
                      <span className="w-1 h-4 bg-emerald-400 rounded-full animate-bounce [animation-duration:600ms] [animation-delay:300ms]" />
                    </span>
                  )}
                  <span>{line.text}</span>
                </div>

                {/* Interactive Hover Seek Preview Pill */}
                {isSynced && !isActive && isHovered && (
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 text-xs font-mono font-bold bg-white/20 text-white px-2.5 py-1 rounded-full flex items-center gap-1 shrink-0 ml-3">
                    <Play className="w-3 h-3 fill-white" />
                    {formatTime(line.time)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating "Jump to Current Lyric" Pill when scrolled away */}
      {isSynced && userScrolledAway && activeIndex >= 0 && (
        <button
          onClick={() => {
            setIsAutoScroll(true);
            scrollToActiveLine();
          }}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs shadow-[0_10px_30px_rgba(16,185,129,0.5)] flex items-center gap-2 cursor-pointer transition-all hover:scale-105 active:scale-95 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <ArrowDown className="w-4 h-4" />
          <span>Jump to current lyric</span>
        </button>
      )}
    </div>
  );
};
