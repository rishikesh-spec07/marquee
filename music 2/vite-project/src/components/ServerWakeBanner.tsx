import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { apiUrl } from '../services/apiClient';

type WakeStatus = 'idle' | 'waking' | 'ready' | 'timeout';

export const ServerWakeBanner: React.FC = () => {
  const [status, setStatus] = useState<WakeStatus>('idle');
  const startRef = useRef<number>(Date.now());
  const retryTimerRef = useRef<number | null>(null);
  const slowTimerRef = useRef<number | null>(null);

  const checkServer = async () => {
    try {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 8000);
      const res = await fetch(apiUrl('/api/health'), { signal: controller.signal });
      window.clearTimeout(t);
      if (res.ok) {
        if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
        if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
        setStatus('ready');
        return;
      }
    } catch {
      // Server still waking up or unreachable
    }

    const elapsed = Date.now() - startRef.current;
    if (elapsed >= 90000) {
      setStatus('timeout');
      return;
    }

    setStatus('waking');
    retryTimerRef.current = window.setTimeout(checkServer, 4000);
  };

  useEffect(() => {
    startRef.current = Date.now();
    slowTimerRef.current = window.setTimeout(() => {
      setStatus((prev) => (prev === 'idle' ? 'waking' : prev));
    }, 5000);

    checkServer();

    return () => {
      if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, []);

  if (status === 'idle' || status === 'ready') return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-full bg-black/80 backdrop-blur-xl border border-white/15 shadow-2xl flex items-center gap-2.5 text-xs text-white">
      {status === 'waking' ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-300" />
          <span>Waking up the server...</span>
        </>
      ) : (
        <>
          <span className="text-white/80">Server is taking longer than expected.</span>
          <button
            onClick={() => {
              startRef.current = Date.now();
              setStatus('waking');
              checkServer();
            }}
            className="px-3 py-1 rounded-full bg-white text-black font-bold text-[11px] flex items-center gap-1 hover:scale-105 transition cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </>
      )}
    </div>
  );
};
