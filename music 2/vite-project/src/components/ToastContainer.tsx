import React from 'react';
import { Info, Play, Pause, Heart, CheckCircle, Disc, Key, RefreshCw } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';

export const ToastContainer: React.FC = () => {
  const { toasts } = useMusicStore();

  if (toasts.length === 0) return null;

  const renderIcon = (iconName: string) => {
    switch (iconName) {
      case 'play': return <Play className="w-4 h-4 text-emerald-400 fill-emerald-400" />;
      case 'pause': return <Pause className="w-4 h-4 text-amber-400 fill-amber-400" />;
      case 'heart': return <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />;
      case 'check-circle':
      case 'check': return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case 'disc': return <Disc className="w-4 h-4 text-indigo-400" />;
      case 'key': return <Key className="w-4 h-4 text-amber-400" />;
      case 'refresh-cw': return <RefreshCw className="w-4 h-4 text-cyan-400" />;
      default: return <Info className="w-4 h-4 text-emerald-400" />;
    }
  };

  // Only take the single latest toast
  const activeToast = toasts[toasts.length - 1];
  if (!activeToast) return null;

  return (
    <>
      {/* Mobile Toast Container: One slot, placed above mini-player & nav */}
      <div
        id="mobile-toast-container"
        className="md:hidden fixed left-4 right-4 z-50 pointer-events-none flex justify-center"
        style={{
          bottom: 'calc(var(--nav-h, 60px) + var(--mini-h, 64px) + 12px + env(safe-area-inset-bottom, 0px))'
        }}
      >
        <div
          key={activeToast.id}
          className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-black/90 backdrop-blur-xl border border-white/20 text-white text-xs font-semibold shadow-2xl transition-all duration-300 animate-slide-up max-w-[90%]"
        >
          {renderIcon(activeToast.icon)}
          <span className="truncate">{activeToast.message}</span>
        </div>
      </div>

      {/* Desktop / Tablet Toast Container (1024px+ / 768px+) */}
      <div
        id="desktop-toast-container"
        className="hidden md:flex fixed bottom-20 right-6 flex-col gap-2 z-50 pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-black/85 backdrop-blur-xl border border-white/20 text-white text-xs font-medium shadow-2xl transition-all duration-300 animate-slide-up"
          >
            {renderIcon(toast.icon)}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </>
  );
};
