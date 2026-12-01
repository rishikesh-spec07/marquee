import React, { useMemo } from 'react';

interface RunningColorGlassBackgroundProps {
  dominantColor?: string;
  accentColor?: string;
  albumArt?: string;
  isPlaying?: boolean;
  intensity?: 'subtle' | 'vibrant' | 'immersive';
  className?: string;
  children?: React.ReactNode;
}

// Convert Hex to HSL, shift hue, and convert back to Hex
function shiftHexHue(hex: string, degreeShift: number, targetSat?: number, targetLight?: number): string {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }

  // Apply shifts
  let newH = ((h * 360 + degreeShift) % 360 + 360) % 360;
  let newS = targetSat !== undefined ? targetSat : Math.max(0.65, s);
  let newL = targetLight !== undefined ? targetLight : Math.min(0.55, Math.max(0.35, l));

  // Convert HSL back to RGB
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = newL < 0.5 ? newL * (1 + newS) : newL + newS - newL * newS;
  const p = 2 * newL - q;
  const red = Math.round(hue2rgb(p, q, newH / 360 + 1 / 3) * 255);
  const green = Math.round(hue2rgb(p, q, newH / 360) * 255);
  const blue = Math.round(hue2rgb(p, q, newH / 360 - 1 / 3) * 255);

  return `#${((1 << 24) + (red << 16) + (green << 8) + blue).toString(16).slice(1)}`;
}

export const RunningColorGlassBackground: React.FC<RunningColorGlassBackgroundProps> = ({
  dominantColor = '#4f46e5', // Default Indigo
  accentColor = '#ec4899',   // Default Hot Pink
  albumArt,
  isPlaying = true,
  intensity = 'immersive',
  className = '',
  children,
}) => {
  // Generate 4-part dynamic harmonic color scheme
  const { color1, color2, color3, color4 } = useMemo(() => {
    const c1 = dominantColor || '#4f46e5';
    const c2 = accentColor || '#ec4899';
    const c3 = shiftHexHue(c1, 55, 0.75, 0.45); // Warm / bright harmonic
    const c4 = shiftHexHue(c2, -70, 0.8, 0.4);  // Cool / deep harmonic
    return { color1: c1, color2: c2, color3: c3, color4: c4 };
  }, [dominantColor, accentColor]);

  const opacityMap = {
    subtle: { orbs: 'opacity-40', aurora: 'opacity-30', glass: 'bg-[#07080f]/60' },
    vibrant: { orbs: 'opacity-70', aurora: 'opacity-55', glass: 'bg-[#07080f]/45' },
    immersive: { orbs: 'opacity-85', aurora: 'opacity-70', glass: 'bg-[#07080f]/40' },
  }[intensity];

  const isPositioned = className.includes('absolute') || className.includes('fixed');
  const posClass = isPositioned ? '' : 'relative';

  return (
    <div className={`${posClass} w-full h-full overflow-hidden select-none ${className}`}>
      {/* 1. SOLID DEEP BASE (Guarantees zero bleed-through from behind) */}
      <div className="absolute inset-0 bg-[#07080f] pointer-events-none -z-30" />

      {/* 2. RUNNING COLOR GRADIENT MESH ENGINE (Under the glass) */}
      <div className={`absolute inset-0 pointer-events-none -z-20 overflow-hidden transition-opacity duration-1000 ${opacityMap.orbs}`}>
        {/* Orb 1: Dominant color (Top-Left / Center drift) */}
        <div
          className="absolute -top-[10%] -left-[10%] w-[75vw] h-[75vh] max-w-[900px] max-h-[900px] rounded-full blur-[90px] md:blur-[120px] animate-running-orb-1"
          style={{
            background: `radial-gradient(circle, ${color1}f0 0%, ${color1}66 45%, transparent 75%)`,
            animationPlayState: isPlaying ? 'running' : 'paused',
          }}
        />

        {/* Orb 2: Vibrant Accent color (Top-Right / Lyrics Area) */}
        <div
          className="absolute -top-[5%] -right-[10%] w-[70vw] h-[70vh] max-w-[850px] max-h-[850px] rounded-full blur-[100px] md:blur-[130px] animate-running-orb-2"
          style={{
            background: `radial-gradient(circle, ${color2}f0 0%, ${color2}77 45%, transparent 75%)`,
            animationPlayState: isPlaying ? 'running' : 'paused',
          }}
        />

        {/* Orb 3: Harmonic Golden/Cyan color (Bottom-Left / Controls Area) */}
        <div
          className="absolute -bottom-[15%] -left-[5%] w-[80vw] h-[70vh] max-w-[950px] max-h-[900px] rounded-full blur-[110px] md:blur-[140px] animate-running-orb-3"
          style={{
            background: `radial-gradient(circle, ${color3}ee 0%, ${color3}66 45%, transparent 75%)`,
            animationPlayState: isPlaying ? 'running' : 'paused',
          }}
        />

        {/* Orb 4: Harmonic Deep Violet/Emerald color (Bottom-Right drift) */}
        <div
          className="absolute -bottom-[10%] -right-[5%] w-[65vw] h-[65vh] max-w-[800px] max-h-[800px] rounded-full blur-[95px] md:blur-[120px] animate-running-orb-4"
          style={{
            background: `radial-gradient(circle, ${color4}ee 0%, ${color4}55 45%, transparent 75%)`,
            animationPlayState: isPlaying ? 'running' : 'paused',
          }}
        />

        {/* Rotational Multi-Color Conic Aurora Flow */}
        <div
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[130vw] h-[130vh] max-w-[1600px] max-h-[1600px] rounded-full blur-[120px] md:blur-[160px] animate-aurora-flow mix-blend-screen pointer-events-none ${opacityMap.aurora}`}
          style={{
            background: `conic-gradient(from 0deg at 50% 50%, ${color1}88 0deg, ${color2}88 90deg, ${color3}88 180deg, ${color4}88 270deg, ${color1}88 360deg)`,
            animationPlayState: isPlaying ? 'running' : 'paused',
          }}
        />

        {/* Album Artwork Ambient Reflection Bloom */}
        {albumArt && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-35 mix-blend-screen scale-150 blur-[90px] md:blur-[120px] pointer-events-none transition-all duration-1000 animate-ambient-breath"
            style={{
              backgroundImage: `url(${albumArt})`,
              animationPlayState: isPlaying ? 'running' : 'paused',
            }}
          />
        )}
      </div>

      {/* 3. ULTRA-CLEAN GLASS RETINA OPTICAL SURFACE (Over the running colors) */}
      <div
        className={`absolute inset-0 pointer-events-none -z-10 backdrop-blur-[60px] md:backdrop-blur-[90px] backdrop-saturate-[190%] ${opacityMap.glass} transition-colors duration-700`}
      >
        {/* Apple Retina Specular Micro-Grain (Eliminates digital color banding) */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.035] pointer-events-none mix-blend-overlay"
          aria-hidden="true"
        >
          <filter id="retina-glass-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#retina-glass-grain)" />
        </svg>

        {/* Specular Edge Borders & Ambient Contrast Vignette */}
        <div className="absolute inset-0 border border-white/10 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-black/35 pointer-events-none" />
        <div className="absolute inset-0 bg-radial from-transparent via-transparent to-black/55 pointer-events-none" />
      </div>

      {/* 4. FOREGROUND CONTENT */}
      {children}
    </div>
  );
};
