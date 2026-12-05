import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';
import { initCapacitorNative } from './services/capacitorInit';

initCapacitorNative();

if (typeof window !== 'undefined') {
  try {
    const isNative = Boolean((window as any).Capacitor?.isNativePlatform?.());
    const storedLite = localStorage.getItem('marquee_lite_mode');
    const liteEnabled = storedLite !== null ? storedLite === 'true' : isNative;
    if (liteEnabled) {
      document.body.classList.add('marquee-lite');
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
