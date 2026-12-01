// useLivingCover.ts - State and performance coordinator for the Living Cover effect
// Manages color extraction cross-fades, 60fps compositor pulse, hardware/FPS detection, and user preference.

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Song } from '../types';
import { extractCoverColors, ExtractedColors, DEFAULT_FALLBACK_COLORS } from '../services/coverColorService';

const STORAGE_KEY = 'marquee_cover_animation';

export interface UseLivingCoverReturn {
  currentColors: ExtractedColors;
  previousColors: ExtractedColors | null;
  isCrossFading: boolean;
  isAnimated: boolean;
  cycleDuration: string;
  isCoverAnimationEnabled: boolean;
  toggleCoverAnimation: () => void;
  isLowEndDevice: boolean;
  accentColor: string;
  dominantColor: string;
}

export function useLivingCover(
  currentSong: Song | null,
  isPlayingAudio: boolean,
  isModalOpen: boolean
): UseLivingCoverReturn {
  // User preference: default ON unless explicitly turned off
  const [isCoverAnimationEnabled, setIsCoverAnimationEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const param = new URLSearchParams(window.location.search).get('coverEffect');
    if (param === 'off') return false;
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  });

  // Low-end device detection (<3 CPU cores or prolonged <40fps)
  const [isLowEndDevice, setIsLowEndDevice] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) {
      return true;
    }
    return false;
  });

  // Prefers reduced motion
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  // Tab visibility
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return !document.hidden;
  });

  // Dual-buffer color state for 600ms cross-fading
  const [currentColors, setCurrentColors] = useState<ExtractedColors>(DEFAULT_FALLBACK_COLORS);
  const [previousColors, setPreviousColors] = useState<ExtractedColors | null>(null);
  const [isCrossFading, setIsCrossFading] = useState<boolean>(false);
  const crossFadeTimeoutRef = useRef<number | null>(null);

  // Track ID ref to prevent redundant extraction
  const lastTrackIdRef = useRef<string>('');

  // 1. Listen to visibility change & prefers-reduced-motion
  useEffect(() => {
    const handleVisibility = () => {
      setIsTabVisible(!document.hidden);
    };

    document.addEventListener('visibilitychange', handleVisibility);

    let motionQuery: MediaQueryList | null = null;
    const handleMotion = (e: MediaQueryListEvent) => {
      setIsReducedMotion(e.matches);
    };

    if (window.matchMedia) {
      motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      motionQuery.addEventListener('change', handleMotion);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (motionQuery) {
        motionQuery.removeEventListener('change', handleMotion);
      }
    };
  }, []);

  // 2. Extract colors once per track with 600ms cross-fade
  useEffect(() => {
    if (!currentSong) return;

    const trackKey = currentSong.canonicalTrackId || currentSong.id || currentSong.albumArt;
    if (trackKey === lastTrackIdRef.current) return;
    lastTrackIdRef.current = trackKey;

    let isMounted = true;

    extractCoverColors(currentSong.albumArt, trackKey, currentSong.themeColor).then((newColors) => {
      if (!isMounted) return;

      // Initiate 600ms cross-fade between old and new layers
      setPreviousColors(currentColors);
      setCurrentColors(newColors);
      setIsCrossFading(true);

      if (crossFadeTimeoutRef.current) {
        clearTimeout(crossFadeTimeoutRef.current);
      }

      crossFadeTimeoutRef.current = window.setTimeout(() => {
        if (isMounted) {
          setIsCrossFading(false);
          setPreviousColors(null);
        }
      }, 650);
    });

    return () => {
      isMounted = false;
    };
  }, [currentSong?.id, currentSong?.albumArt]);

  // 3. Lightweight runtime FPS watchdog: disable animations if <40fps for 3 consecutive seconds
  useEffect(() => {
    if (!isModalOpen || !isPlayingAudio || !isCoverAnimationEnabled || isLowEndDevice) return;

    let frameCount = 0;
    let lastTime = performance.now();
    let lowFpsConsecutiveSeconds = 0;
    let rAFId: number;

    const checkFps = (now: number) => {
      frameCount++;
      const elapsed = now - lastTime;

      if (elapsed >= 1000) {
        const fps = Math.round((frameCount * 1000) / elapsed);
        frameCount = 0;
        lastTime = now;

        if (fps < 40) {
          lowFpsConsecutiveSeconds++;
          if (lowFpsConsecutiveSeconds >= 3) {
            // Auto-disable living cover motion to protect battery & smoothness
            setIsLowEndDevice(true);
            return;
          }
        } else {
          lowFpsConsecutiveSeconds = 0;
        }
      }

      rAFId = requestAnimationFrame(checkFps);
    };

    rAFId = requestAnimationFrame(checkFps);
    return () => cancelAnimationFrame(rAFId);
  }, [isModalOpen, isPlayingAudio, isCoverAnimationEnabled, isLowEndDevice]);

  // 4. Toggle handler with localStorage persistence
  const toggleCoverAnimation = useCallback(() => {
    setIsCoverAnimationEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  // 5. Dynamic tempo pulse duration:
  // Honesty: Tempo is a fixed gentle pulse (~1.2s), not real-time YouTube audio spectrum analysis.
  // If track metadata exposes BPM, clamp cycle length 60/BPM to [0.8s, 1.6s].
  const cycleDuration = (() => {
    const rawBpm = (currentSong as any)?.bpm;
    if (typeof rawBpm === 'number' && rawBpm >= 40 && rawBpm <= 220) {
      const secondsPerBeat = 60 / rawBpm;
      const clamped = Math.max(0.8, Math.min(1.6, secondsPerBeat));
      return `${clamped.toFixed(2)}s`;
    }
    return '1.2s';
  })();

  // Animation runs ONLY when playing, modal is open, tab is visible, and animation is enabled
  const isAnimated = Boolean(
    isModalOpen &&
    isPlayingAudio &&
    isTabVisible &&
    isCoverAnimationEnabled &&
    !isLowEndDevice &&
    !isReducedMotion
  );

  return {
    currentColors,
    previousColors,
    isCrossFading,
    isAnimated,
    cycleDuration,
    isCoverAnimationEnabled,
    toggleCoverAnimation,
    isLowEndDevice,
    accentColor: currentColors.accent,
    dominantColor: currentColors.dominant
  };
}
