import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';
import { initCapacitorNative } from './services/capacitorInit';

initCapacitorNative();

if (typeof window !== 'undefined') {
  try {
    const isNative = Boolean((window as any).Capacitor?.isNativePlatform?.());
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const storedLite = localStorage.getItem('marquee_lite_mode');
    const liteEnabled = storedLite !== null ? storedLite === 'true' : (isNative || isIOS);
    if (liteEnabled) {
      document.body.classList.add('marquee-lite');
    }
    if (isNative) {
      const thermalPlugin = (window as any).Capacitor?.Plugins?.ThermalGuard;
      const applyThermal = (status: number, powerSave: boolean) => {
        if (status >= 1 || powerSave) {
          document.body.classList.add('marquee-lite');
        }
      };
      thermalPlugin?.getStatus?.().then((res: any) => applyThermal(res?.thermalStatus ?? 0, Boolean(res?.isPowerSaveMode))).catch(() => {});
      thermalPlugin?.addListener?.('thermalStatusChange', (res: any) => applyThermal(res?.thermalStatus ?? 0, Boolean(res?.isPowerSaveMode)));
    }
  } catch {}

  let rafId = 0;
  const updateAppHeight = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      document.documentElement.style.setProperty('--app-height', `${window.innerHeight}px`);
    });
  };
  updateAppHeight();
  window.addEventListener('resize', updateAppHeight, { passive: true });
  window.visualViewport?.addEventListener('resize', updateAppHeight, { passive: true });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
