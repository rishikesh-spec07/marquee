/**
 * MARQUEE API Client
 * Secure communication with backend Express server.
 * Uses in-memory access token + HttpOnly cookie refresh token rotation.
 * Automatically transparently refreshes expired sessions and handles offline queues.
 */

import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export const API_BASE_URL = (
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL) ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

export function isNativeClient(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function apiUrl(endpoint: string): string {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  const normalized = endpoint.startsWith('/api')
    ? endpoint
    : endpoint.startsWith('/')
    ? `/api${endpoint}`
    : `/api/${endpoint}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

const NATIVE_REFRESH_KEY = 'marquee_native_refresh_token';

async function getNativeRefreshToken(): Promise<string | null> {
  if (!isNativeClient()) return null;
  try {
    const { value } = await Preferences.get({ key: NATIVE_REFRESH_KEY });
    return value || null;
  } catch {
    return null;
  }
}

async function setNativeRefreshToken(token: string | null): Promise<void> {
  if (!isNativeClient()) return;
  try {
    if (!token) {
      await Preferences.remove({ key: NATIVE_REFRESH_KEY });
    } else {
      await Preferences.set({ key: NATIVE_REFRESH_KEY, value: token });
    }
  } catch {}
}

export interface ApiResponse<T = any> {
  data?: T;
  error?: string;
  status: number;
}

let inMemoryAccessToken: string | null = null;
let isRefreshing = false;
let refreshSubscribers: ((token: string | null) => void)[] = [];

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

function onRefreshed(token: string | null) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

function subscribeTokenRefresh(cb: (token: string | null) => void) {
  refreshSubscribers.push(cb);
}

// Queue for actions while offline
const OFFLINE_QUEUE_KEY = 'marquee_offline_sync_queue';

export interface OfflineAction {
  id: string;
  type: 'like' | 'unlike' | 'add_to_playlist' | 'remove_from_playlist' | 'play_history' | 'lyrics_offset';
  payload: any;
  timestamp: number;
}

export function getOfflineQueue(): OfflineAction[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function queueOfflineAction(action: Omit<OfflineAction, 'id' | 'timestamp'>): void {
  try {
    const queue = getOfflineQueue();
    queue.push({
      ...action,
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    });
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch (e) {
    console.warn('[OfflineQueue] Failed to enqueue action:', e);
  }
}

export function clearOfflineQueue(): void {
  try {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
  } catch {}
}

/**
 * Core fetch wrapper with auto-retry and token refresh
 */
export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {},
  isRetry = false
): Promise<ApiResponse<T>> {
  // Normalize path (supports either '/api/...' or '/...')
  const url = apiUrl(endpoint);
  const native = isNativeClient();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(native ? { 'X-Client': 'native' } : {}),
    ...(options.headers as Record<string, string>),
  };

  if (inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'include', // Sends HttpOnly refresh cookies on web
    });

    // 401 Unauthorized handling with Token Rotation (exempt /history to avoid session resets)
    if (res.status === 401 && !isRetry && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/signup') && !endpoint.includes('/history')) {
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const nativeRefresh = native ? await getNativeRefreshToken() : null;
          const refreshRes = await fetch(apiUrl('/api/auth/refresh'), {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(native ? { 'X-Client': 'native' } : {}),
            },
            ...(native && nativeRefresh ? { body: JSON.stringify({ refreshToken: nativeRefresh }) } : {}),
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            const newToken = refreshData.accessToken;
            setAccessToken(newToken);
            if (native && refreshData.refreshToken) {
              await setNativeRefreshToken(refreshData.refreshToken);
            }
            onRefreshed(newToken);
            isRefreshing = false;

            // Retry original request
            return apiRequest<T>(endpoint, options, true);
          } else {
            setAccessToken(null);
            if (native) await setNativeRefreshToken(null);
            onRefreshed(null);
            isRefreshing = false;
          }
        } catch (refreshErr) {
          setAccessToken(null);
          onRefreshed(null);
          isRefreshing = false;
        }
      } else {
        // Wait for active refresh
        return new Promise((resolve) => {
          subscribeTokenRefresh((newToken) => {
            if (newToken) {
              resolve(apiRequest<T>(endpoint, options, true));
            } else {
              resolve({ status: 401, error: 'Session expired' });
            }
          });
        });
      }
    }

    const contentType = res.headers.get('content-type') || '';
    let data: any = null;
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }

    if (!res.ok) {
      return {
        status: res.status,
        error: (data && data.error) || (data && data.message) || `Request failed with status ${res.status}`,
      };
    }

    if (native && data && typeof data === 'object' && data.refreshToken) {
      await setNativeRefreshToken(data.refreshToken);
    }

    return { status: res.status, data };
  } catch (err: any) {
    // Network failure (offline / server unreachable)
    return {
      status: 0,
      error: err.message || 'Network connection failed.',
    };
  }
}

/**
 * Replays queued offline changes when network is restored
 */
export async function syncOfflineQueue(): Promise<{ processed: number; errors: number }> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { processed: 0, errors: 0 };

  let processed = 0;
  let errors = 0;
  const remaining: OfflineAction[] = [];

  for (const action of queue) {
    try {
      if (action.type === 'like') {
        const res = await api.likes.add(action.payload.videoId, action.payload.track);
        if (res.error) errors++;
        else processed++;
      } else if (action.type === 'unlike') {
        const res = await api.likes.remove(action.payload.videoId);
        if (res.error) errors++;
        else processed++;
      } else if (action.type === 'add_to_playlist') {
        const res = await api.playlists.addTrack(action.payload.playlistId, action.payload.videoId, action.payload.track);
        if (res.error) errors++;
        else processed++;
      } else if (action.type === 'remove_from_playlist') {
        const res = await api.playlists.removeTrack(action.payload.playlistId, action.payload.videoId);
        if (res.error) errors++;
        else processed++;
      } else if (action.type === 'play_history') {
        await api.history.recordPlay(action.payload);
        processed++;
      } else if (action.type === 'lyrics_offset') {
        await api.lyrics.setOffset(action.payload.videoId, action.payload.offsetMs);
        processed++;
      }
    } catch {
      remaining.push(action);
      errors++;
    }
  }

  if (remaining.length > 0) {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  } else {
    clearOfflineQueue();
  }

  return { processed, errors };
}

// Window online event auto-sync
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.log('[MARQUEE] Connection restored. Synchronizing offline queue...');
    syncOfflineQueue();
  });
}

/**
 * Structured API Endpoints
 */
export const api = {
  auth: {
    signup: (data: { email: string; username: string; password: string; displayName?: string; avatarUrl?: string }) =>
      apiRequest('/auth/signup', { method: 'POST', body: JSON.stringify(data) }),

    login: (data: { emailOrUsername: string; password: string }) =>
      apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(data) }),

    logout: async () => {
      setAccessToken(null);
      const nativeRefresh = await getNativeRefreshToken();
      await setNativeRefreshToken(null);
      return apiRequest('/auth/logout', {
        method: 'POST',
        ...(nativeRefresh ? { body: JSON.stringify({ refreshToken: nativeRefresh }) } : {}),
      });
    },

    refresh: async () => {
      const nativeRefresh = await getNativeRefreshToken();
      return apiRequest('/auth/refresh', {
        method: 'POST',
        ...(nativeRefresh ? { body: JSON.stringify({ refreshToken: nativeRefresh }) } : {}),
      });
    },

    me: () => apiRequest('/auth/me'),

    updateProfile: (data: { displayName?: string; avatarUrl?: string }) =>
      apiRequest('/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),

    forgotPassword: (email: string) =>
      apiRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

    resetPassword: (data: { token: string; newPassword: string }) =>
      apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify(data) }),
  },

  library: {
    bootstrap: () => apiRequest('/library/bootstrap'),

    mergeGuestData: (guestData: any) =>
      apiRequest('/library/merge-guest-data', { method: 'POST', body: JSON.stringify(guestData) }),
  },

  likes: {
    getAll: () => apiRequest('/likes'),

    add: (videoId: string, track?: any) =>
      apiRequest(`/likes/${encodeURIComponent(videoId)}`, {
        method: 'POST',
        body: JSON.stringify({ track }),
      }),

    remove: (videoId: string) =>
      apiRequest(`/likes/${encodeURIComponent(videoId)}`, { method: 'DELETE' }),
  },

  playlists: {
    getAll: () => apiRequest('/playlists'),

    get: (id: string) => apiRequest(`/playlists/${id}`),

    create: (data: { name: string; description?: string; cover_url?: string; is_public?: boolean }) =>
      apiRequest('/playlists', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: string, data: { name?: string; description?: string; cover_url?: string }) =>
      apiRequest(`/playlists/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

    delete: (id: string) => apiRequest(`/playlists/${id}`, { method: 'DELETE' }),

    addTrack: (playlistId: string, videoId: string, track?: any) =>
      apiRequest(`/playlists/${playlistId}/tracks`, {
        method: 'POST',
        body: JSON.stringify({ videoId, track }),
      }),

    removeTrack: (playlistId: string, videoId: string) =>
      apiRequest(`/playlists/${playlistId}/tracks/${encodeURIComponent(videoId)}`, { method: 'DELETE' }),

    reorder: (playlistId: string, trackVideoIds: string[]) =>
      apiRequest(`/playlists/${playlistId}/order`, {
        method: 'PUT',
        body: JSON.stringify({ trackVideoIds }),
      }),
  },

  history: {
    recordPlay: async (data: {
      videoId: string;
      listenedSeconds?: number;
      completed?: boolean;
      skipped?: boolean;
      source?: string;
      track?: any;
    }) => {
      try {
        const res = await apiRequest('/history', { method: 'POST', body: JSON.stringify(data) });
        // Silently queue offline action if unauthorized (guest), rate-limited, or server down
        if (!res || res.status === 401 || res.status === 429 || res.status >= 500) {
          queueOfflineAction({
            type: 'play_history',
            payload: data,
          });
        }
        return res;
      } catch {
        queueOfflineAction({
          type: 'play_history',
          payload: data,
        });
        return { status: 0, error: 'Offline / silent fallback' };
      }
    },

    get: (limit = 50) => apiRequest(`/history?limit=${limit}`),
  },

  lyrics: {
    setOffset: (videoId: string, offsetMs: number) =>
      apiRequest(`/lyrics-offset/${encodeURIComponent(videoId)}`, {
        method: 'PUT',
        body: JSON.stringify({ offset_ms: offsetMs }),
      }),
  },

  settings: {
    get: () => apiRequest('/settings'),
    update: (data: any) => apiRequest('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  },

  searches: {
    get: (scope = 'global') => apiRequest(`/recent-searches?scope=${scope}`),
    add: (scope: string, query: string) =>
      apiRequest('/recent-searches', { method: 'POST', body: JSON.stringify({ scope, query }) }),
    delete: (scope?: string, id?: number) => {
      let q = '';
      if (id) q = `?id=${id}`;
      else if (scope) q = `?scope=${scope}`;
      return apiRequest(`/recent-searches${q}`, { method: 'DELETE' });
    },
  },

  tracks: {
    sync: (track: any) => apiRequest('/tracks/sync', { method: 'POST', body: JSON.stringify(track) }),
  },
};
