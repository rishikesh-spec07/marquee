import React, { useState, useEffect } from 'react';
import { useMusicStore } from '../store/useMusicStore';
import { MarqueeMovingLogo } from './MarqueeMovingLogo';

interface IntroLogoSplashProps {
  onFinish?: () => void;
}

export const IntroLogoSplash: React.FC<IntroLogoSplashProps> = ({ onFinish }) => {
  const { appSettings } = useMusicStore();
  const themeColor = appSettings?.artistThemeColor || '#1DB954';

  // Immediately visible upon page load/refresh (0ms start delay)
  const [stage, setStage] = useState<'pop' | 'exit' | 'done'>('pop');

  useEffect(() => {
    // 0ms - 800ms: Fully visible with active 60FPS fluid waves & spinning vinyl turntable
    // 800ms - 1100ms: Smooth fast dissolve transition into the website
    // 1100ms: Completely unmounts
    const exitTimer = setTimeout(() => {
      setStage('exit');
    }, 800);

    const doneTimer = setTimeout(() => {
      setStage('done');
      if (onFinish) onFinish();
    }, 1100);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleInstantEnter = () => {
    setStage('exit');
    setTimeout(() => {
      setStage('done');
      if (onFinish) onFinish();
    }, 120);
  };

  if (stage === 'done') return null;

  return (
    <div
      onClick={handleInstantEnter}
      className={`fixed inset-0 z-[99999] flex items-center justify-center cursor-pointer select-none transition-all duration-300 ease-out overflow-hidden bg-black/60 ${
        stage === 'exit'
          ? 'opacity-0 scale-105 pointer-events-none blur-[4px]'
          : 'opacity-100 scale-100'
      }`}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backdropFilter: 'blur(50px) saturate(180%)',
        WebkitBackdropFilter: 'blur(50px) saturate(180%)'
      }}
      title="Click anywhere to skip intro"
    >
      {/* Full-Screen Ultra-Deep Glassmorphism Ambient Blur Layer */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-500"
        style={{
          backdropFilter: 'blur(60px)',
          WebkitBackdropFilter: 'blur(60px)',
          background: 'radial-gradient(circle at 50% 50%, rgba(147, 51, 234, 0.28) 0%, rgba(88, 28, 135, 0.2) 40%, rgba(10, 4, 18, 0.75) 80%, rgba(0, 0, 0, 0.85) 100%)',
          opacity: stage === 'pop' ? 1 : 0
        }}
      />

      {/* Atmospheric Full Blur Glow Core */}
      <div
        className="absolute w-[800px] h-[800px] rounded-full blur-[140px] pointer-events-none transition-opacity duration-500"
        style={{
          background: 'radial-gradient(circle, rgba(255, 255, 255, 0.18) 0%, rgba(168, 85, 247, 0.35) 35%, rgba(88, 28, 135, 0.2) 65%, transparent 85%)',
          opacity: stage === 'pop' ? 0.95 : 0
        }}
      />

      {/* Soft Luminous Sonic Ripple Waves (Softly Blurred) */}
      <div
        className={`absolute rounded-full border border-white/15 transition-all duration-700 ease-out pointer-events-none blur-[0.5px] shadow-[0_0_40px_rgba(255,255,255,0.08)] ${
          stage === 'pop' ? 'w-[520px] h-[520px] opacity-35 scale-100' : 'w-24 h-24 opacity-0 scale-50'
        }`}
      />
      <div
        className={`absolute rounded-full border border-purple-400/20 transition-all duration-800 delay-100 ease-out pointer-events-none blur-[0.5px] shadow-[0_0_50px_rgba(168,85,247,0.12)] ${
          stage === 'pop' ? 'w-[760px] h-[760px] opacity-25 scale-100' : 'w-36 h-36 opacity-0 scale-50'
        }`}
      />

      {/* Center 3D Animated Marquee Logo with Moving Waves & Spinning Turntable */}
      <div
        className="relative z-10 flex flex-col items-center justify-center transition-all duration-250 ease-out px-4 w-full max-w-[560px]"
        style={{
          transform: stage === 'exit' ? 'scale(1.06) translateY(-4px)' : 'scale(1) translateY(0)',
          opacity: stage === 'exit' ? 0 : 1
        }}
      >
        <MarqueeMovingLogo
          themeColor={themeColor}
          isPlaying={true}
          showText={true}
        />
      </div>
    </div>
  );
};
