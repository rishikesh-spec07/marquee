import React, { useState, useEffect, useRef } from 'react';
import { WifiOff, AlertTriangle, RefreshCw, X, Radio } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { playerCore } from '../services/playerCore';
import { MarqueeWaveLogo } from './MarqueeWaveLogo';

export const ConnectionAndLoadingFeedback: React.FC = () => {
  const {
    loadingTrack,
    audioState,
    playbackStatus,
    activeTrack,
    mediaErrorMsg,
    showToast
  } = useMusicStore();

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isDismissed, setIsDismissed] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isStalled, setIsStalled] = useState(false);
  const stallTimerRef = useRef<any>(null);

  // Monitor network connectivity
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setIsDismissed(false);
      setIsStalled(false);
      showToast('Internet connection restored', 'check');
    };

    const handleOffline = () => {
      setIsOnline(false);
      setIsDismissed(false);
      showToast('Internet connection lost', 'alert');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  // Monitor for severe network loading stalls (> 4.5 seconds)
  // For normal playback (0 - 4s), NO blocking loading screen is shown!
  useEffect(() => {
    const isActivelyWaiting =
      (Boolean(loadingTrack) || playbackStatus === 'loading' || audioState === 'buffering') &&
      audioState !== 'playing' &&
      audioState !== 'paused';

    if (isActivelyWaiting) {
      if (!stallTimerRef.current) {
        stallTimerRef.current = setTimeout(() => {
          // If still waiting after 4.5s, connection is stalled or stream is unresponsive
          setIsStalled(true);
          setIsDismissed(false);
        }, 4500);
      }
    } else {
      if (stallTimerRef.current) {
        clearTimeout(stallTimerRef.current);
        stallTimerRef.current = null;
      }
      setIsStalled(false);
    }

    return () => {
      if (stallTimerRef.current) {
        clearTimeout(stallTimerRef.current);
        stallTimerRef.current = null;
      }
    };
  }, [loadingTrack, playbackStatus, audioState]);

  // Reset dismissal if a new genuine error happens
  useEffect(() => {
    if (audioState === 'error' || playbackStatus === 'error' || !isOnline) {
      setIsDismissed(false);
    }
  }, [audioState, playbackStatus, isOnline]);

  // Determine if there is a real network or playback error (never block on slowness/ads)
  const hasConnectionIssue =
    !isOnline ||
    audioState === 'error' ||
    playbackStatus === 'error';

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast('Device is still offline. Please check your Wi-Fi or data.', 'alert');
        setIsRetrying(false);
        return;
      }

      setIsStalled(false);
      setIsOnline(true);

      if (activeTrack) {
        showToast(`Reconnecting "${activeTrack.title}"...`, 'music');
        await playerCore.playTrack(activeTrack);
        setIsDismissed(true);
      } else {
        setIsDismissed(true);
        showToast('Connection verified', 'check');
      }
    } catch (e) {
      showToast('Reconnection attempt failed. Please check network.', 'alert');
    } finally {
      setTimeout(() => setIsRetrying(false), 600);
    }
  };

  // Close with Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && hasConnectionIssue) {
        setIsDismissed(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasConnectionIssue]);

  // DO NOT SHOW anything for normal song clicks / playback!
  // ONLY show when there is an active network or playback error!
  if (!hasConnectionIssue || isDismissed) {
    return null;
  }

  const targetSong = activeTrack || loadingTrack;
  const ambientColor = targetSong?.themeColor || '#ef4444';

  return (
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center p-6 select-none overflow-hidden bg-black/80 backdrop-blur-3xl animate-in fade-in duration-300 pointer-events-auto"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9990
      }}
      onClick={() => setIsDismissed(true)}
    >
      {/* Ambient Artwork Background Blur */}
      {targetSong?.albumArt && (
        <div
          className="absolute inset-0 bg-cover bg-center transition-all duration-1000 scale-125 blur-3xl opacity-35 pointer-events-none mix-blend-screen"
          style={{
            backgroundImage: `url(${targetSong.albumArt})`,
            filter: 'blur(90px) saturate(200%) brightness(0.4)'
          }}
        />
      )}

      {/* Ambient Radial Gradient Glow */}
      <div
        className="absolute inset-0 pointer-events-none opacity-50 transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${ambientColor}55 0%, transparent 65%)`
        }}
      />

      {/* Vignette Layer */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/70 pointer-events-none" />

      {/* Center Professional Error Modal with Animated Wave Logo */}
      <div
        className="relative z-10 w-full max-w-md flex flex-col items-center text-center p-8 rounded-[36px] bg-[#120a1c]/90 border border-white/15 shadow-[0_30px_70px_rgba(0,0,0,0.95)] backdrop-blur-2xl animate-in zoom-in-95 duration-300"
        style={{
          boxShadow: `0 30px 70px rgba(0, 0, 0, 0.95), 0 0 60px ${ambientColor}33`
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dismiss Button */}
        <button
          onClick={() => setIsDismissed(true)}
          className="absolute top-5 right-5 p-2 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition"
          title="Dismiss (Esc)"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Animated Wave Logo */}
        <div
          className="flex items-center justify-center p-6 rounded-3xl bg-white/[0.04] border border-white/10 shadow-inner mb-6"
          style={{
            boxShadow: `inset 0 0 30px rgba(255, 255, 255, 0.05), 0 10px 30px ${ambientColor}22`
          }}
        >
          <MarqueeWaveLogo isPlaying={isRetrying} height={46} themeColor={ambientColor} />
        </div>

        {/* Status Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-bold tracking-wider uppercase mb-3 text-amber-400">
          {!isOnline ? (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              <span>Offline</span>
            </>
          ) : isStalled ? (
            <>
              <Radio className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
              <span>Network Stalled</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span className="text-rose-400">Audio Stream Error</span>
            </>
          )}
        </div>

        {/* Error Title */}
        <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight mb-2">
          {!isOnline
            ? 'No Internet Connection'
            : isStalled
            ? 'Slow Network Connection'
            : 'Playback Error'}
        </h3>

        {/* Detailed Explanation */}
        <p className="text-sm text-white/70 max-w-xs leading-relaxed mb-6">
          {!isOnline
            ? 'Your device appears offline. Please check your Wi-Fi or mobile data to continue streaming.'
            : isStalled
            ? 'The audio stream is taking longer than usual to buffer due to network latency.'
            : mediaErrorMsg ||
              'Unable to load this audio track right now. Tap Retry to reconnect or pick another song.'}
        </p>

        {/* Actions */}
        <div className="flex items-center gap-3 w-full">
          <button
            onClick={handleRetry}
            disabled={isRetrying}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 active:scale-98 shadow-lg shadow-purple-600/30 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>{isRetrying ? 'Reconnecting...' : 'Retry Connection'}</span>
          </button>

          <button
            onClick={() => setIsDismissed(true)}
            className="px-5 py-3 rounded-2xl text-sm font-medium text-white/70 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 active:scale-98 transition"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
