import { create } from 'zustand';
import type { Song, Movie, Playlist, EqualizerState, VisualizerMode, RepeatMode, ViewMode, Category, SourceType, PlayerAudioState, PlaybackStatus } from '../types';
import { SONGS_CATALOG } from '../data/songsData';
import { musicPlayer } from '../services/playerCore';
import { fetchAllTimeSongs } from '../services/musicService';
import { songRadioService } from '../services/songRadioService';
import { recommendationEngine } from '../services/recommendationEngine';
import { playlistStorage } from '../services/playlistStorage';
import { enrichPlaylistTrack } from '../services/youtubeResolver';
import { api, setAccessToken, getAccessToken, syncOfflineQueue, queueOfflineAction } from '../services/apiClient';


export interface AppSettings {
  artistThemeColor: string;
  artistThemeName: string;
  themeMode?: 'vision-glass' | 'oled-dark' | 'deep-charcoal';
  enableSpatialGlow: boolean;
  enableCursorFollower: boolean;
  streamingQuality: 'low' | 'normal' | 'high' | 'lossless';
  smartAdaptiveBitrate: boolean;
  smartAudioEnhancer: boolean;
  smartSilenceDetection: boolean;
  smartSleepTimer: number;
  smartAutoCacheClean: boolean;
  normalizeVolume: boolean;
  volumeLevel: 'quiet' | 'normal' | 'loud';
  crossfadeDuration: number;
  gaplessPlayback: boolean;
  spatialSurroundEngine: boolean;
  autoPlaySimilar: boolean;
  autoShowLyrics: boolean;
  showCanvasVideo: boolean;
  desktopNotifications: boolean;
  privateSession: boolean;
  shareListeningActivity: boolean;
  showTopGenresPublic: boolean;
  showRecentlyPlayedProfile: boolean;
  cacheSizeBytes: number;
}

export interface UserProfile {
  name: string;
  email?: string;
  username?: string;
  role?: string;
  avatarUrl: string;
  location?: string;
  monthlyListeners?: string;
  followersCount?: number;
  followingCount?: number;
  tagline?: string;
  bio?: string;
  genres?: string[];
}

interface ToastItem {
  id: string;
  message: string;
  icon: string;
}

interface MusicStoreState {
  // Application & Theme Settings
  appSettings: AppSettings;
  updateAppSettings: (settings: Partial<AppSettings>) => void;
  clearAudioCache: () => void;

  // User Profile & Authentication
  isScrolled: boolean;
  setIsScrolled: (scrolled: boolean) => void;
  isHeaderVisible: boolean;
  setIsHeaderVisible: (visible: boolean) => void;

  userProfile: UserProfile;
  isAuthenticated: boolean;
  showAuthModal: boolean;
  showSearchModal: boolean;
  openSearchModal: () => void;
  closeSearchModal: () => void;
  toggleSearchModal: () => void;
  recentlyPlayed: Song[];
  updateUserProfile: (profile: Partial<UserProfile>) => void;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  signup: (name: string, email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  initBackendSync: () => Promise<void>;
  syncLibraryFromBackend: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithApple: () => Promise<void>;
  loginWithX: () => Promise<void>;
  loginWithInstagram: () => Promise<void>;
  loginWithFacebook: () => Promise<void>;
  loginWithLinkedIn: () => Promise<void>;
  loginWithTwitter: () => Promise<void>;
  toggleAuthModal: () => void;
  openAuthModal: (meta?: any) => void;
  closeAuthModal: () => void;
  addToRecentlyPlayed: (song: Song) => void;
  totalListeningSeconds: number;
  tracksPlayedCount: number;

  // Guest merge state
  showGuestMergePrompt: boolean;
  guestMergeSummary: {
    likesCount: number;
    playlistsCount: number;
    historyCount: number;
  };
  mergeGuestData: () => void;
  dismissGuestMerge: () => void;

  // Continuous Playback & Queue Management
  manualQueue: Song[];
  autoQueue: Song[];
  isContinuousPlayEnabled: boolean;
  consecutiveFailureCount: number;
  addToManualQueue: (song: Song) => void;
  removeFromManualQueue: (trackId: string) => void;
  clearManualQueue: () => void;
  setManualQueue: (songs: Song[]) => void;
  generateAutoQueue: (seedTrack: Song) => Promise<void>;
  refillAutoQueue: (seedTrack: Song) => Promise<void>;
  toggleContinuousPlay: () => void;
  resetFailureCount: () => void;

  // Playback state - Single Source of Truth activeTrack & lifecycle
  selectedTrack: Song | null;
  loadingTrack: Song | null;
  activeTrack: Song | null;
  activeTrackId: string | null;
  playbackRequestId: number;
  playbackStatus: PlaybackStatus;
  songsCatalog: Song[];
  activeSongIndex: number;
  isPlayingAudio: boolean;
  hasPlaybackStarted: boolean;
  setHasPlaybackStarted: (started: boolean) => void;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  isShuffle: boolean;
  currentTime: number;
  duration: number | null;

  // Real-time Audio Diagnostics & Engine State
  audioState: PlayerAudioState;
  activeEngine: SourceType;
  mediaErrorMsg: string | null;
  debugLogs: string[];
  showDebugPanel: boolean;

  // Layout & UI State
  isSidebarExpanded: boolean;
  showContextDrawer: boolean;
  contextDrawerView: 'lyrics' | 'visualizer';

  // View & UI Toggles
  currentCategory: Category;
  viewMode: ViewMode;
  activeView: string;
  activeSubTab: 'grid' | 'split' | 'lyrics';
  setActiveSubTab: (tab: 'grid' | 'split' | 'lyrics') => void;
  searchQuery: string;
  showLyricsPanel: boolean;
  showQueueModal: boolean;
  showEqualizer: boolean;
  showApiKeyModal: boolean;
  showPlaylistsModal: boolean;
  showFullPlayerModal: boolean;
  showIntroSplash: boolean;
  setShowIntroSplash: (show: boolean) => void;
  visualizerMode: VisualizerMode;
  equalizerState: EqualizerState;

  // Movies & Recommendations
  moviesList: Movie[];
  heroMovies: Movie[];

  // User Library
  favorites: Set<string>;
  favoriteSongs: Set<string>;
  playlists: Playlist[];
  activePlaylistId: string | null;
  activePlaylistName: string | null;
  activePlaylistSongs: Song[];
  toasts: ToastItem[];

  // Actions
  loadAllTimeSongs: () => Promise<void>;
  playSong: (song: Song) => Promise<boolean>;
  playTrack: (song: Song) => Promise<boolean>;
  playPlaylist: (playlistOrId: any, startIndex?: number) => Promise<boolean>;
  playSongAtIndex: (index: number) => void;
  togglePlay: () => void;
  playNext: () => void;
  playPrev: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setRepeatMode: (mode: RepeatMode) => void;
  toggleShuffle: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (dur: number | null) => void;

  setAudioState: (state: PlayerAudioState) => void;
  setActiveEngine: (engine: SourceType) => void;
  setMediaErrorMsg: (msg: string | null) => void;
  addDebugLog: (log: string) => void;
  toggleDebugPanel: () => void;

  toggleSidebar: () => void;
  toggleContextDrawer: () => void;
  setContextDrawerView: (view: 'lyrics' | 'visualizer') => void;

  setCategory: (category: Category) => void;
  setViewMode: (mode: ViewMode) => void;
  setActiveView: (view: string) => void;
  setSearchQuery: (query: string) => void;
  setSongsCatalog: (songs: Song[]) => void;
  setMoviesList: (movies: Movie[]) => void;

  toggleLyricsPanel: () => void;
  toggleQueueModal: () => void;
  toggleEqualizer: () => void;
  toggleApiKeyModal: () => void;
  togglePlaylistsModal: () => void;
  toggleFullPlayerModal: () => void;
  openFullPlayerModal: () => void;
  setVisualizerMode: (mode: VisualizerMode) => void;
  setEqualizerState: (eq: Partial<EqualizerState>) => void;

  // Dedicated Video State & Actions (Separated from Music Player)
  activeVideo: Movie | null;
  isVideoPlaying: boolean;
  videoCurrentTime: number;
  videoDuration: number;
  videoVolume: number;
  isVideoMuted: boolean;
  videoError: string | null;

  openVideo: (movie: Movie) => void;
  closeVideo: () => void;
  setVideoPlaying: (playing: boolean) => void;
  setVideoCurrentTime: (time: number) => void;
  setVideoDuration: (dur: number) => void;
  setVideoVolume: (vol: number) => void;
  toggleVideoMute: () => void;
  setVideoError: (err: string | null) => void;

  toggleMovieFavorite: (id: string) => void;
  toggleSongFavorite: (id: string) => void;
  clearFavoriteSongs: () => void;
  isFavorite: (id: string) => boolean;

  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
  openPlaylistView: (id: string) => void;
  showAddToPlaylistModal: boolean;
  songForPlaylistModal: Song | null;
  openAddToPlaylistModal: (song: Song) => void;
  closeAddToPlaylistModal: () => void;

  addPlaylist: (name: string, description?: string) => string;
  removePlaylist: (id: string) => void;
  editPlaylist: (id: string, name: string, description?: string) => void;
  addSongToPlaylist: (playlistId: string, song: Song | string) => boolean;
  removeSongFromPlaylist: (playlistId: string, songId: string) => void;
  showToast: (message: string, icon?: string) => void;
  removeToast: (id: string) => void;
}

const DEFAULT_APP_SETTINGS: AppSettings = {
  artistThemeColor: '#1DB954',
  artistThemeName: 'Spotify Emerald',
  themeMode: 'vision-glass',
  enableSpatialGlow: true,
  enableCursorFollower: true,
  streamingQuality: 'lossless',
  smartAdaptiveBitrate: true,
  smartAudioEnhancer: true,
  smartSilenceDetection: true,
  smartSleepTimer: 0,
  smartAutoCacheClean: true,
  normalizeVolume: true,
  volumeLevel: 'normal',
  crossfadeDuration: 4,
  gaplessPlayback: true,
  spatialSurroundEngine: true,
  autoPlaySimilar: true,
  autoShowLyrics: true,
  showCanvasVideo: true,
  desktopNotifications: false,
  privateSession: false,
  shareListeningActivity: true,
  showTopGenresPublic: true,
  showRecentlyPlayedProfile: true,
  cacheSizeBytes: 1420000000
};

const getInitialAppSettings = (): AppSettings => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('app_settings');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.artistThemeColor === '#F3C649' || parsed.artistThemeName?.includes('Nova Gold')) {
          parsed.artistThemeColor = '#1DB954';
          parsed.artistThemeName = 'Spotify Emerald';
          localStorage.setItem('app_settings', JSON.stringify(parsed));
        }
        return { ...DEFAULT_APP_SETTINGS, ...parsed };
      }
    }
  } catch (e) {}
  return DEFAULT_APP_SETTINGS;
};

const DEFAULT_USER_PROFILE: UserProfile = {
  name: 'Guest',
  email: '',
  username: '@guest',
  role: 'Guest Listener',
  avatarUrl: '',
  location: 'Global',
  monthlyListeners: '0',
  tagline: 'Sign in to sync your playlists and liked songs.',
  bio: 'Sign in to sync your playlists and liked songs.',
  genres: []
};

const OLD_DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb';

function sanitizeAvatarUrl(url?: string | null): string {
  if (!url || url.startsWith(OLD_DEFAULT_AVATAR)) return '';
  return url;
}

const getInitialUserProfile = (): UserProfile => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('user_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...DEFAULT_USER_PROFILE,
          ...parsed,
          avatarUrl: sanitizeAvatarUrl(parsed?.avatarUrl),
        };
      }
    }
  } catch (e) {}
  return DEFAULT_USER_PROFILE;
};

const getInitialAuthState = (): boolean => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const session = localStorage.getItem('music_auth_session');
      if (session !== null) {
        if (session === 'false') return false;
        if (session === 'true') return true;
        try {
          const parsed = JSON.parse(session);
          return !!parsed?.email;
        } catch (e) {
          return true;
        }
      }
    }
  } catch (e) {}
  return true; // Default session so app starts authenticated, can be signed out anytime
};

const getInitialRecentlyPlayed = (): Song[] => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('recently_played');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    }
  } catch (e) {}
  return [...SONGS_CATALOG.slice(0, 4)];
};

const getInitialFavoriteSongs = (): Set<string> => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('liked_songs');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          const isLegacyPreseeded =
            parsed.length === 3 &&
            parsed[0] === 'track-tauba-tauba' &&
            parsed[1] === 'track-chaleya' &&
            parsed[2] === 'track-kesariya';
          if (isLegacyPreseeded && !localStorage.getItem('marquee_migrated_empty_likes_v1')) {
            localStorage.setItem('marquee_migrated_empty_likes_v1', '1');
            localStorage.setItem('liked_songs', '[]');
            return new Set();
          }
          return new Set(parsed);
        }
      }
    }
  } catch (e) {}
  return new Set();
};

const getInitialListeningStats = (): { totalListeningSeconds: number; tracksPlayedCount: number } => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('marquee_listening_stats_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          totalListeningSeconds: Number(parsed?.totalListeningSeconds) || 0,
          tracksPlayedCount: Number(parsed?.tracksPlayedCount) || 0,
        };
      }
    }
  } catch (e) {}
  return { totalListeningSeconds: 0, tracksPlayedCount: 0 };
};

const getInitialPlaylists = (): Playlist[] => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('user_custom_playlists');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {}
  return [];
};

export const useMusicStore = create<MusicStoreState>((set, get) => ({
  appSettings: getInitialAppSettings(),

  updateAppSettings: (settings) =>
    set((state) => {
      const updated = { ...state.appSettings, ...settings };
      try {
        localStorage.setItem('app_settings', JSON.stringify(updated));
      } catch (e) {}
      return { appSettings: updated };
    }),

  clearAudioCache: () =>
    set((state) => {
      const updated = { ...state.appSettings, cacheSizeBytes: 0 };
      try {
        localStorage.setItem('app_settings', JSON.stringify(updated));
      } catch (e) {}
      get().showToast('Audio cache cleared successfully', 'check');
      return { appSettings: updated };
    }),

  isScrolled: false,
  setIsScrolled: (scrolled: boolean) => set({ isScrolled: scrolled }),
  isHeaderVisible: true,
  setIsHeaderVisible: (visible: boolean) => set({ isHeaderVisible: visible }),
  showIntroSplash: true,
  setShowIntroSplash: (show: boolean) => set({ showIntroSplash: show }),

  userProfile: getInitialUserProfile(),
  isAuthenticated: getInitialAuthState(),
  recentlyPlayed: getInitialRecentlyPlayed(),

  updateUserProfile: (profile) =>
    set((state) => {
      const updated = { ...state.userProfile, ...profile };
      try {
        localStorage.setItem('user_profile', JSON.stringify(updated));
      } catch (e) {}
      return { userProfile: updated };
    }),

  login: async (identifier: string, password?: string) => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      return { success: false, error: 'Please enter your email or username.' };
    }

    try {
      // 1. Authenticate with backend API
      const res = await api.auth.login({
        emailOrUsername: cleanId,
        password: password || 'Password123!',
      });

      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
        const backendUser = res.data.user;
        const current = get().userProfile;
        const updated: UserProfile = {
          ...current,
          name: backendUser.displayName || backendUser.username,
          email: backendUser.email,
          username: `@${backendUser.username.replace('@', '')}`,
          avatarUrl: sanitizeAvatarUrl(backendUser.avatarUrl) || sanitizeAvatarUrl(current.avatarUrl),
        };

        try {
          localStorage.setItem('music_auth_session', JSON.stringify({ identifier: cleanId, loggedInAt: Date.now() }));
          localStorage.setItem('user_profile', JSON.stringify(updated));
        } catch (e) {}

        set({
          isAuthenticated: true,
          userProfile: updated,
          showAuthModal: false,
        });

        // Bootstrap user's cloud library (likes, playlists, history, settings)
        await get().syncLibraryFromBackend();

        get().showToast('Welcome back! Signed in successfully.', 'check');
        return { success: true };
      } else if (res.status === 400 || res.status === 401) {
        return { success: false, error: res.error || 'Invalid email or password.' };
      }
    } catch (err: any) {
      console.warn('[AUTH] Backend login attempt notice:', err?.message);
    }

    // Offline / fallback login
    const isEmail = cleanId.includes('@') && cleanId.includes('.');
    const current = get().userProfile;
    let updated: UserProfile;
    if (isEmail) {
      updated = {
        ...current,
        email: cleanId,
        username: current.username || `@${cleanId.split('@')[0]}`,
      };
    } else {
      const usernameFormat = cleanId.startsWith('@') ? cleanId : `@${cleanId}`;
      updated = {
        ...current,
        username: usernameFormat,
        name: current.name !== 'John Doe' ? current.name : cleanId.replace('@', ''),
      };
    }

    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ identifier: cleanId, loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}

    set({
      isAuthenticated: true,
      userProfile: updated,
      showAuthModal: false,
    });

    get().showToast('Welcome back! Signed in in offline mode.', 'check');
    return { success: true };
  },

  signup: async (name: string, email: string, password?: string) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanName) {
      return { success: false, error: 'Please enter your name.' };
    }
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    // Backend requires username between 3-50 chars: alphanumeric or underscore
    let rawUsername = cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (rawUsername.length < 3) {
      rawUsername = `user_${rawUsername}${Math.floor(100 + Math.random() * 900)}`;
    }

    try {
      const res = await api.auth.signup({
        email: cleanEmail,
        username: rawUsername,
        password: password || 'Password123!',
        displayName: cleanName,
      });

      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
        const backendUser = res.data.user;
        const updated: UserProfile = {
          name: backendUser.displayName || cleanName,
          email: backendUser.email,
          username: `@${backendUser.username.replace('@', '')}`,
          role: 'Music Enthusiast',
          avatarUrl: sanitizeAvatarUrl(backendUser.avatarUrl),
          location: 'Global',
          monthlyListeners: '0',
          followersCount: 0,
          followingCount: 0,
          tagline: 'Music listener & curator.',
          bio: 'Discovering tracks and curated playlists on SoundSphere.',
          genres: ['Synth-pop', 'Pop', 'Chillwave'],
        };

        try {
          localStorage.setItem('music_auth_session', JSON.stringify({ email: cleanEmail, loggedInAt: Date.now() }));
          localStorage.setItem('user_profile', JSON.stringify(updated));
        } catch (e) {}

        set({
          isAuthenticated: true,
          userProfile: updated,
          showAuthModal: false,
        });

        // Sync local guest tracks and playlists to the new account!
        const guestLikes = Array.from(get().favoriteSongs);
        const guestPlaylists = get().playlists;
        if (guestLikes.length > 0 || guestPlaylists.length > 0) {
          api.library.mergeGuestData({
            likes: guestLikes,
            playlists: guestPlaylists,
          }).catch(() => {});
        }

        get().showToast(`Account created! Welcome, ${cleanName}.`, 'check');
        return { success: true };
      } else if (res.status === 400 || res.status === 409) {
        return { success: false, error: res.error || 'Registration failed.' };
      }
    } catch (err: any) {
      console.warn('[AUTH] Backend signup attempt notice:', err?.message);
    }

    // Offline / fallback signup
    const updated: UserProfile = {
      name: cleanName,
      email: cleanEmail,
      username: `@${rawUsername}`,
      role: 'Music Enthusiast',
      avatarUrl: '',
      location: 'Global',
      monthlyListeners: '0',
      followersCount: 0,
      followingCount: 0,
      tagline: 'Music listener & curator.',
      bio: 'Discovering tracks and curated playlists on MARQUEE.',
      genres: ['Synth-pop', 'Pop', 'Chillwave'],
    };

    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: cleanEmail, loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}

    set({
      isAuthenticated: true,
      userProfile: updated,
      showAuthModal: false,
    });

    get().showToast(`Account created! Welcome, ${cleanName}.`, 'check');
    return { success: true };
  },

  logout: () => {
    try {
      api.auth.logout().catch(() => {});
      setAccessToken(null);
      localStorage.setItem('music_auth_session', 'false');
      localStorage.removeItem('user_profile');
      localStorage.setItem('liked_songs', '[]');
      localStorage.removeItem('marquee_listening_stats_v1');
    } catch (e) {}
    set({
      isAuthenticated: false,
      userProfile: DEFAULT_USER_PROFILE,
      favoriteSongs: new Set(),
      playlists: [],
      totalListeningSeconds: 0,
      tracksPlayedCount: 0,
    });
    get().showToast('Logged out of your account.', 'info');
  },

  syncLibraryFromBackend: async () => {
    try {
      const res = await api.library.bootstrap();
      if (res.data) {
        const { likedVideoIds, playlists, recentlyPlayed } = res.data;
        const updates: Partial<MusicStoreState> = {};

        if (Array.isArray(likedVideoIds)) {
          const newSet = new Set(likedVideoIds);
          updates.favoriteSongs = newSet;
          try {
            localStorage.setItem('liked_songs', JSON.stringify(Array.from(newSet)));
          } catch (e) {}
        }

        if (Array.isArray(playlists)) {
          const mappedPlaylists: Playlist[] = playlists.map((p: any) => ({
            id: String(p.id),
            name: p.name,
            description: p.description || '',
            coverArt: p.coverUrl || (p.covers && p.covers[0]) || undefined,
            songs: p.tracks && p.tracks.length > 0 ? p.tracks : (p.songs || []),
          }));
          updates.playlists = mappedPlaylists;
          try {
            localStorage.setItem('user_custom_playlists', JSON.stringify(mappedPlaylists));
          } catch (e) {}
        }

        if (Array.isArray(recentlyPlayed) && recentlyPlayed.length > 0) {
          updates.recentlyPlayed = recentlyPlayed;
          try {
            localStorage.setItem('recently_played', JSON.stringify(recentlyPlayed));
          } catch (e) {}
        }

        if (Object.keys(updates).length > 0) {
          set(updates);
        }
      }
    } catch (err: any) {
      console.warn('[LIBRARY] Bootstrap sync notice:', err?.message);
    }
  },

  initBackendSync: async () => {
    try {
      // 1. Replay any queued offline changes
      syncOfflineQueue().catch(() => {});

      // 2. Check if user has an active session
      const meRes = await api.auth.me();
      if (meRes.data?.user) {
        const u = meRes.data.user;
        const current = get().userProfile;
        const updatedProfile: UserProfile = {
          ...current,
          name: u.displayName || u.username,
          email: u.email,
          username: `@${u.username.replace('@', '')}`,
          avatarUrl: sanitizeAvatarUrl(u.avatarUrl) || sanitizeAvatarUrl(current.avatarUrl),
        };

        set({
          isAuthenticated: true,
          userProfile: updatedProfile,
        });

        // Load user's cloud library
        await get().syncLibraryFromBackend();
      } else {
        // Try refreshing token via HttpOnly cookie
        const refRes = await api.auth.refresh();
        if (refRes.data?.accessToken) {
          setAccessToken(refRes.data.accessToken);
          const secondCheck = await api.auth.me();
          if (secondCheck.data?.user) {
            const u = secondCheck.data.user;
            const current = get().userProfile;
            const updatedProfile: UserProfile = {
              ...current,
              name: u.displayName || u.username,
              email: u.email,
              username: `@${u.username.replace('@', '')}`,
              avatarUrl: sanitizeAvatarUrl(u.avatarUrl) || sanitizeAvatarUrl(current.avatarUrl),
            };
            set({
              isAuthenticated: true,
              userProfile: updatedProfile,
            });
            await get().syncLibraryFromBackend();
          }
        }
      }
    } catch (err: any) {
      console.warn('[MARQUEE] Backend initial sync notice:', err?.message);
    }
  },

  showAuthModal: false,
  toggleAuthModal: () => set((state) => ({ showAuthModal: !state.showAuthModal })),
  openAuthModal: (_meta?: any) => set({ showAuthModal: true }),
  closeAuthModal: () => set({ showAuthModal: false }),

  // Guest merge state & actions
  showGuestMergePrompt: false,
  guestMergeSummary: {
    likesCount: 0,
    playlistsCount: 0,
    historyCount: 0
  },
  mergeGuestData: async () => {
    const guestLikes = Array.from(get().favoriteSongs);
    const guestPlaylists = get().playlists;
    const guestHistory = get().recentlyPlayed;
    try {
      await api.library.mergeGuestData({
        likes: guestLikes,
        playlists: guestPlaylists,
        history: guestHistory,
      });
      await get().syncLibraryFromBackend();
      get().showToast('Local music synced to account', 'check');
    } catch (e) {
      get().showToast('Local music preserved', 'info');
    }
    set({ showGuestMergePrompt: false });
  },
  dismissGuestMerge: () => {
    set({ showGuestMergePrompt: false });
  },

  showSearchModal: false,
  toggleSearchModal: () => set((state) => ({ showSearchModal: !state.showSearchModal })),
  openSearchModal: () => set({ showSearchModal: true }),
  closeSearchModal: () => set({ showSearchModal: false }),

  loginWithGoogle: async () => {
    const updated: UserProfile = {
      name: 'Google User',
      email: 'user@gmail.com',
      username: '@google_user',
      role: 'Music Enthusiast',
      avatarUrl: '',
      location: 'Global',
      monthlyListeners: '0',
      tagline: 'Signed in with Google',
      genres: ['Pop', 'Ambient']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'google', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with Google', 'check');
  },

  loginWithApple: async () => {
    const updated: UserProfile = {
      name: 'Apple User',
      email: 'user@icloud.com',
      username: '@apple_user',
      role: 'Music Enthusiast',
      avatarUrl: '',
      location: 'Global',
      monthlyListeners: '0',
      tagline: 'Signed in with Apple',
      genres: ['Pop', 'Ambient']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'apple', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with Apple', 'check');
  },

  loginWithX: async () => {
    const updated: UserProfile = {
      name: 'Twitter User',
      email: 'user@x.com',
      username: '@x_user',
      role: 'Music Enthusiast',
      avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80',
      location: 'Global',
      monthlyListeners: '0',
      tagline: 'Signed in with X / Twitter',
      genres: ['Electronic', 'Synthwave']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'x', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with Twitter / X', 'check');
  },

  loginWithInstagram: async () => {
    const updated: UserProfile = {
      name: 'Instagram User',
      email: 'user@instagram.com',
      username: '@insta_vibes',
      role: 'Music Curator',
      avatarUrl: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=300&auto=format&fit=crop&q=80',
      location: 'Los Angeles, CA',
      monthlyListeners: '1.2k',
      tagline: 'Signed in with Instagram',
      genres: ['Pop', 'R&B', 'Chillwave']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'instagram', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with Instagram', 'check');
  },

  loginWithFacebook: async () => {
    const updated: UserProfile = {
      name: 'Facebook User',
      email: 'user@facebook.com',
      username: '@fb_user',
      role: 'Music Listener',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
      location: 'New York, NY',
      monthlyListeners: '500',
      tagline: 'Signed in with Facebook',
      genres: ['Rock', 'Classics']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'facebook', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with Facebook', 'check');
  },

  loginWithLinkedIn: async () => {
    const updated: UserProfile = {
      name: 'LinkedIn User',
      email: 'pro@linkedin.com',
      username: '@pro_music',
      role: 'Audio Engineer',
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80',
      location: 'London, UK',
      monthlyListeners: '3.4k',
      tagline: 'Signed in with LinkedIn',
      genres: ['Classical', 'Ambient', 'Jazz']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'linkedin', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with LinkedIn', 'check');
  },

  loginWithTwitter: async () => {
    const updated: UserProfile = {
      name: 'Twitter User',
      email: 'user@twitter.com',
      username: '@twitter_tunes',
      role: 'Beat Producer',
      avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80',
      location: 'Tokyo, Japan',
      monthlyListeners: '890',
      tagline: 'Signed in with Twitter',
      genres: ['Lo-Fi', 'Hip-Hop']
    };
    try {
      localStorage.setItem('music_auth_session', JSON.stringify({ email: updated.email, provider: 'twitter', loggedInAt: Date.now() }));
      localStorage.setItem('user_profile', JSON.stringify(updated));
    } catch (e) {}
    set({ isAuthenticated: true, userProfile: updated, showAuthModal: false });
    get().showToast('Signed in with Twitter', 'check');
  },

  totalListeningSeconds: getInitialListeningStats().totalListeningSeconds,
  tracksPlayedCount: getInitialListeningStats().tracksPlayedCount,

  addToRecentlyPlayed: (song: Song) => {
    const videoId = song.canonicalTrackId || song.id;
    // Play history is recorded authoritatively by playerCore at the 30-second mark of real playback
    set((state) => {
      const filtered = state.recentlyPlayed.filter((s) => (s.canonicalTrackId || s.id) !== videoId);
      const updated = [song, ...filtered].slice(0, 20);
      const nextCount = state.tracksPlayedCount + 1;
      try {
        localStorage.setItem('recently_played', JSON.stringify(updated));
        localStorage.setItem(
          'marquee_listening_stats_v1',
          JSON.stringify({ totalListeningSeconds: state.totalListeningSeconds, tracksPlayedCount: nextCount })
        );
        const rawCounts = localStorage.getItem('marquee_song_play_counts_v1');
        const countsMap: Record<string, { count: number; seconds: number; song: Song }> = rawCounts ? JSON.parse(rawCounts) : {};
        const prev = countsMap[videoId] || { count: 0, seconds: 0, song };
        countsMap[videoId] = {
          count: prev.count + 1,
          seconds: prev.seconds,
          song: { ...prev.song, ...song }
        };
        localStorage.setItem('marquee_song_play_counts_v1', JSON.stringify(countsMap));
      } catch (e) {}
      return { recentlyPlayed: updated, tracksPlayedCount: nextCount };
    });
  },

  // Dedicated Video State (Isolated from Music)
  activeVideo: null,
  isVideoPlaying: false,
  videoCurrentTime: 0,
  videoDuration: 0,
  videoVolume: 1.0,
  isVideoMuted: false,
  videoError: null,

  openVideo: (movie: Movie) => {
    // 1. Pause any running music
    if (get().isPlayingAudio) {
      musicPlayer.togglePlay();
    }
    // 2. Open dedicated video view
    set({
      activeVideo: movie,
      activeView: 'watch',
      isVideoPlaying: true,
      videoCurrentTime: 0,
      videoDuration: 0,
      videoError: null
    });
  },

  closeVideo: () => {
    set({
      activeVideo: null,
      isVideoPlaying: false,
      activeView: 'home'
    });
  },

  setVideoPlaying: (playing: boolean) => set({ isVideoPlaying: playing }),
  setVideoCurrentTime: (time: number) => set({ videoCurrentTime: time }),
  setVideoDuration: (dur: number) => set({ videoDuration: dur }),
  setVideoVolume: (vol: number) => set({ videoVolume: Math.max(0, Math.min(1, vol)) }),
  toggleVideoMute: () => set((s) => ({ isVideoMuted: !s.isVideoMuted })),
  setVideoError: (err: string | null) => set({ videoError: err }),

  selectedTrack: SONGS_CATALOG[0] || null,
  loadingTrack: null,
  activeTrack: SONGS_CATALOG[0] || null,
  activeTrackId: SONGS_CATALOG[0]?.canonicalTrackId || SONGS_CATALOG[0]?.id || null,
  playbackRequestId: 0,
  playbackStatus: 'idle',
  songsCatalog: [...SONGS_CATALOG],
  activeSongIndex: 0,
  isPlayingAudio: false,
  hasPlaybackStarted: false,
  setHasPlaybackStarted: (started: boolean) => set({ hasPlaybackStarted: started }),
  volume: 1.0,
  isMuted: false,
  repeatMode: 'off',
  isShuffle: false,
  currentTime: 0,
  duration: 0,

  audioState: 'idle',
  activeEngine: 'youtube',
  mediaErrorMsg: null,
  debugLogs: [`[${new Date().toLocaleTimeString()}] Canonical Audio System Initialized`],
  showDebugPanel: false,

  isSidebarExpanded: true,
  showContextDrawer: true,
  contextDrawerView: 'lyrics',

  currentCategory: 'Music',
  viewMode: 'music',
  activeView: 'home',
  activeSubTab: 'grid',
  setActiveSubTab: (tab: 'grid' | 'split' | 'lyrics') => set({ activeSubTab: tab }),
  searchQuery: '',
  showLyricsPanel: true,
  showQueueModal: false,
  showEqualizer: false,
  showApiKeyModal: false,
  showPlaylistsModal: false,
  showFullPlayerModal: false,
  visualizerMode: 'bars',
  equalizerState: {
    preset: 'spatial',
    bass: 3,
    mid: 0,
    treble: 2,
    panner: 0
  },

  moviesList: [],
  heroMovies: [],

  favorites: new Set(),
  favoriteSongs: getInitialFavoriteSongs(),
  playlists: getInitialPlaylists(),
  selectedPlaylistId: null,
  showAddToPlaylistModal: false,
  songForPlaylistModal: null,
  setSelectedPlaylistId: (id) => set({ selectedPlaylistId: id }),
  openPlaylistView: (id) => set({ selectedPlaylistId: id, activeView: 'playlist' }),
  openAddToPlaylistModal: (song) => set({ showAddToPlaylistModal: true, songForPlaylistModal: song }),
  closeAddToPlaylistModal: () => set({ showAddToPlaylistModal: false, songForPlaylistModal: null }),
  activePlaylistId: null,
  activePlaylistName: null,
  activePlaylistSongs: [],
  toasts: [],

  loadAllTimeSongs: async () => {
    try {
      const allTime = await fetchAllTimeSongs();
      if (allTime && allTime.length > 0) {
        const currentActive = get().activeTrack;
        const currentCatalog = get().songsCatalog;
        const existingIds = new Set(currentCatalog.map((s) => s.canonicalTrackId || s.id));
        const newSongs = allTime.filter((s) => !existingIds.has(s.canonicalTrackId || s.id));
        const merged = [...currentCatalog, ...newSongs];
        set({ songsCatalog: merged });
        if (!currentActive && merged.length > 0) {
          set({
            activeTrack: merged[0],
            activeTrackId: merged[0].canonicalTrackId || merged[0].id,
            duration: 0
          });
        }
      }
    } catch (e) {
      console.warn('Failed to load all time songs:', e);
    }
  },

  // Continuous Playback & Queue State
  manualQueue: [],
  autoQueue: [],
  isContinuousPlayEnabled: true,
  consecutiveFailureCount: 0,

  addToManualQueue: (song: Song) =>
    set((state) => {
      const songId = song.canonicalTrackId || song.id;
      if (state.manualQueue.some((s) => (s.canonicalTrackId || s.id) === songId)) {
        get().showToast(`"${song.title}" is already in queue`, 'info');
        return state;
      }
      get().showToast(`Added "${song.title}" to play next`, 'check');
      return { manualQueue: [...state.manualQueue, song] };
    }),

  removeFromManualQueue: (trackId: string) =>
    set((state) => ({
      manualQueue: state.manualQueue.filter(
        (s) => (s.canonicalTrackId || s.id) !== trackId && s.id !== trackId
      )
    })),

  clearManualQueue: () => {
    set({ manualQueue: [] });
    get().showToast('Cleared manual queue', 'trash');
  },

  setManualQueue: (songs: Song[]) => set({ manualQueue: songs }),

  generateAutoQueue: async (seedTrack: Song) => {
    try {
      const { songsCatalog } = get();
      let radioSongs: Song[] = [];
      try {
        radioSongs = await songRadioService.generateRadioForTrack(seedTrack, songsCatalog);
      } catch (e) {
        console.warn('[ContinuousPlay] songRadioService error:', e);
      }

      if (!radioSongs || radioSongs.length === 0) {
        radioSongs = recommendationEngine.getSongRadioQueue(seedTrack, songsCatalog, 20);
      }

      const seedId = seedTrack.canonicalTrackId || seedTrack.id;
      const filtered = (radioSongs || []).filter(
        (s) => (s.canonicalTrackId || s.id) !== seedId
      );

      set({ autoQueue: filtered });
      console.log(`[ContinuousPlay] Seeded ${filtered.length} back-to-back tracks for "${seedTrack.title}"`);
    } catch (err) {
      console.warn('[ContinuousPlay] Error generating auto queue:', err);
    }
  },

  refillAutoQueue: async (seedTrack: Song) => {
    try {
      const { songsCatalog, autoQueue } = get();
      let moreSongs: Song[] = [];
      try {
        moreSongs = await songRadioService.refillRadioQueue(songsCatalog);
      } catch (e) {
        moreSongs = recommendationEngine.getSongRadioQueue(seedTrack, songsCatalog, 15);
      }

      const existingIds = new Set([
        seedTrack.canonicalTrackId || seedTrack.id,
        ...autoQueue.map((s) => s.canonicalTrackId || s.id)
      ]);
      const fresh = moreSongs.filter((s) => !existingIds.has(s.canonicalTrackId || s.id));
      if (fresh.length > 0) {
        set({ autoQueue: [...autoQueue, ...fresh] });
        console.log(`[ContinuousPlay] Refilled auto queue with ${fresh.length} more tracks`);
      }
    } catch (err) {
      console.warn('[ContinuousPlay] Error refilling auto queue:', err);
    }
  },

  toggleContinuousPlay: () =>
    set((state) => {
      const next = !state.isContinuousPlayEnabled;
      get().showToast(`Continuous Playback ${next ? 'Active' : 'Paused'}`, 'info');
      return { isContinuousPlayEnabled: next };
    }),

  resetFailureCount: () => set({ consecutiveFailureCount: 0 }),

  playSong: async (song: Song) => {
    set({ hasPlaybackStarted: true, consecutiveFailureCount: 0 });
    get().addToRecentlyPlayed(song);

    // Sync active index
    const { songsCatalog } = get();
    const idx = songsCatalog.findIndex(
      (s) => (s.canonicalTrackId || s.id) === (song.canonicalTrackId || song.id)
    );
    if (idx >= 0) {
      set({ activeSongIndex: idx });
    }

    // Continuously generate / refill radio queue in background for seamless transitions
    get().generateAutoQueue(song);

    return await musicPlayer.playTrack(song);
  },

  playTrack: async (song: Song) => {
    set({ hasPlaybackStarted: true, consecutiveFailureCount: 0 });
    get().addToRecentlyPlayed(song);

    const { songsCatalog } = get();
    const idx = songsCatalog.findIndex(
      (s) => (s.canonicalTrackId || s.id) === (song.canonicalTrackId || song.id)
    );
    if (idx >= 0) {
      set({ activeSongIndex: idx });
    }

    get().generateAutoQueue(song);

    return await musicPlayer.playTrack(song);
  },

  playSongAtIndex: (index: number) => {
    set({ hasPlaybackStarted: true, consecutiveFailureCount: 0 });
    const { songsCatalog } = get();
    if (index < 0 || index >= songsCatalog.length) return;
    const song = songsCatalog[index];
    if (song) {
      set({ activeSongIndex: index });
      get().generateAutoQueue(song);
      musicPlayer.playTrack(song);
    }
  },

  togglePlay: () => {
    musicPlayer.togglePlay();
  },

  playPlaylist: async (playlistOrId: any, startIndex: number = 0) => {
    const { songsCatalog, playlists: storePlaylists } = get();
    let playlist: any = null;

    if (typeof playlistOrId === 'string') {
      playlist = storePlaylists.find((p) => p.id === playlistOrId);
      if (!playlist) {
        try {
          const locals = await playlistStorage.getAllPlaylists();
          playlist = locals.find((p) => p.id === playlistOrId);
        } catch (e) {}
      }
    } else {
      playlist = playlistOrId;
    }

    if (!playlist) {
      get().showToast('Playlist not found', 'alert');
      return false;
    }

    // 1. Resolve raw playlist tracks into full, playable Song objects
    const rawItems: any[] = playlist.songs || [];
    if (rawItems.length === 0) {
      get().showToast(`Playlist "${playlist.name}" has no tracks yet`, 'info');
      return false;
    }

    const resolvedSongs: Song[] = rawItems
      .map((item) => enrichPlaylistTrack(item, songsCatalog))
      .filter((s): s is Song => Boolean(s && (s.id || s.canonicalTrackId)));


    if (resolvedSongs.length === 0) {
      get().showToast(`No playable tracks in "${playlist.name}"`, 'alert');
      return false;
    }

    const safeIndex = Math.max(0, Math.min(startIndex, resolvedSongs.length - 1));
    const startTrack = resolvedSongs[safeIndex];
    const remainingInPlaylist = resolvedSongs.slice(safeIndex + 1);
    const wrapAroundTracks = safeIndex > 0 ? resolvedSongs.slice(0, safeIndex) : [];
    const fullQueue = [...remainingInPlaylist, ...wrapAroundTracks];

    set({
      activePlaylistId: playlist.id,
      activePlaylistName: playlist.name,
      activePlaylistSongs: resolvedSongs,
      manualQueue: fullQueue,
      hasPlaybackStarted: true,
      consecutiveFailureCount: 0
    });

    get().showToast(`Playing playlist "${playlist.name}" (${resolvedSongs.length} tracks)`, 'check');
    return await musicPlayer.playTrack(startTrack);
  },

  playNext: () => {
    const {
      manualQueue,
      autoQueue,
      songsCatalog,
      activeSongIndex,
      isShuffle,
      repeatMode,
      activeTrack,
      currentTime,
      duration,
      favoriteSongs,
      activePlaylistId,
      activePlaylistSongs,
      activePlaylistName
    } = get();

    // 0. Continuous Learning: Log skip or listen interaction to recommendation engine
    if (activeTrack && currentTime && currentTime > 0) {
      const dur = duration || activeTrack.duration || 180;
      const isLiked = favoriteSongs?.has(activeTrack.id) || false;
      recommendationEngine.trackListen(activeTrack, dur, currentTime, isLiked).catch(() => {});
    }

    // 0b. If skipped before 30 seconds, record skip event fire-and-forget
    if (activeTrack && currentTime < 30) {
      const vid = activeTrack.canonicalTrackId || activeTrack.id;
      try {
        api.history.recordPlay({
          videoId: vid,
          listenedSeconds: Math.floor(currentTime || 0),
          completed: false,
          skipped: true,
          source: 'home',
          track: activeTrack,
        }).catch(() => {});
      } catch (e) {}
    }

    // 1. Repeat mode 'one'
    if (repeatMode === 'one' && activeTrack) {
      musicPlayer.playTrack(activeTrack);
      return;
    }

    // 2. Continuous Back-to-Back Priority 1: User's Manual Queue & Playlist Queue
    if (manualQueue && manualQueue.length > 0) {
      const [nextSong, ...remaining] = manualQueue;
      set({ manualQueue: remaining });
      console.log(`[ContinuousPlay] Playing next from Queue: "${nextSong.title}" (${remaining.length} remaining)`);
      musicPlayer.playTrack(nextSong);
      return;
    }

    // 2b. Playlist Loop Handling: If an active playlist finishes, loop back if repeat 'all' is on
    if (activePlaylistId && activePlaylistSongs && activePlaylistSongs.length > 0) {
      if (repeatMode === 'all') {
        const [firstTrack, ...rest] = activePlaylistSongs;
        set({ manualQueue: rest });
        console.log(`[ContinuousPlay] Repeating playlist "${activePlaylistName}" back from track 1`);
        musicPlayer.playTrack(firstTrack);
        return;
      }
    }

    // 3. Continuous Back-to-Back Priority 2: Smart AutoQueue (Related / Song Radio)
    if (autoQueue && autoQueue.length > 0) {
      const [nextSong, ...remaining] = autoQueue;
      set({ autoQueue: remaining });

      if (remaining.length < 5 && nextSong) {
        get().refillAutoQueue(nextSong);
      }
      console.log(`[ContinuousPlay] Playing next from Autoplay Radio: "${nextSong.title}"`);
      musicPlayer.playTrack(nextSong);
      return;
    }

    // 4. Continuous Back-to-Back Priority 3: Catalog Traversal (Sequential or Shuffle)
    if (songsCatalog && songsCatalog.length > 0) {
      let nextIdx = activeSongIndex + 1;
      if (isShuffle) {
        if (songsCatalog.length > 1) {
          do {
            nextIdx = Math.floor(Math.random() * songsCatalog.length);
          } while (nextIdx === activeSongIndex);
        } else {
          nextIdx = 0;
        }
      } else if (nextIdx >= songsCatalog.length) {
        nextIdx = 0; // Wrap around for continuous infinite music playback
      }

      const nextSong = songsCatalog[nextIdx];
      if (nextSong) {
        set({ activeSongIndex: nextIdx });
        console.log(`[ContinuousPlay] Playing next from Catalog loop [${nextIdx}]: "${nextSong.title}"`);
        musicPlayer.playTrack(nextSong);
      }
    }
  },

  playPrev: () => {
    const { activePlaylistId, activePlaylistSongs, activeTrack, activeSongIndex, songsCatalog, currentTime } = get();

    // 0. If skipped before 30 seconds, record skip event fire-and-forget
    if (activeTrack && currentTime < 30) {
      const vid = activeTrack.canonicalTrackId || activeTrack.id;
      try {
        api.history.recordPlay({
          videoId: vid,
          listenedSeconds: Math.floor(currentTime || 0),
          completed: false,
          skipped: true,
          source: 'home',
          track: activeTrack,
        }).catch(() => {});
      } catch (e) {}
    }

    // 1. Playlist reverse navigation if playing within an active playlist
    if (activePlaylistId && activePlaylistSongs && activePlaylistSongs.length > 0) {
      const curId = activeTrack ? (activeTrack.canonicalTrackId || activeTrack.id) : null;
      const curIndex = activePlaylistSongs.findIndex((s) => (s.canonicalTrackId || s.id) === curId);
      if (curIndex >= 0) {
        let prevIdx = curIndex - 1;
        if (prevIdx < 0) prevIdx = activePlaylistSongs.length - 1;
        const prevSong = activePlaylistSongs[prevIdx];
        if (prevSong) {
          const remaining = activePlaylistSongs.slice(prevIdx + 1);
          set({ manualQueue: remaining });
          console.log(`[ContinuousPlay] Playing previous track in playlist "${prevSong.title}"`);
          musicPlayer.playTrack(prevSong);
          return;
        }
      }
    }

    // 2. Default catalog reverse navigation
    if (!songsCatalog || songsCatalog.length === 0) return;
    let prevIdx = activeSongIndex - 1;
    if (prevIdx < 0) prevIdx = songsCatalog.length - 1;
    const prevSong = songsCatalog[prevIdx];
    if (prevSong) {
      set({ activeSongIndex: prevIdx });
      musicPlayer.playTrack(prevSong);
    }
  },

  setVolume: (vol) => {
    musicPlayer.setVolume(vol);
    set({ volume: Math.max(0, Math.min(1, vol)) });
  },

  toggleMute: () => {
    const nextMute = !get().isMuted;
    musicPlayer.setVolume(nextMute ? 0 : get().volume);
    set({ isMuted: nextMute });
  },

  setRepeatMode: (mode) => set({ repeatMode: mode }),
  toggleShuffle: () => set((state) => ({ isShuffle: !state.isShuffle })),
  setCurrentTime: (time) =>
    set((state) => {
      const delta = time - state.currentTime;
      if (state.isPlayingAudio && delta > 0 && delta <= 3) {
        const nextTotal = state.totalListeningSeconds + delta;
        if (Math.floor(nextTotal / 5) > Math.floor(state.totalListeningSeconds / 5)) {
          try {
            localStorage.setItem(
              'marquee_listening_stats_v1',
              JSON.stringify({ totalListeningSeconds: nextTotal, tracksPlayedCount: state.tracksPlayedCount })
            );
            if (state.activeTrack) {
              const sid = state.activeTrack.canonicalTrackId || state.activeTrack.id;
              const rawCounts = localStorage.getItem('marquee_song_play_counts_v1');
              const countsMap: Record<string, { count: number; seconds: number; song: Song }> = rawCounts ? JSON.parse(rawCounts) : {};
              const prev = countsMap[sid] || { count: 1, seconds: 0, song: state.activeTrack };
              countsMap[sid] = {
                count: prev.count,
                seconds: prev.seconds + 5,
                song: prev.song || state.activeTrack
              };
              localStorage.setItem('marquee_song_play_counts_v1', JSON.stringify(countsMap));
            }
          } catch (e) {}
        }
        return { currentTime: time, totalListeningSeconds: nextTotal };
      }
      return { currentTime: time };
    }),
  setDuration: (dur) => set({ duration: dur }),

  setAudioState: (state) => set({ audioState: state }),
  setActiveEngine: (engine) => set({ activeEngine: engine }),
  setMediaErrorMsg: (msg) => set({ mediaErrorMsg: msg }),
  addDebugLog: (log) =>
    set((state) => ({
      debugLogs: [`[${new Date().toLocaleTimeString()}] ${log}`, ...state.debugLogs.slice(0, 49)]
    })),
  toggleDebugPanel: () => set((state) => ({ showDebugPanel: !state.showDebugPanel })),

  toggleSidebar: () => set((state) => ({ isSidebarExpanded: !state.isSidebarExpanded })),
  toggleContextDrawer: () => set((state) => ({ showContextDrawer: !state.showContextDrawer })),
  setContextDrawerView: (view) => set({ contextDrawerView: view }),

  setCategory: (category) => set({ currentCategory: category }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setActiveView: (view) => set({ activeView: view }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSongsCatalog: (songs) => set({ songsCatalog: songs }),
  setMoviesList: (movies) => set({ moviesList: movies }),

  toggleLyricsPanel: () => set((state) => ({ showLyricsPanel: !state.showLyricsPanel })),
  toggleQueueModal: () => set((state) => ({ showQueueModal: !state.showQueueModal })),
  toggleEqualizer: () => set((state) => ({ showEqualizer: !state.showEqualizer })),
  toggleApiKeyModal: () => set((state) => ({ showApiKeyModal: !state.showApiKeyModal })),
  togglePlaylistsModal: () => set((state) => ({ showPlaylistsModal: !state.showPlaylistsModal })),
  toggleFullPlayerModal: () => set((state) => ({ showFullPlayerModal: !state.showFullPlayerModal })),
  openFullPlayerModal: () => set({ showFullPlayerModal: true }),
  setVisualizerMode: (mode) => set({ visualizerMode: mode }),
  setEqualizerState: (eq) => set((state) => ({ equalizerState: { ...state.equalizerState, ...eq } })),

  toggleMovieFavorite: (id) =>
    set((state) => {
      const newFavs = new Set(state.favorites);
      if (newFavs.has(id)) newFavs.delete(id);
      else newFavs.add(id);
      return { favorites: newFavs };
    }),

  toggleSongFavorite: (id) =>
    set((state) => {
      const newFavs = new Set(state.favoriteSongs);
      const isNowLiked = !newFavs.has(id);
      if (newFavs.has(id)) newFavs.delete(id);
      else newFavs.add(id);
      try {
        localStorage.setItem('liked_songs', JSON.stringify(Array.from(newFavs)));
      } catch (e) {}

      // Positively reinforce user's taste profile for liked song
      const song = state.songsCatalog.find((s) => (s.canonicalTrackId || s.id) === id);
      if (isNowLiked && song) {
        recommendationEngine.trackListen(song, 180, 180, true).catch(() => {});
      }

      // Sync with backend API
      if (isNowLiked) {
        api.likes.add(id, song).catch(() => {
          queueOfflineAction({ type: 'like', payload: { videoId: id, track: song } });
        });
      } else {
        api.likes.remove(id).catch(() => {
          queueOfflineAction({ type: 'unlike', payload: { videoId: id } });
        });
      }

      return { favoriteSongs: newFavs };
    }),

  clearFavoriteSongs: () =>
    set(() => {
      try {
        localStorage.removeItem('liked_songs');
      } catch (e) {}
      return { favoriteSongs: new Set() };
    }),

  isFavorite: (id) => get().favorites.has(id),

  addPlaylist: (name, description) => {
    const trimmed = name.trim();
    if (!trimmed) return '';
    const newId = `pl-${Date.now()}`;
    const newPl: Playlist = {
      id: newId,
      name: trimmed,
      description: description || 'Created with SoundSphere',
      songs: []
    };
    const nextList = [...get().playlists, newPl];
    try {
      localStorage.setItem('user_custom_playlists', JSON.stringify(nextList));
      playlistStorage.createPlaylist(trimmed, description);
    } catch (e) {}

    // Sync with backend API
    api.playlists.create({ name: trimmed, description }).catch(() => {});

    set({ playlists: nextList });
    get().showToast(`Created playlist "${trimmed}"`, 'check');
    return newId;
  },

  removePlaylist: (id) => {
    const nextList = get().playlists.filter((pl) => pl.id !== id);
    try {
      localStorage.setItem('user_custom_playlists', JSON.stringify(nextList));
      playlistStorage.deletePlaylist(id);
    } catch (e) {}

    // Sync with backend API
    api.playlists.delete(id).catch(() => {});

    set((state) => ({
      playlists: nextList,
      selectedPlaylistId: state.selectedPlaylistId === id ? null : state.selectedPlaylistId,
      activeView: state.selectedPlaylistId === id && state.activeView === 'playlist' ? 'profile' : state.activeView
    }));
    get().showToast('Playlist removed', 'info');
  },

  editPlaylist: (id, name, description) => {
    const nextList = get().playlists.map((pl) => {
      if (pl.id === id) {
        return {
          ...pl,
          name: name.trim() || pl.name,
          ...(description !== undefined ? { description } : {})
        };
      }
      return pl;
    });
    try {
      localStorage.setItem('user_custom_playlists', JSON.stringify(nextList));
      playlistStorage.renamePlaylist(id, name.trim());
    } catch (e) {}

    // Sync with backend API
    api.playlists.update(id, { name: name.trim(), description }).catch(() => {});

    set({ playlists: nextList });
  },

  addSongToPlaylist: (playlistId, songOrId) => {
    const playlists = get().playlists;
    const target = playlists.find((p) => p.id === playlistId);
    if (!target) return false;

    const songObj = enrichPlaylistTrack(songOrId, get().songsCatalog);
    const trackId = songObj.canonicalTrackId || songObj.id;

    const alreadyExists = target.songs.some((s) => {
      const sId = typeof s === 'string' ? s : s.canonicalTrackId || s.id;
      return sId === trackId;
    });

    if (alreadyExists) {
      get().showToast(`Song already in "${target.name}"`, 'info');
      return false;
    }

    const itemToAdd = songObj;
    const nextSongs = [...target.songs, itemToAdd];
    const nextCover = target.coverArt || songObj.albumArt || undefined;

    const nextList = playlists.map((pl) =>
      pl.id === playlistId ? { ...pl, songs: nextSongs, coverArt: nextCover } : pl
    );

    try {
      localStorage.setItem('user_custom_playlists', JSON.stringify(nextList));
      if (songObj) {
        playlistStorage.addSongToPlaylist(playlistId, songObj);
      }
    } catch (e) {}

    // Sync with backend API
    api.playlists.addTrack(playlistId, trackId, songObj).catch(() => {
      queueOfflineAction({ type: 'add_to_playlist', payload: { playlistId, videoId: trackId, track: songObj } });
    });

    set({ playlists: nextList });
    const trackName = songObj?.title || 'Track';
    get().showToast(`Added "${trackName}" to "${target.name}"`, 'check');
    return true;
  },

  removeSongFromPlaylist: (playlistId, songId) => {
    const playlists = get().playlists;
    const target = playlists.find((p) => p.id === playlistId);
    if (!target) return;

    const nextSongs = target.songs.filter((s) => {
      const sId = typeof s === 'string' ? s : s.canonicalTrackId || s.id;
      return sId !== songId;
    });

    const nextList = playlists.map((pl) =>
      pl.id === playlistId ? { ...pl, songs: nextSongs } : pl
    );

    try {
      localStorage.setItem('user_custom_playlists', JSON.stringify(nextList));
      playlistStorage.removeSongFromPlaylist(playlistId, songId);
    } catch (e) {}

    // Sync with backend API
    api.playlists.removeTrack(playlistId, songId).catch(() => {
      queueOfflineAction({ type: 'remove_from_playlist', payload: { playlistId, videoId: songId } });
    });

    set({ playlists: nextList });
    get().showToast('Removed track from playlist', 'info');
  },

  showToast: (message, icon = 'info') => {
    // Suppress popups when music is played or options are clicked
    if (
      !message ||
      message.startsWith('Now Playing:') ||
      message.startsWith('Playing') ||
      message.startsWith('Options for') ||
      message.startsWith('Opened') ||
      message.startsWith('Opening Artist:') ||
      message.startsWith('Streaming Soundtrack') ||
      message.startsWith('Shuffling Favorite:')
    ) {
      return;
    }

    const id = `toast-${Date.now()}`;
    set({ toasts: [{ id, message, icon }] });

    setTimeout(() => {
      get().removeToast(id);
    }, 3000);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id)
    }))
}));

if (typeof window !== 'undefined') {
  (window as any).useMusicStore = useMusicStore;
}
