// Single Authoritative Clean Player Engine (playerCore.ts)
import { useMusicStore } from '../store/useMusicStore';
import { resolvePlaybackSource, searchAndResolveVideoId, getBackupYouTubeIds, isPreviewUrl, extractYouTubeId, isDirectAudioUrl } from './youtubeResolver';
import { resolvedTracksStorage } from './resolvedTracksStorage';
import { recommendationEngine } from '../recommendations/engine';
import { api, queueOfflineAction } from './apiClient';
import type { Song, PlaybackStatus, PlaybackError } from '../types';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

export function formatTime(seconds: number | undefined | null): string {
  if (!seconds || isNaN(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface PlaybackClock {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  engine: 'html5' | 'youtube';
}

export interface PlayerState {
  currentTime?: number;
  duration?: number | null;
  progress?: number;
  isPlaying?: boolean;
  currentTrack?: Song | null;
  mediaErrorMsg?: string | null;
}

export class MusicPlayerCore {
  public audio: HTMLAudioElement;
  public currentTrack: Song | null = null;
  public isPlaying: boolean = false;
  public callbacks: Set<(state: PlayerState) => void> = new Set();
  public clockListeners: Set<(clock: PlaybackClock) => void> = new Set();

  public ytPlayer: any = null;
  public isYtReady: boolean = false;
  public isUsingYt: boolean = false;
  public lastYtError: number | null = null;
  public currentLoadedVideoId: string | null = null;
  public historyRecordedForTrackId: string | null = null;
  private tickerId: any = null;
  private clockTickerId: any = null;
  private lastStoreUpdateTime: number = 0;

  // Single global playback token to prevent race conditions from rapid track clicks
  private playbackRequestId = 0;

  constructor() {
    this.audio = typeof window !== 'undefined' ? new Audio() : ({} as any);
    if (this.audio && typeof this.audio.addEventListener === 'function') {
      this.audio.preload = 'auto';
      this.audio.removeAttribute?.('crossorigin');
      this.audio.muted = false;
      this.audio.volume = 1.0;
    }

    // Attach single set of lifecycle listeners on HTML5 audio
    this.audio.onended = () => {
      if (!this.isUsingYt) {
        this.handleTrackEnded(this.playbackRequestId);
      }
    };

    this.audio.onpause = () => {
      if (!this.isUsingYt && this.isPlaying) {
        this.isPlaying = false;
        this.stopAuthoritativeClock();
        useMusicStore.setState({
          isPlayingAudio: false,
          audioState: 'paused',
          playbackStatus: 'paused'
        });
        this.broadcast({ isPlaying: false });
        this.broadcastClock();
      }
    };

    this.audio.onplay = () => {
      if (!this.isUsingYt) {
        this.isPlaying = true;
        useMusicStore.setState({
          isPlayingAudio: true,
          hasPlaybackStarted: true,
          audioState: 'playing',
          playbackStatus: 'playing',
          mediaErrorMsg: null
        });
        this.broadcast({ isPlaying: true, mediaErrorMsg: null });
        this.startAuthoritativeClock(this.playbackRequestId);
        this.broadcastClock();
      }
    };

    // Pre-initialize YouTube Iframe API container
    this.initYouTubeIFrame();
  }

  /**
   * Initializes YouTube Iframe API with a dedicated, standards-compliant DOM wrapper.
   */
  private initYouTubeIFrame(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      let wrapper = document.getElementById('yt-player-wrapper');
      if (!wrapper) {
        wrapper = document.createElement('div');
        wrapper.id = 'yt-player-wrapper';
        wrapper.style.position = 'fixed';
        wrapper.style.bottom = '88px';
        wrapper.style.right = '12px';
        wrapper.style.width = '200px';
        wrapper.style.height = '200px';
        wrapper.style.zIndex = '45';
        wrapper.style.overflow = 'hidden';
        wrapper.style.borderRadius = '12px';
        wrapper.style.boxShadow = '0 8px 24px rgba(0,0,0,0.6)';
        wrapper.style.pointerEvents = 'auto';
        wrapper.style.opacity = '1';

        const mount = document.createElement('div');
        mount.id = 'yt-player-mount';
        wrapper.appendChild(mount);
        document.body.appendChild(wrapper);
      }

      const setupPlayerInstance = () => {
        if (this.ytPlayer && this.isYtReady) {
          return resolve(true);
        }

        if (window.YT && window.YT.Player) {
          try {
            this.ytPlayer = new window.YT.Player('yt-player-mount', {
              height: '1',
              width: '1',
              playerVars: {
                autoplay: 1,
                controls: 0,
                disablekb: 1,
                fs: 0,
                rel: 0,
                modestbranding: 1,
                playsinline: 1,
                enablejsapi: 1,
                origin: window.location.origin
              },
              events: {
                onReady: () => {
                  this.isYtReady = true;
                  const iframe = document.querySelector('#yt-player-wrapper iframe') as HTMLIFrameElement;
                  if (iframe) {
                    iframe.style.width = '1px';
                    iframe.style.height = '1px';
                    iframe.style.opacity = '0';
                    iframe.style.position = 'fixed';
                    iframe.style.top = '-9999px';
                    iframe.style.left = '-9999px';
                    iframe.style.pointerEvents = 'none';
                    iframe.tabIndex = -1;
                    iframe.setAttribute('aria-hidden', 'true');
                    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
                  }
                  console.log('[YouTube] Player engine initialized and ready');
                  resolve(true);
                },
                onError: (event: any) => {
                  this.lastYtError = event?.data;
                  console.error('[YouTube] Player error code:', event?.data);
                },
                onStateChange: (event: any) => {
                  this.handleYtStateChange(event.data);
                }
              }
            });
          } catch (err) {
            console.error('[YouTube] Setup failed:', err);
            resolve(false);
          }
        }
      };

      if (window.YT && window.YT.Player) {
        setupPlayerInstance();
      } else {
        const prevCallback = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          if (prevCallback) prevCallback();
          setupPlayerInstance();
        };
        if (!document.getElementById('yt-iframe-api-script')) {
          const tag = document.createElement('script');
          tag.id = 'yt-iframe-api-script';
          tag.src = 'https://www.youtube.com/iframe_api';
          document.head.appendChild(tag);
        }
      }
    });
  }

  public async ensureYouTubePlayerReady(): Promise<boolean> {
    if (this.ytPlayer && this.isYtReady) return true;
    await this.initYouTubeIFrame();

    return new Promise<boolean>((resolve) => {
      if (this.ytPlayer && this.isYtReady) return resolve(true);
      let attempts = 0;
      const interval = setInterval(() => {
        attempts++;
        if (this.ytPlayer && this.isYtReady) {
          clearInterval(interval);
          resolve(true);
        } else if (attempts >= 50) { // 5s max wait
          clearInterval(interval);
          console.error('[YouTube] ensureYouTubePlayerReady timed out after 5s');
          resolve(false);
        }
      }, 100);
    });
  }

  private handleYtStateChange(state: number) {
    if (!this.isUsingYt) return;
    if (state === 0) { // ENDED
      this.handleTrackEnded(this.playbackRequestId);
    } else if (state === 2) { // PAUSED
      this.isPlaying = false;
      this.stopAuthoritativeClock();
      useMusicStore.setState({
        isPlayingAudio: false,
        audioState: 'paused',
        playbackStatus: 'paused'
      });
      this.broadcast({ isPlaying: false });
      this.broadcastClock();
    } else if (state === 1) { // PLAYING
      this.isPlaying = true;
      useMusicStore.setState({
        isPlayingAudio: true,
        audioState: 'playing',
        playbackStatus: 'playing',
        mediaErrorMsg: null
      });
      this.broadcast({ isPlaying: true, mediaErrorMsg: null });
      this.startAuthoritativeClock(this.playbackRequestId);
      this.broadcastClock();
    } else if (state === 3) { // BUFFERING
      useMusicStore.setState({
        audioState: 'buffering',
        playbackStatus: 'loading'
      });
    }
  }

  /**
   * Authoritative Playback Clock Implementation
   * HTML5 uses audio.currentTime; YouTube uses ytPlayer.getCurrentTime().
   */
  public getPlaybackClock(): PlaybackClock {
    let cur = 0;
    let storeDur = useMusicStore.getState().duration || 0;
    // Disregard placeholder or corrupted 30s stored durations
    if (storeDur === 30) storeDur = 0;
    let dur = storeDur;
    const engine: 'html5' | 'youtube' = this.isUsingYt ? 'youtube' : 'html5';

    if (this.isUsingYt && this.ytPlayer && typeof this.ytPlayer.getCurrentTime === 'function') {
      try {
        cur = this.ytPlayer.getCurrentTime() || 0;
        const ytDur = typeof this.ytPlayer.getDuration === 'function' ? this.ytPlayer.getDuration() : 0;
        if (ytDur > 0) dur = ytDur;
      } catch (e) {}
    } else if (this.audio) {
      cur = this.audio.currentTime || 0;
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0 && this.audio.duration !== 30) {
        dur = this.audio.duration;
      }
    }

    return {
      currentTime: cur,
      duration: dur,
      isPlaying: this.isPlaying,
      engine
    };
  }

  public subscribeClock(fn: (clock: PlaybackClock) => void): () => void {
    this.clockListeners.add(fn);
    fn(this.getPlaybackClock());
    return () => {
      this.clockListeners.delete(fn);
    };
  }

  public broadcastClock(explicitClock?: PlaybackClock) {
    const clock = explicitClock || this.getPlaybackClock();
    this.clockListeners.forEach((cb) => {
      try {
        cb(clock);
      } catch (e) {
        console.error('[ClockListener] Error:', e);
      }
    });
  }

  public startAuthoritativeClock(requestId: number) {
    this.stopAuthoritativeClock();

    const tick = () => {
      if (this.playbackRequestId !== requestId || !this.isPlaying) {
        this.stopAuthoritativeClock();
        return;
      }

      const clock = this.getPlaybackClock();
      this.broadcastClock(clock);

      // Throttle updating Zustand store to ~100ms so standard React components don't re-render 40 times a second
      const now = performance.now();
      if (now - this.lastStoreUpdateTime >= 100) {
        this.lastStoreUpdateTime = now;
        const dur = clock.duration;
        const cur = clock.currentTime;
        const progress = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;

        useMusicStore.setState({
          currentTime: cur,
          duration: dur > 0 ? dur : useMusicStore.getState().duration,
          isPlayingAudio: clock.isPlaying
        });

        this.broadcast({ currentTime: cur, duration: dur, progress, isPlaying: clock.isPlaying });
      }

      // Authoritative 30-second history recording (fire-and-forget, exactly once per track play)
      if (clock.isPlaying && clock.currentTime >= 30) {
        const trackId = this.currentTrack ? (this.currentTrack.canonicalTrackId || this.currentTrack.id) : this.currentLoadedVideoId;
        if (trackId && this.historyRecordedForTrackId !== trackId) {
          this.historyRecordedForTrackId = trackId;
          const currentTrackSnapshot = this.currentTrack;
          // Decoupled fire-and-forget: never awaited, never alters player state
          try {
            api.history.recordPlay({
              videoId: trackId,
              listenedSeconds: 30,
              completed: false,
              skipped: false,
              source: 'home',
              track: currentTrackSnapshot || undefined
            }).catch(() => {});
          } catch (e) {
            // Silently ignore to guarantee playback is never touched
          }
        }
      }

      // Note: Ended logic relies STRICTLY on authentic player state (YT.PlayerState.ENDED or audio.onended),
      // NEVER artificial timers or clock duration math.

      this.clockTickerId = setTimeout(tick, 25);
    };

    this.clockTickerId = setTimeout(tick, 25);
  }

  public stopAuthoritativeClock() {
    if (this.clockTickerId) {
      clearTimeout(this.clockTickerId);
      this.clockTickerId = null;
    }
    if (this.tickerId) {
      clearInterval(this.tickerId);
      this.tickerId = null;
    }
  }

  /**
   * Completely stops all active playback instances and cancels tickers.
   */
  public stopAllPlayback() {
    if (this.isPlaying && (Boolean((import.meta as any).env?.DEV) || typeof window !== 'undefined' && !(window as any).isProd)) {
      console.warn('[Player Regression Guard] Player was stopped or reloaded during active playback!');
    }

    this.stopAuthoritativeClock();

    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }

    if (this.ytPlayer && typeof this.ytPlayer.stopVideo === 'function') {
      try {
        this.ytPlayer.stopVideo();
      } catch (e) {}
    }

    this.isPlaying = false;
    this.isUsingYt = false;
    this.lastYtError = null;
    this.broadcastClock({ currentTime: 0, duration: 0, isPlaying: false, engine: 'html5' });
  }

  private handleTrackEnded(requestId: number) {
    if (this.playbackRequestId !== requestId) return;
    console.log(`[ContinuousPlayback] Track finished playing: "${this.currentTrack?.title}". Seamlessly advancing back-to-back.`);

    this.isPlaying = false;
    this.stopAuthoritativeClock();

    // Fire-and-forget track completion history record
    try {
      const trackId = this.currentTrack ? (this.currentTrack.canonicalTrackId || this.currentTrack.id) : this.currentLoadedVideoId;
      if (trackId) {
        const dur = Math.floor(this.getPlaybackClock().duration || this.currentTrack?.duration || 180);
        api.history.recordPlay({
          videoId: trackId,
          listenedSeconds: dur,
          completed: true,
          skipped: false,
          source: 'home',
          track: this.currentTrack || undefined
        }).catch(() => {});
      }
    } catch (e) {}

    // Log completion signal (+1.0) to Spotify recommendation engine
    if (this.currentTrack) {
      const dur = this.getPlaybackClock().duration || this.currentTrack.duration || 180;
      const isLiked = useMusicStore.getState().favoriteSongs?.has(this.currentTrack.id) || false;
      recommendationEngine.trackListen(this.currentTrack, dur, dur, isLiked).catch(() => {});
    }

    useMusicStore.setState({
      isPlayingAudio: false,
      playbackStatus: 'ended',
      audioState: 'idle',
      currentTime: 0
    });
    this.broadcast({ isPlaying: false, currentTime: 0 });
    this.broadcastClock({ currentTime: 0, duration: 0, isPlaying: false, engine: this.isUsingYt ? 'youtube' : 'html5' });

    const store = useMusicStore.getState();
    if (store.isContinuousPlayEnabled !== false) {
      store.playNext();
    }
  }

  private reportError(trackId: string, engine: 'html5' | 'youtube' | 'resolver', code: string, message: string) {
    const err: PlaybackError = { trackId, engine, code, message };
    console.error(`[Playback] FAILED trackId=${trackId} engine=${engine} code=${code} message="${message}"`);

    const store = useMusicStore.getState();
    const currentFailures = store.consecutiveFailureCount || 0;

    // Integrity rule: Mark track unavailable so it is never re-attempted and gets hidden
    if (this.currentTrack) {
      resolvedTracksStorage.setUnavailable(this.currentTrack);
    }

    const toastMessage = "This track can't be played here";

    // Auto-advance ONLY in queue/radio mode (maximum 3 skips in a row)
    const isQueueOrRadio = Boolean(
      (store as any).isRadioActive ||
      (store.manualQueue && store.manualQueue.length > 0) ||
      (store.autoQueue && store.autoQueue.length > 0)
    );

    if (isQueueOrRadio && currentFailures < 3) {
      console.warn(`[ContinuousPlayback] Queue/Radio track failed (${code}). Auto-skipping (${currentFailures + 1}/3)...`);
      useMusicStore.setState({
        consecutiveFailureCount: currentFailures + 1,
        loadingTrack: null,
        mediaErrorMsg: null
      });
      store.showToast(toastMessage, 'alert');
      setTimeout(() => {
        useMusicStore.getState().playNext();
      }, 400);
      return;
    }

    // Direct user click or reached 3 skips in queue/radio: stop playback and show single toast
    useMusicStore.setState({
      playbackStatus: 'error',
      audioState: 'error',
      isPlayingAudio: false,
      loadingTrack: null,
      consecutiveFailureCount: 0,
      mediaErrorMsg: toastMessage
    });

    useMusicStore.getState().showToast(toastMessage, 'alert');
  }

  /**
   * HTML5 Playback Engine with verified Promise-based loading & playback confirmation.
   */
  private async playHtml5Audio(track: Song, url: string, requestId: number): Promise<boolean> {
    console.log(`[HTML5] Loading direct audio for "${track.title}" from: ${url}`);
    this.stopAllPlayback();
    this.isUsingYt = false;
    this.historyRecordedForTrackId = null;

    useMusicStore.setState({
      playbackStatus: 'loading',
      loadingTrack: track,
      duration: 0,
      currentTime: 0,
      isPlayingAudio: false,
      audioState: 'buffering'
    });

    return new Promise<boolean>((resolve) => {
      let resolved = false;

      const cleanup = () => {
        resolved = true;
        this.audio.removeEventListener('canplay', onCanPlay);
        this.audio.removeEventListener('error', onError);
        clearTimeout(timer);
      };

      const timer = setTimeout(() => {
        if (resolved) return;
        cleanup();
        console.error(`[HTML5] Timeout loading stream for "${track.title}"`);
        resolve(false);
      }, 12000);

      const onError = () => {
        if (resolved) return;
        cleanup();
        console.error(`[HTML5] Media error loading "${track.title}":`, this.audio.error);
        resolve(false);
      };

      const onCanPlay = async () => {
        if (resolved) return;
        if (this.playbackRequestId !== requestId) {
          cleanup();
          resolve(false);
          return;
        }
        cleanup();

        try {
          await this.audio.play();

          if (this.playbackRequestId !== requestId) {
            this.audio.pause();
            resolve(false);
            return;
          }

          // Strict verification of active playback
          if (!this.audio.paused && this.audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            const realDuration = (Number.isFinite(this.audio.duration) && this.audio.duration > 0)
              ? this.audio.duration
              : 0;

            this.isPlaying = true;
            this.currentTrack = track;

            useMusicStore.setState({
              activeTrack: track,
              activeTrackId: track.canonicalTrackId || track.id,
              playbackStatus: 'playing',
              isPlayingAudio: true,
              audioState: 'playing',
              activeEngine: 'html5',
              duration: realDuration,
              currentTime: this.audio.currentTime || 0,
              mediaErrorMsg: null,
              loadingTrack: null
            });

            this.broadcast({ currentTrack: track, isPlaying: true, duration: realDuration, currentTime: 0 });
            this.startAuthoritativeClock(requestId);
            this.broadcastClock();
            console.log(`[HTML5] SUCCESS: Confirmed playing "${track.title}" duration=${realDuration}s`);
            resolve(true);
          } else {
            console.error(`[HTML5] Audio did not enter active playing state`);
            resolve(false);
          }
        } catch (playErr: any) {
          console.error(`[HTML5] audio.play() rejected:`, playErr);
          if (playErr.name === 'NotAllowedError') {
            useMusicStore.setState({
              mediaErrorMsg: 'Playback was blocked by the browser. Click Play again to start audio.'
            });
          }
          resolve(false);
        }
      };

      this.audio.addEventListener('canplay', onCanPlay, { once: true });
      this.audio.addEventListener('error', onError, { once: true });

      this.audio.src = url;
      this.audio.preload = 'auto';
      this.audio.load();
    });
  }

  /**
   * YouTube Playback Engine with verified PlayerState.PLAYING confirmation & real duration.
   */
  private async playYouTubeAudio(track: Song, videoId: string, requestId: number): Promise<boolean> {
    console.log(`[YouTube] Loading video ID: ${videoId} for "${track.title}"`);
    this.stopAllPlayback();
    this.isUsingYt = true;
    this.lastYtError = null;

    useMusicStore.setState({
      playbackStatus: 'loading',
      loadingTrack: track,
      duration: 0,
      currentTime: 0,
      isPlayingAudio: false,
      audioState: 'buffering'
    });

    const ready = await this.ensureYouTubePlayerReady();
    if (!ready || this.playbackRequestId !== requestId) {
      console.error(`[YouTube] Player engine failed to ready or request cancelled`);
      return false;
    }

    return new Promise<boolean>((resolve) => {
      let resolved = false;
      let pollTimer: any = null;

      const cleanup = () => {
        resolved = true;
        if (pollTimer) clearInterval(pollTimer);
        clearTimeout(timeoutTimer);
      };

      const timeoutTimer = setTimeout(() => {
        if (resolved) return;
        cleanup();
        console.error(`[YouTube] Timed out waiting for PLAYING confirmation for "${track.title}" (${videoId})`);
        resolve(false);
      }, 7000);

      try {
        if (this.currentLoadedVideoId === videoId) {
          console.log(`[YouTube] Reusing already loaded video ID "${videoId}" without reloading`);
          const vol = useMusicStore.getState().isMuted ? 0 : (useMusicStore.getState().volume ?? 1.0);
          if (typeof this.ytPlayer.setVolume === 'function') {
            this.ytPlayer.setVolume(vol * 100);
          }
          this.ytPlayer.playVideo();
        } else {
          if (this.currentLoadedVideoId && this.isPlaying && (Boolean((import.meta as any).env?.DEV) || typeof window !== 'undefined' && !(window as any).isProd)) {
            console.warn(`[Player Regression Guard] Changing video from "${this.currentLoadedVideoId}" to "${videoId}"`);
          }
          this.currentLoadedVideoId = videoId;
          this.historyRecordedForTrackId = null;
          this.ytPlayer.loadVideoById(videoId);
          const vol = useMusicStore.getState().isMuted ? 0 : (useMusicStore.getState().volume ?? 1.0);
          if (typeof this.ytPlayer.setVolume === 'function') {
            this.ytPlayer.setVolume(vol * 100);
          }
          this.ytPlayer.playVideo();
        }
      } catch (loadErr) {
        cleanup();
        console.error(`[YouTube] Failed to load/play video:`, loadErr);
        resolve(false);
        return;
      }

      // Poll until YT.PlayerState.PLAYING (state === 1) is actively reported
      pollTimer = setInterval(() => {
        if (resolved) return;

        if (this.playbackRequestId !== requestId) {
          cleanup();
          try { this.ytPlayer.stopVideo(); } catch (e) {}
          resolve(false);
          return;
        }

        // Fast reject if player reported embed error (100, 101, 150)
        if (this.lastYtError) {
          const errCode = this.lastYtError;
          cleanup();
          console.error(`[YouTube] Video embed error code ${errCode} for "${track.title}" (${videoId})`);
          resolve(false);
          return;
        }

        try {
          const state = typeof this.ytPlayer.getPlayerState === 'function' ? this.ytPlayer.getPlayerState() : -1;

          if (state === 1) { // YT.PlayerState.PLAYING confirmed!
            const rawDuration = typeof this.ytPlayer.getDuration === 'function' ? this.ytPlayer.getDuration() : 0;
            if (rawDuration > 0) {
              cleanup();
              this.isPlaying = true;
              this.currentTrack = track;

              useMusicStore.setState({
                activeTrack: track,
                activeTrackId: track.canonicalTrackId || track.id,
                playbackStatus: 'playing',
                isPlayingAudio: true,
                audioState: 'playing',
                activeEngine: 'youtube',
                duration: rawDuration,
                currentTime: this.ytPlayer.getCurrentTime() || 0,
                mediaErrorMsg: null,
                loadingTrack: null
              });

              this.broadcast({ currentTrack: track, isPlaying: true, duration: rawDuration, currentTime: 0 });
              this.startAuthoritativeClock(requestId);
              this.broadcastClock();
              console.log(`[YouTube] SUCCESS: Confirmed playing "${track.title}" duration=${rawDuration}s`);
              resolve(true);
            }
          }
        } catch (pollErr) {
          // Player state query glitch during transition
        }
      }, 200);
    });
  }

  private updateMediaSession(track: Song, isPlaying: boolean) {
    if (typeof navigator === 'undefined') return;
    try {
      if ('audioSession' in navigator) {
        (navigator as any).audioSession.type = 'playback';
      }
      if (!('mediaSession' in navigator)) return;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Unknown Track',
        artist: track.artist || 'Unknown Artist',
        album: track.album || 'MARQUEE',
        artwork: track.albumArt
          ? [{ src: track.albumArt, sizes: '512x512', type: 'image/jpeg' }]
          : []
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => this.togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => this.togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => useMusicStore.getState().playPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => useMusicStore.getState().playNext());
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 10;
        const cur = useMusicStore.getState().currentTime || 0;
        this.seekTo(Math.max(0, cur - offset));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || 10;
        const cur = useMusicStore.getState().currentTime || 0;
        const dur = useMusicStore.getState().duration || 0;
        this.seekTo(dur > 0 ? Math.min(dur, cur + offset) : cur + offset);
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') this.seekTo(details.seekTime);
      });
    } catch {}
  }

  /**
   * The Single Authoritative Playback Function.
   * Guarantees cancellation of previous requests, validated source resolution,
   * engine execution, and verified playback confirmation before setting store state.
   */
  public async playTrack(track: Song): Promise<boolean> {
    const requestId = ++this.playbackRequestId;

    if (!track || (!track.id && !track.canonicalTrackId)) {
      this.reportError('unknown', 'resolver', 'INVALID_TRACK', 'Invalid track data provided');
      return false;
    }

    const incomingId = track.canonicalTrackId || track.id;
    const currentId = this.currentTrack ? (this.currentTrack.canonicalTrackId || this.currentTrack.id) : null;
    if (incomingId && currentId === incomingId && this.isPlaying) {
      console.log(`[Playback] Track "${track.title}" is already playing. Ignoring duplicate playTrack call.`);
      return true;
    }
    if (incomingId && currentId === incomingId && !this.isPlaying && this.isYtReady) {
      console.log(`[Playback] Resuming already loaded track "${track.title}".`);
      this.togglePlay();
      return true;
    }

    console.log(`[Playback] Starting request #${requestId} for "${track.title}" by ${track.artist}`);
    this.updateMediaSession(track, true);

    // Update store to resolving; duration starts at 0 (NEVER FAKED)
    useMusicStore.setState({
      selectedTrack: track,
      loadingTrack: track,
      playbackStatus: 'resolving',
      audioState: 'buffering',
      isPlayingAudio: false,
      currentTime: 0,
      duration: 0,
      mediaErrorMsg: null
    });

    // 1. Stop any current playback before starting new track
    this.stopAllPlayback();

    // Sync catalog index
    const { songsCatalog } = useMusicStore.getState();
    const idx = songsCatalog.findIndex(s => (s.canonicalTrackId || s.id) === (track.canonicalTrackId || track.id));
    if (idx >= 0) {
      useMusicStore.setState({ activeSongIndex: idx });
    } else {
      useMusicStore.setState({
        songsCatalog: [track, ...songsCatalog],
        activeSongIndex: 0
      });
    }

    // 2. Fast-path: if track already has a known YouTube videoId, play immediately without waiting on API
    const knownYtId =
      track.youtubeId ||
      (typeof track.id === 'string' && track.id.startsWith('youtube:') ? track.id.slice(8) : '');
    const source = knownYtId
      ? { type: 'youtube' as const, videoId: knownYtId }
      : await resolvePlaybackSource(track);
    if (requestId !== this.playbackRequestId) {
      console.log(`[Playback] Request #${requestId} was superseded during source resolution`);
      return false;
    }

    if (!source) {
      this.reportError(
        track.canonicalTrackId || track.id,
        'resolver',
        'NO_SOURCE',
        `No full-length audio stream available for "${track.title}"`
      );
      return false;
    }

    // 3. Execute appropriate verified playback engine
    let playSuccess = false;
    if (source.type === 'html5' && source.url) {
      playSuccess = await this.playHtml5Audio(track, source.url, requestId);
    } else if (source.type === 'youtube' && source.videoId) {
      playSuccess = await this.playYouTubeAudio(track, source.videoId, requestId);

      // If primary YouTube video failed embed (e.g. 101/150), try backup full-song YouTube candidates first
      if (!playSuccess && requestId === this.playbackRequestId) {
        let backups = getBackupYouTubeIds(track, source.videoId);
        if (backups.length === 0) {
          const searchedId = await searchAndResolveVideoId(track, true);
          if (searchedId && searchedId !== source.videoId) {
            backups = [searchedId, ...getBackupYouTubeIds(track, source.videoId)];
          } else {
            backups = getBackupYouTubeIds(track, source.videoId);
          }
        }
        for (const altId of backups) {
          if (requestId !== this.playbackRequestId) break;
          console.warn(`[Playback] Retrying "${track.title}" with alternative YouTube video ${altId}`);
          playSuccess = await this.playYouTubeAudio(track, altId, requestId);
          if (playSuccess) break;
        }
      }

      if (
        !playSuccess &&
        requestId === this.playbackRequestId &&
        track.audioUrl &&
        typeof track.audioUrl === 'string' &&
        /^https?:\/\//i.test(track.audioUrl.trim()) &&
        !track.audioUrl.toLowerCase().includes('youtube.com') &&
        !track.audioUrl.toLowerCase().includes('youtu.be') &&
        !track.audioUrl.toLowerCase().includes('itunes.apple.com') &&
        !track.audioUrl.toLowerCase().includes('preview')
      ) {
        console.warn(`[Playback] All YouTube candidates failed for "${track.title}", falling back to audioUrl`);
        playSuccess = await this.playHtml5Audio(track, track.audioUrl.trim(), requestId);
      }
    }

    if (requestId !== this.playbackRequestId) {
      console.log(`[Playback] Request #${requestId} was superseded after engine playback`);
      return false;
    }

    if (!playSuccess) {
      this.reportError(
        track.canonicalTrackId || track.id,
        source.type,
        'PLAYBACK_FAILED',
        `Unable to play "${track.title}". Please try again.`
      );
      return false;
    }

    return true;
  }

  public play(track: Song) {
    return this.playTrack(track);
  }

  public togglePlay() {
    if (this.isUsingYt && this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
      const state = this.ytPlayer.getPlayerState();
      if (state === 1) { // Playing -> Pause
        this.ytPlayer.pauseVideo();
        this.isPlaying = false;
        this.stopAuthoritativeClock();
        useMusicStore.setState({ isPlayingAudio: false, audioState: 'paused', playbackStatus: 'paused' });
        this.broadcastClock();
      } else { // Paused -> Play
        this.ytPlayer.playVideo();
        this.isPlaying = true;
        this.startAuthoritativeClock(this.playbackRequestId);
        useMusicStore.setState({ isPlayingAudio: true, hasPlaybackStarted: true, audioState: 'playing', playbackStatus: 'playing' });
        this.broadcastClock();
      }
      return;
    }

    if (this.audio) {
      if (!this.audio.paused) {
        this.audio.pause();
        this.isPlaying = false;
        this.stopAuthoritativeClock();
        useMusicStore.setState({ isPlayingAudio: false, audioState: 'paused', playbackStatus: 'paused' });
        this.broadcastClock();
      } else if (this.audio.src) {
        this.audio.play().then(() => {
          this.isPlaying = true;
          this.startAuthoritativeClock(this.playbackRequestId);
          useMusicStore.setState({ isPlayingAudio: true, hasPlaybackStarted: true, audioState: 'playing', playbackStatus: 'playing' });
          this.broadcastClock();
        }).catch((err) => {
          console.error('[Audio Engine] Resume playback failed:', err);
        });
      }
    }
  }

  public toggle() {
    this.togglePlay();
  }

  public seek(percent: number) {
    const dur = useMusicStore.getState().duration || 0;
    if (dur > 0) {
      const targetTime = (Math.min(100, Math.max(0, percent)) / 100) * dur;
      this.seekTo(targetTime);
    }
  }

  public seekTo(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    const dur = useMusicStore.getState().duration || 0;
    const clamped = dur > 0 ? Math.min(seconds, dur) : seconds;

    if (this.isUsingYt && this.ytPlayer && typeof this.ytPlayer.seekTo === 'function') {
      this.ytPlayer.seekTo(clamped, true);
    } else if (this.audio && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      this.audio.currentTime = Math.min(clamped, this.audio.duration);
    } else if (this.audio) {
      this.audio.currentTime = clamped;
    }
    useMusicStore.setState({ currentTime: clamped });
    this.broadcastClock({
      currentTime: clamped,
      duration: dur,
      isPlaying: this.isPlaying,
      engine: this.isUsingYt ? 'youtube' : 'html5'
    });
    this.broadcast({ currentTime: clamped });
  }

  public setVolume(val: number) {
    const clamped = Math.max(0, Math.min(1, val));
    if (this.isUsingYt && this.ytPlayer && typeof this.ytPlayer.setVolume === 'function') {
      this.ytPlayer.setVolume(clamped * 100);
    }
    this.audio.volume = clamped;
    this.audio.muted = clamped === 0;
    useMusicStore.setState({ volume: clamped, isMuted: clamped === 0 });
  }

  public subscribe(fn: (state: PlayerState) => void) {
    this.callbacks.add(fn);
    return () => this.callbacks.delete(fn);
  }

  public broadcast(state: PlayerState) {
    this.callbacks.forEach((cb) => cb(state));
  }
}

export const musicPlayer = new MusicPlayerCore();
export const playerCore = musicPlayer;

if (typeof window !== 'undefined') {
  (window as any).musicPlayer = musicPlayer;
  (window as any).playerCore = musicPlayer;
}
