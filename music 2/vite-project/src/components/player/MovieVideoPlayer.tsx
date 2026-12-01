import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Sliders,
  Captions,
  Settings,
  ArrowLeft,
  Tv,
  Film,
  ExternalLink,
  ShieldCheck,
  Check,
  Sparkles,
  Server,
  ChevronDown,
  Info,
} from 'lucide-react';
import type { PlaybackSource } from '../../services/playbackResolver';
import { MOVIE_SERVERS, MovieServer, DEFAULT_MOVIE_SERVER } from '../../services/movieServers';
import { musicPlayer } from '../../services/playerCore';
import { useMusicStore } from '../../store/useMusicStore';
import { apiUrl } from '../../services/apiClient';

interface MovieVideoPlayerProps {
  source?: PlaybackSource;
  title: string;
  posterPath?: string | null;
  tmdbId?: number | string;
  mediaType?: 'movie' | 'tv' | 'animation';
  season?: number;
  episode?: number;
  initialServerId?: string;
  onClose: () => void;
  onNextEpisode?: () => void;
  hasNextEpisode?: boolean;
}

const PLAYBACK_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

export const MovieVideoPlayer: React.FC<MovieVideoPlayerProps> = ({
  source,
  title,
  posterPath,
  tmdbId,
  mediaType,
  season = 1,
  episode = 1,
  initialServerId,
  onClose,
  onNextEpisode,
  hasNextEpisode,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const effectiveTmdbId = tmdbId || source?.tmdbId || 0;
  const effectiveMediaType = mediaType || source?.mediaType || 'movie';

  // Server selection state
  const [selectedServer, setSelectedServer] = useState<MovieServer>(() => {
    if (initialServerId) {
      const found = MOVIE_SERVERS.find((s) => s.id === initialServerId);
      if (found) return found;
    }
    return DEFAULT_MOVIE_SERVER;
  });

  // Mode: server (embed), native (HTML5/HLS), or youtube (trailer)
  const [playerMode, setPlayerMode] = useState<'server' | 'native' | 'youtube'>(() => {
    if (initialServerId) return 'server';
    if (source?.kind === 'youtube') return 'youtube';
    if (source?.kind === 'licensed_file' || source?.kind === 'internet_archive') return 'native';
    return 'server';
  });

  const [serverNotice, setServerNotice] = useState<string | null>(null);

  // Playback state (for native player)
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1.0);
  const [showSpeedMenu, setShowSpeedMenu] = useState<boolean>(false);
  const [showQualityMenu, setShowQualityMenu] = useState<boolean>(false);
  const [availableQualities, setAvailableQualities] = useState<string[]>(['Auto', '1080p', '720p', '480p']);
  const [selectedQuality, setSelectedQuality] = useState<string>('Auto');
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPosition, setHoverPosition] = useState<number>(0);
  const [resumePrompt, setResumePrompt] = useState<{ position: number; visible: boolean }>({ position: 0, visible: false });

  const controlsTimeoutRef = useRef<any>(null);
  const progressSaveTimerRef = useRef<any>(null);

  // 1. Separate audio: pause background music immediately when video player mounts
  useEffect(() => {
    if (useMusicStore.getState().isPlayingAudio) {
      musicPlayer.togglePlay();
    }
  }, []);

  // Format seconds to hh:mm:ss
  const formatTime = (seconds: number): string => {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
      return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Save watch progress to backend & local fallback
  const saveProgress = useCallback((pos: number, dur: number) => {
    if (pos <= 0 || dur <= 0 || !effectiveTmdbId) return;

    try {
      const localKey = `marquee_watch_progress_${effectiveTmdbId}_${effectiveMediaType}_${season || 0}_${episode || 0}`;
      localStorage.setItem(localKey, JSON.stringify({ pos, dur, time: Date.now() }));
    } catch (e) {}

    fetch(apiUrl('/api/progress'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tmdb_id: effectiveTmdbId,
        media_type: effectiveMediaType,
        season: season || null,
        episode: episode || null,
        position_seconds: Math.round(pos),
        duration_seconds: Math.round(dur),
        title,
        poster_path: posterPath || null,
      }),
    }).catch(() => {});
  }, [effectiveTmdbId, effectiveMediaType, season, episode, title, posterPath]);

  // Load saved progress on mount
  useEffect(() => {
    let active = true;

    async function loadResume() {
      if (!effectiveTmdbId) return;
      let savedSeconds = 0;

      try {
        const localKey = `marquee_watch_progress_${effectiveTmdbId}_${effectiveMediaType}_${season || 0}_${episode || 0}`;
        const raw = localStorage.getItem(localKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.pos > 10) savedSeconds = parsed.pos;
        }
      } catch (e) {}

      try {
        const res = await fetch(apiUrl(`/api/progress?tmdb_id=${effectiveTmdbId}&media_type=${effectiveMediaType}`));
        if (res.ok) {
          const data = await res.json();
          if (data.progress?.position_seconds > 10) {
            savedSeconds = Math.max(savedSeconds, data.progress.position_seconds);
          }
        }
      } catch (e) {}

      if (active && savedSeconds > 10) {
        setResumePrompt({ position: savedSeconds, visible: true });
      }
    }

    loadResume();
    return () => { active = false; };
  }, [effectiveTmdbId, effectiveMediaType, season, episode]);

  // Setup video stream (HLS vs native MP4) when in native mode
  useEffect(() => {
    if (playerMode !== 'native' || !source) return;
    const video = videoRef.current;
    if (!video) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (source.url.includes('.m3u8')) {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, autoStartLoad: true });
        hlsRef.current = hls;
        hls.loadSource(source.url);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          if (data.levels && data.levels.length > 0) {
            const qualities = ['Auto', ...data.levels.map((l) => `${l.height}p`)];
            setAvailableQualities(qualities);
          }
          video.play().catch(() => setIsPlaying(false));
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = source.url;
        video.play().catch(() => setIsPlaying(false));
      }
    } else {
      video.src = source.url;
      video.load();
      video.play().catch(() => setIsPlaying(false));
    }

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist: source.sourceName,
        album: 'MARQUEE Cinema',
        artwork: posterPath ? [{ src: `https://image.tmdb.org/t/p/w500${posterPath}`, sizes: '500x750', type: 'image/jpeg' }] : [],
      });

      navigator.mediaSession.setActionHandler('play', () => {
        video.play();
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        video.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        video.currentTime = Math.max(0, video.currentTime - 10);
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        video.currentTime = Math.min(video.duration, video.currentTime + 10);
      });
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
      }
    };
  }, [playerMode, source, title, posterPath]);

  // Periodic watch progress recording every 15s (for native player)
  useEffect(() => {
    if (playerMode !== 'native') return;
    progressSaveTimerRef.current = setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) {
        saveProgress(videoRef.current.currentTime, videoRef.current.duration);
      }
    }, 15000);

    return () => {
      if (progressSaveTimerRef.current) clearInterval(progressSaveTimerRef.current);
    };
  }, [playerMode, saveProgress]);

  // Cleanup on exit
  const handleExit = () => {
    if (videoRef.current) {
      saveProgress(videoRef.current.currentTime, videoRef.current.duration);
    }
    onClose();
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.key === 'Escape') {
        handleExit();
        return;
      }

      if (playerMode === 'native') {
        const video = videoRef.current;
        if (!video) return;

        switch (e.key.toLowerCase()) {
          case ' ':
          case 'k':
            e.preventDefault();
            togglePlay();
            break;
          case 'arrowleft':
          case 'j':
            e.preventDefault();
            video.currentTime = Math.max(0, video.currentTime - 10);
            break;
          case 'arrowright':
          case 'l':
            e.preventDefault();
            video.currentTime = Math.min(video.duration, video.currentTime + 10);
            break;
          case 'arrowup':
            e.preventDefault();
            handleVolumeChange(Math.min(1.0, volume + 0.1));
            break;
          case 'arrowdown':
            e.preventDefault();
            handleVolumeChange(Math.max(0.0, volume - 0.1));
            break;
          case 'm':
            e.preventDefault();
            toggleMute();
            break;
          case 'f':
            e.preventDefault();
            toggleFullscreen();
            break;
          default:
            break;
        }
      } else {
        if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          toggleFullscreen();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playerMode, volume, isPlaying, isMuted]);

  // Controls auto-hide timer
  const handleMouseMove = () => {
    setControlsVisible(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      setControlsVisible(false);
      setShowSpeedMenu(false);
      setShowQualityMenu(false);
    }, 3500);
  };

  const handleSelectServer = (srv: MovieServer) => {
    setSelectedServer(srv);
    setPlayerMode('server');
    setServerNotice(`Switched to ${srv.name} • ${srv.description}`);
    setTimeout(() => setServerNotice(null), 4000);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (newVol: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = newVol;
    setVolume(newVol);
    video.muted = newVol === 0;
    setIsMuted(newVol === 0);
  };

  const handleSpeedSelect = (newSpeed: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = newSpeed;
    setSpeed(newSpeed);
    setShowSpeedMenu(false);
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      container.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const seekTo = Number(e.target.value);
    video.currentTime = seekTo;
    setCurrentTime(seekTo);
  };

  const handleTimelineHover = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    const time = pos * duration;
    setHoverTime(Math.max(0, Math.min(duration, time)));
    setHoverPosition(pos * 100);
  };

  const serverUrl = selectedServer.getUrl(
    effectiveTmdbId,
    effectiveMediaType,
    season,
    episode
  );

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="fixed inset-0 z-[120] bg-black flex items-center justify-center select-none overflow-hidden"
    >
      {/* =========================================================================
          1. CINEMA STREAMING SERVER EMBED MODE (Servers 1 through 6)
          ========================================================================= */}
      {playerMode === 'server' && (
        <div className="w-full h-full relative">
          <iframe
            key={`${selectedServer.id}-${effectiveTmdbId}-${season}-${episode}`}
            src={serverUrl}
            title={`${title} - ${selectedServer.name}`}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="origin"
          />

          {/* Floating Glass Retina Top Control Bar (auto-hides) */}
          <div
            className={`absolute top-0 left-0 right-0 z-30 transition-all duration-300 ${
              controlsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4 pointer-events-none'
            }`}
          >
            <div className="p-3 md:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-gradient-to-b from-black/90 via-black/60 to-transparent">
              
              {/* Left: Exit button & Title */}
              <div className="flex items-center gap-3">
                <button
                  onClick={handleExit}
                  className="px-3.5 py-2 rounded-full glass-retina-floating-bar hover:bg-white/20 text-white transition flex items-center gap-2 active:scale-95 shadow-xl cursor-pointer"
                  title="Exit Cinema (Esc)"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="text-xs font-bold">Exit</span>
                </button>

                <div className="min-w-0">
                  <h2 className="text-xs md:text-sm font-black text-white truncate max-w-[280px] md:max-w-md">
                    {title}
                  </h2>
                  <p className="text-[10px] text-white/60 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>{selectedServer.name}</span>
                    {effectiveMediaType === 'tv' && (
                      <span className="text-purple-300 font-semibold">• S{season} E{episode}</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Middle: 6 Servers Pill Bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 md:pb-0 scrollbar-none pointer-events-auto">
                <span className="text-[10px] uppercase font-bold text-white/50 tracking-wider hidden lg:inline mr-1">
                  Servers:
                </span>
                {MOVIE_SERVERS.map((srv) => {
                  const isActive = selectedServer.id === srv.id && playerMode === 'server';
                  return (
                    <button
                      key={srv.id}
                      onClick={() => handleSelectServer(srv)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition flex items-center gap-1.5 shrink-0 shadow-lg cursor-pointer ${
                        isActive
                          ? 'bg-white text-black ring-2 ring-white/60 scale-105'
                          : 'glass-retina-floating-bar text-white/80 hover:text-white hover:bg-white/15'
                      }`}
                      title={`${srv.name}: ${srv.description}`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: isActive ? '#000' : srv.color }}
                      />
                      <span>Server {srv.serverNumber}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded-full font-medium ${
                          isActive ? 'bg-black/15 text-black' : 'bg-white/10 text-white/70'
                        }`}
                      >
                        {srv.badge}
                      </span>
                    </button>
                  );
                })}

                {/* If source has legal file or trailer, allow returning */}
                {source && source.kind !== 'youtube' && (
                  <button
                    onClick={() => setPlayerMode('native')}
                    className="px-3 py-1.5 rounded-full text-[11px] font-bold glass-retina-floating-bar text-white/80 hover:text-white shrink-0 cursor-pointer"
                  >
                    Native File
                  </button>
                )}
                {source?.kind === 'youtube' && (
                  <button
                    onClick={() => setPlayerMode('youtube')}
                    className="px-3 py-1.5 rounded-full text-[11px] font-bold glass-retina-floating-bar text-white/80 hover:text-white shrink-0 cursor-pointer"
                  >
                    Trailer
                  </button>
                )}
              </div>

              {/* Right: Fullscreen Toggle */}
              <div className="flex items-center gap-2">
                {hasNextEpisode && onNextEpisode && (
                  <button
                    onClick={onNextEpisode}
                    className="px-3 py-1.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-lg"
                  >
                    <Tv className="w-3.5 h-3.5" /> Next Episode
                  </button>
                )}
                <button
                  onClick={toggleFullscreen}
                  className="p-2 rounded-full glass-retina-floating-bar hover:bg-white/20 text-white transition cursor-pointer"
                  title="Toggle Fullscreen (F)"
                >
                  {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Server Switch Feedback Notification */}
          {serverNotice && (
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-40 bg-black/85 backdrop-blur-xl border border-white/20 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-200">
              {serverNotice}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          2. YOUTUBE TRAILER FALLBACK MODE
          ========================================================================= */}
      {playerMode === 'youtube' && source && (
        <div className="w-full h-full relative">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${source.url}?autoplay=1&enablejsapi=1&rel=0&modestbranding=1&playsinline=1`}
            title={title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
          {/* Top Bar for YouTube player */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10 pointer-events-auto">
            <button
              onClick={handleExit}
              className="p-2.5 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white backdrop-blur-md transition flex items-center gap-2"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="text-xs font-semibold pr-2">Exit Cinema</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSelectServer(MOVIE_SERVERS[0])}
                className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs transition flex items-center gap-1.5 shadow-xl"
              >
                <Play className="w-3.5 h-3.5 fill-black" /> Watch Full Movie (Server 1)
              </button>
              <div className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-xs text-white/90">
                Official Trailer
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          3. NATIVE HTML5 / HLS PLAYER (For licensed files & Internet Archive)
          ========================================================================= */}
      {playerMode === 'native' && source && (
        <div className="w-full h-full relative flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            onClick={togglePlay}
            onTimeUpdate={() => {
              if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
            }}
            onDurationChange={() => {
              if (videoRef.current) setDuration(videoRef.current.duration);
            }}
            onEnded={() => {
              if (videoRef.current) saveProgress(videoRef.current.duration, videoRef.current.duration);
              setIsPlaying(false);
              if (hasNextEpisode && onNextEpisode) {
                onNextEpisode();
              }
            }}
            className="w-full h-full object-contain cursor-pointer"
          />

          {/* Resume Prompt Modal */}
          {resumePrompt.visible && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 bg-black/85 backdrop-blur-xl border border-white/20 p-4 rounded-2xl shadow-2xl flex items-center gap-4 text-xs">
              <div>
                <p className="font-semibold text-white">Resume playback?</p>
                <p className="text-white/60 text-[11px]">Continue from {formatTime(resumePrompt.position)}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.currentTime = resumePrompt.position;
                    }
                    setResumePrompt({ position: 0, visible: false });
                  }}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-xl transition cursor-pointer"
                >
                  Resume
                </button>
                <button
                  onClick={() => setResumePrompt({ position: 0, visible: false })}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl transition cursor-pointer"
                >
                  Start Over
                </button>
              </div>
            </div>
          )}

          {/* License Note Banner */}
          {source.licenseNote && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none opacity-80 hover:opacity-100 transition">
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[11px] text-white/80">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{source.licenseNote}</span>
              </div>
            </div>
          )}

          {/* Overlay Controls */}
          <div
            className={`absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/60 transition-opacity duration-300 pointer-events-none flex flex-col justify-between p-4 md:p-8 ${
              controlsVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between pointer-events-auto">
              <div className="flex items-center gap-3">
                <button
                  onClick={handleExit}
                  className="p-2.5 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 text-white backdrop-blur-md transition flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                  <span className="hidden md:inline text-xs font-semibold pr-1">Back</span>
                </button>
                <div>
                  <h2 className="text-sm md:text-base font-bold text-white tracking-wide">{title}</h2>
                  <p className="text-[11px] text-white/60 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    {source.sourceName} • {source.quality || '1080p'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSelectServer(MOVIE_SERVERS[0])}
                  className="px-3.5 py-1.5 rounded-full glass-retina-floating-bar hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5 text-blue-400" /> Stream Servers (1-6)
                </button>
                {hasNextEpisode && onNextEpisode && (
                  <button
                    onClick={onNextEpisode}
                    className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition"
                  >
                    <Tv className="w-3.5 h-3.5" /> Next Episode
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="flex flex-col gap-2.5 pointer-events-auto">
              {/* Timeline Seekbar with Hover Preview */}
              <div
                className="relative flex items-center group cursor-pointer h-5"
                onMouseMove={handleTimelineHover}
                onMouseLeave={() => setHoverTime(null)}
              >
                {hoverTime !== null && (
                  <div
                    className="absolute bottom-6 -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/90 border border-white/20 text-[10px] text-white pointer-events-none"
                    style={{ left: `${hoverPosition}%` }}
                  >
                    {formatTime(hoverTime)}
                  </div>
                )}
                <input
                  type="range"
                  min="0"
                  max={duration || 100}
                  value={currentTime}
                  onChange={handleSeek}
                  className="w-full h-1.5 bg-white/25 rounded-lg appearance-none cursor-pointer accent-emerald-400 focus:outline-none"
                />
              </div>

              {/* Controls Toolbar */}
              <div className="flex items-center justify-between">
                {/* Left: Play/Pause, 10s skips, Volume, Time */}
                <div className="flex items-center gap-2 md:gap-4">
                  <button
                    onClick={togglePlay}
                    className="p-2 rounded-full bg-white text-black hover:bg-white/90 transition shadow-lg cursor-pointer"
                    title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-black" /> : <Play className="w-4 h-4 fill-black ml-0.5" />}
                  </button>

                  <button
                    onClick={() => {
                      if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
                    }}
                    className="p-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer"
                    title="Skip backward 10s (Left Arrow)"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      if (videoRef.current) videoRef.current.currentTime = Math.min(videoRef.current.duration, videoRef.current.currentTime + 10);
                    }}
                    className="p-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer"
                    title="Skip forward 10s (Right Arrow)"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-2 group">
                    <button onClick={toggleMute} className="p-1.5 hover:text-white/80 transition cursor-pointer">
                      {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={isMuted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                      className="w-16 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-white"
                    />
                  </div>

                  <span className="text-xs text-white/70 font-mono tracking-tight">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>

                {/* Right: Speed, Quality, Subtitles, Fullscreen */}
                <div className="flex items-center gap-2 md:gap-3">
                  {/* Playback Speed Menu */}
                  <div className="relative">
                    <button
                      onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                      className="px-2.5 py-1 rounded-lg hover:bg-white/15 text-xs font-semibold text-white/90 border border-white/10 transition cursor-pointer"
                    >
                      {speed}x
                    </button>
                    {showSpeedMenu && (
                      <div className="absolute bottom-10 right-0 bg-black/90 border border-white/20 rounded-xl p-1.5 flex flex-col gap-1 backdrop-blur-xl shadow-2xl z-30">
                        {PLAYBACK_SPEEDS.map((s) => (
                          <button
                            key={s}
                            onClick={() => handleSpeedSelect(s)}
                            className={`px-3 py-1 text-xs rounded-lg transition text-left flex items-center justify-between gap-3 ${
                              speed === s ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'text-white hover:bg-white/10'
                            }`}
                          >
                            <span>{s}x</span>
                            {speed === s && <Check className="w-3 h-3" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quality Menu */}
                  <div className="relative">
                    <button
                      onClick={() => setShowQualityMenu(!showQualityMenu)}
                      className="px-2.5 py-1 rounded-lg hover:bg-white/15 text-xs font-semibold text-white/90 border border-white/10 transition cursor-pointer"
                    >
                      {selectedQuality}
                    </button>
                    {showQualityMenu && (
                      <div className="absolute bottom-10 right-0 bg-black/90 border border-white/20 rounded-xl p-1.5 flex flex-col gap-1 backdrop-blur-xl shadow-2xl z-30">
                        {availableQualities.map((q) => (
                          <button
                            key={q}
                            onClick={() => {
                              setSelectedQuality(q);
                              setShowQualityMenu(false);
                            }}
                            className={`px-3 py-1 text-xs rounded-lg transition text-left flex items-center justify-between gap-3 ${
                              selectedQuality === q ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'text-white hover:bg-white/10'
                            }`}
                          >
                            <span>{q}</span>
                            {selectedQuality === q && <Check className="w-3 h-3" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => setSubtitlesEnabled(!subtitlesEnabled)}
                    className={`p-2 rounded-full transition cursor-pointer ${
                      subtitlesEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'hover:bg-white/10 text-white'
                    }`}
                    title="Subtitles"
                  >
                    <Captions className="w-4 h-4" />
                  </button>

                  <button
                    onClick={toggleFullscreen}
                    className="p-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer"
                    title="Fullscreen (F)"
                  >
                    {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
