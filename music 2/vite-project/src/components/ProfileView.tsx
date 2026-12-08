import React, { useState, useRef } from 'react';
import { API_BASE_URL } from '../services/apiClient';
import { AuthCard } from './AuthCard';
import {
  Play,
  Pause,
  Heart,
  Plus,
  Edit3,
  Camera,
  Check,
  ChevronRight,
  MoreHorizontal,
  Music,
  Trash2,
  X,
  Settings,
  ArrowLeft,
  Search,
  ListPlus,
  LogOut
} from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import { enrichPlaylistTrack } from '../services/youtubeResolver';
import type { Song } from '../types';

export const ProfileView: React.FC = () => {
  const {
    userProfile,
    updateUserProfile,
    isAuthenticated,
    favoriteSongs,
    songsCatalog,
    playSong,
    activeTrack,
    isPlayingAudio,
    togglePlay,
    playlists,
    addPlaylist,
    removePlaylist,
    editPlaylist,
    removeSongFromPlaylist,
    clearFavoriteSongs,
    setActiveView,
    showToast,
    appSettings,
    playPlaylist,
    openPlaylistView,
    logout,
    totalListeningSeconds,
    tracksPlayedCount
  } = useMusicStore();

  const formatListeningTime = (secs: number): string => {
    const totalMins = Math.floor(secs / 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (totalMins > 0) return `${totalMins}m`;
    const remSecs = Math.floor(secs);
    return remSecs > 0 ? `${remSecs}s` : '0m';
  };

  // Profile Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(userProfile.name);
  const [editBio, setEditBio] = useState(userProfile.bio || userProfile.tagline || '');
  const [editLocation, setEditLocation] = useState(userProfile.location || 'Los Angeles, CA');
  const [genresList, setGenresList] = useState<string[]>(
    userProfile.genres && userProfile.genres.length > 0
      ? userProfile.genres
      : ['Synth-pop', 'Dream pop', 'Downtempo', 'Chillwave']
  );
  const [newGenreInput, setNewGenreInput] = useState('');
  const [isFollowing, setIsFollowing] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(userProfile.avatarUrl);
  const artistColor = !appSettings?.artistThemeColor || appSettings.artistThemeColor.toUpperCase() === '#1DB954'
    ? '#0F969C'
    : appSettings.artistThemeColor;

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Tabs State
  const [activeTab, setActiveTab] = useState<'overview' | 'create-playlist' | 'edit-playlist' | 'liked-songs'>('overview');
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);

  // Spotify Sync Modal State
  const [showSpotifyModal, setShowSpotifyModal] = useState(false);
  const [spotifyTab, setSpotifyTab] = useState<'url' | 'file'>('url');
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [spotifyPasteText, setSpotifyPasteText] = useState('');
  const [spotifyCustomName, setSpotifyCustomName] = useState('Imported Playlist');
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [isSyncingSpotify, setIsSyncingSpotify] = useState(false);

  const parseImportedTracks = (raw: string): Array<{ title: string; artist: string; album?: string; duration?: number }> => {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const json = JSON.parse(trimmed);
        const list = Array.isArray(json) ? json : (json.playlists?.[0]?.items || json.items || json.tracks || []);
        return list
          .map((entry: any) => {
            const t = entry.track || entry.item || entry;
            const title = t.trackName || t.name || t.title || '';
            const artist = t.artistName || t.artist || (Array.isArray(t.artists) ? t.artists.map((a: any) => a.name).join(', ') : 'Unknown Artist');
            return title ? { title: String(title).trim(), artist: String(artist).trim(), album: t.albumName || '' } : null;
          })
          .filter(Boolean);
      } catch {}
    }
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out: Array<{ title: string; artist: string }> = [];
    for (const line of lines) {
      if (/^track name,/i.test(line)) continue;
      if (line.includes(',') && !line.includes(' - ')) {
        const parts = line.split(',').map((p) => p.replace(/^"|"$/g, '').trim());
        if (parts[0]) out.push({ title: parts[0], artist: parts[1] || 'Unknown Artist' });
      } else if (line.includes(' - ')) {
        const [artist, ...rest] = line.split(' - ');
        const title = rest.join(' - ').trim();
        if (title) out.push({ title, artist: artist.trim() || 'Unknown Artist' });
      } else if (/\s+by\s+/i.test(line)) {
        const [title, ...rest] = line.split(/\s+by\s+/i);
        const artist = rest.join(' by ').trim();
        if (title.trim()) out.push({ title: title.trim(), artist: artist || 'Unknown Artist' });
      } else {
        out.push({ title: line, artist: 'Unknown Artist' });
      }
    }
    return out;
  };

  const handleImportParsedTracks = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseImportedTracks(spotifyPasteText);
    if (parsed.length === 0) {
      showToast('No tracks found to import', 'alert');
      return;
    }
    setIsSyncingSpotify(true);
    try {
      const { addPlaylist, addSongToPlaylist } = useMusicStore.getState();
      const createdId = addPlaylist(spotifyCustomName.trim() || 'Imported Playlist');
      if (!createdId) return;
      for (let i = 0; i < parsed.length; i++) {
        const t = parsed[i];
        const catalogMatch = songsCatalog.find((s) => s.title.toLowerCase() === t.title.toLowerCase());
        const songObj = catalogMatch || {
          id: `spotify-${Date.now()}-${i}`,
          title: t.title,
          artist: t.artist,
          album: t.album || spotifyCustomName || 'Spotify Import',
          albumArt: '',
          duration: t.duration || 0,
          themeColor: '#1DB954'
        };
        await addSongToPlaylist(createdId, songObj as any);
      }
      showToast(`Imported ${parsed.length} tracks!`, 'check');
      setSpotifyPasteText('');
      setShowSpotifyModal(false);
    } finally {
      setIsSyncingSpotify(false);
    }
  };

  const handleSyncSpotifyPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpotifyError(null);
    const trimmed = spotifyUrl.trim();
    const idMatch = trimmed.match(/^(?:https:\/\/open\.spotify\.com\/playlist\/|spotify:playlist:)([a-zA-Z0-9]+)(?:\?.*)?$/);
    if (!idMatch) {
      setSpotifyError('Please enter a valid Spotify playlist link (https://open.spotify.com/playlist/...).');
      return;
    }
    const playlistId = idMatch[1];
    setIsSyncingSpotify(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/spotify/import`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playlistId })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setSpotifyError('Connect your Spotify account first, or use "Import File / Paste" (no login needed).');
        return;
      }
      if (res.status === 403 || res.status === 404) {
        setSpotifyError(data?.error || 'Spotify only shares tracks of playlists you own or collaborate on.');
        return;
      }
      if (res.status === 429) {
        setSpotifyError(data?.error || 'Rate limited by Spotify. Please wait a moment and try again.');
        return;
      }
      if (!res.ok) {
        setSpotifyError(data?.error || 'Something went wrong, try the file/paste import.');
        return;
      }

      const { addPlaylist, addSongToPlaylist } = useMusicStore.getState();
      const createdId = addPlaylist(data.name || 'Spotify Playlist');
      if (!createdId) {
        setSpotifyError('Could not create playlist.');
        return;
      }

      const tracks: Array<{ title: string; artist: string; album?: string; duration?: number }> = data.tracks || [];
      let addedCount = 0;
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        const catalogMatch = songsCatalog.find((s) => s.title.toLowerCase() === t.title.toLowerCase());
        const songObj = catalogMatch || {
          id: `spotify-${Date.now()}-${i}`,
          title: t.title,
          artist: t.artist,
          album: t.album || data.name || 'Spotify Import',
          albumArt: '',
          duration: t.duration || 0,
          themeColor: '#1DB954'
        };
        await addSongToPlaylist(createdId, songObj as any);
        addedCount++;
      }

      showToast(`Synced ${addedCount} tracks!`, 'check');
      setSpotifyUrl('');
      setShowSpotifyModal(false);
    } catch {
      setSpotifyError('Could not reach the API server (it may be waking up). Try again or use "Import File / Paste".');
    } finally {
      setIsSyncingSpotify(false);
    }
  };
  
  // Create Playlist State
  const [newPlaylistName, setNewPlaylistName] = useState('');

  // Photo Upload Handler
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const resultUrl = uploadEvent.target?.result as string;
        if (resultUrl) {
          setAvatarUrl(resultUrl);
          updateUserProfile({ avatarUrl: resultUrl });
          showToast('Profile photo updated', 'check');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = () => {
    updateUserProfile({
      name: editName.trim() || userProfile.name,
      bio: editBio.trim(),
      tagline: editBio.trim(),
      location: editLocation.trim(),
      genres: genresList,
      avatarUrl
    });
    setIsEditing(false);
    showToast('Profile changes saved successfully', 'check');
  };

  const handleDiscardChanges = () => {
    setEditName(userProfile.name);
    setEditBio(userProfile.bio || userProfile.tagline || '');
    setEditLocation(userProfile.location || 'Los Angeles, CA');
    setGenresList(userProfile.genres || ['Synth-pop', 'Dream pop', 'Downtempo', 'Chillwave']);
    setAvatarUrl(userProfile.avatarUrl);
    setIsEditing(false);
  };

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPlaylistName.trim()) {
      const newId = addPlaylist(newPlaylistName.trim());
      setNewPlaylistName('');
      setActiveTab('overview');
      if (newId) {
        openPlaylistView(newId);
      }
    }
  };

  const handleAddGenre = () => {
    if (newGenreInput.trim() && !genresList.includes(newGenreInput.trim())) {
      setGenresList([...genresList, newGenreInput.trim()]);
      setNewGenreInput('');
    }
  };

  const handleRemoveGenre = (genreToRemove: string) => {
    setGenresList(genresList.filter((g) => g !== genreToRemove));
  };

  // UNAUTHENTICATED PROFILE -> CENTERED AUTH CARD WITH GREEN & BLACK GRADIENT
  if (!isAuthenticated) {
    return (
      <div className="flex-1 flex items-center justify-center pt-8 p-4 md:p-8 relative overflow-hidden select-none animate-in fade-in duration-300 w-full max-w-full min-h-full bg-gradient-to-br from-[#042418] via-[#060d0a] to-[#030406]">
        <div className="absolute -top-24 -left-24 w-[460px] h-[460px] bg-emerald-500/20 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-[460px] h-[460px] bg-[#0EEBAA]/15 rounded-full blur-[130px] pointer-events-none" />
        <AuthCard initialMode="signin" />
      </div>
    );
  }

  const activePlaylist = playlists.find(p => p.id === editingPlaylistId);

  // AUTHENTICATED PROFILE VIEW
  return (
    <div className="flex-1 w-full h-full overflow-y-auto overflow-x-hidden custom-scrollbar select-none animate-in fade-in duration-300 text-white touch-pan-y overscroll-x-none">
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 md:px-8 pt-4 md:pt-6 pb-32 space-y-6 md:space-y-8">
      {/* Hidden File Input for Avatar Upload */}
      <input type="file" ref={fileInputRef} onChange={handlePhotoUpload} accept="image/*" className="hidden" />

      {/* TOP HEADER BAR WITH EDIT PROFILE & SETTINGS BUTTON */}
      <div className="flex items-center justify-between pt-1 pb-2 w-full gap-3 min-w-0">
        <div className="flex items-center gap-3 sm:gap-4 shrink min-w-0">
          <div className="flex items-center gap-2.5 shrink min-w-0">
            <button
              onClick={() => setActiveView('home')}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 hover:text-white transition cursor-pointer shadow-sm shrink-0 flex items-center justify-center"
              title="Back to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-7 h-7 rounded-full text-black flex items-center justify-center shadow-md shrink-0" style={{ backgroundColor: artistColor }}>
              <Play className="w-3.5 h-3.5 fill-black ml-0.5" />
            </div>
            <span className="font-bold text-base sm:text-lg tracking-tight text-white font-sans cursor-pointer hover:opacity-90 transition truncate" onClick={() => setActiveView('home')}>MARQUEE</span>
          </div>
          
          {/* Custom Tabs */}
          <div className="hidden md:flex items-center bg-white/[0.06] border border-white/15 rounded-full p-1 ml-2 backdrop-blur-md">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${activeTab === 'overview' ? 'bg-white/20 text-white shadow-md' : 'text-white/55 hover:text-white'}`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('create-playlist')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${activeTab === 'create-playlist' ? 'bg-white/20 text-white shadow-md' : 'text-white/55 hover:text-white'}`}
            >
              <Plus className="w-3.5 h-3.5" /> Create Playlist
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => setActiveView('settings')}
            className="p-2 sm:px-3.5 sm:py-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition flex items-center gap-1.5 shadow-md shrink-0"
            title="Open Settings"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {activeTab === 'overview' && (
            <button
              onClick={() => {
                if (isEditing) {
                  handleSaveProfile();
                } else {
                  setEditName(userProfile.name);
                  setEditBio(userProfile.bio || userProfile.tagline || '');
                  setEditLocation(userProfile.location || 'Global');
                  setAvatarUrl(userProfile.avatarUrl);
                  setIsEditing(true);
                }
              }}
              className={`px-3 py-1.5 sm:px-4 sm:py-1.5 rounded-full border text-xs font-semibold transition flex items-center gap-1.5 shadow-md shrink-0 cursor-pointer ${
                isEditing ? 'text-black border-transparent shadow-md' : 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
              }`}
              style={{ backgroundColor: isEditing ? artistColor : undefined }}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? 'Done' : 'Edit profile'}</span>
            </button>
          )}

          <button
            onClick={() => {
              logout();
              showToast('Logged out successfully', 'info');
            }}
            className="p-2 sm:px-3.5 sm:py-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-300 hover:text-rose-200 transition flex items-center gap-1.5 shadow-md shrink-0 cursor-pointer"
            title="Log out of your account"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </div>

      {activeTab === 'create-playlist' && (
        <div className="flex-1 flex flex-col items-center justify-center p-12 bg-[#0c0d12]/80 backdrop-blur-md border border-white/5 rounded-[40px] shadow-2xl min-h-[450px] relative overflow-hidden animate-in fade-in zoom-in-95 duration-500">
          <div className="absolute -top-32 -right-32 w-72 h-72 bg-gradient-to-br from-[#0EEBAA]/20 to-[#0EA5E9]/10 rounded-full blur-[80px] pointer-events-none" />
          <div className="absolute -bottom-32 -left-32 w-72 h-72 rounded-full blur-[80px] pointer-events-none opacity-20" style={{ backgroundColor: artistColor }} />

          <div className="relative z-10 flex flex-col items-center w-full max-w-md">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#13141a] to-[#1c1d25] border border-white/10 shadow-lg flex items-center justify-center mb-6">
              <ListPlus className="w-10 h-10" style={{ color: artistColor }} />
            </div>
            <h2 className="text-3xl font-bold text-white mb-3 tracking-tight">Create a playlist</h2>
            <p className="text-sm text-white/50 mb-10 text-center">
              Give your playlist a name and start adding your favorite tracks from the music catalog.
            </p>
            
            <form onSubmit={handleCreatePlaylistSubmit} className="w-full flex flex-col gap-6">
              <div className="relative group">
                <label className="absolute -top-2 left-4 px-1 bg-[#13141a] text-[10px] text-white/40 font-medium z-10 rounded">
                  PLAYLIST NAME
                </label>
                <div className="relative w-full bg-[#13141a] border border-white/5 rounded-full overflow-hidden flex items-center p-2 transition-colors">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="E.g. Summer Vibes 2026"
                    className="flex-1 bg-transparent border-none text-sm text-white px-4 py-2 focus:outline-none placeholder-white/20"
                    autoFocus
                    required
                  />
                  <button
                    type="submit"
                    disabled={!newPlaylistName.trim()}
                    className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center transition-all hover:brightness-110 shadow-lg disabled:opacity-50"
                    style={{ backgroundColor: artistColor }}
                  >
                    <Plus className="w-5 h-5 text-black" />
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {activeTab === 'liked-songs' && (
        <div className="flex flex-col gap-6 animate-in fade-in duration-300">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setActiveTab('overview')}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-2xl font-black text-white">Liked Songs</h2>
              <p className="text-xs text-white/50">{favoriteSongs.size} tracks</p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-8">
            <div className="w-full md:w-1/3 flex flex-col gap-4">
              <div className="aspect-square rounded-2xl bg-gradient-to-br from-[#A68F4D] via-[#65552F] to-[#2B281E] border border-white/10 shadow-2xl flex flex-col items-center justify-center relative overflow-hidden">
                <Heart className="w-16 h-16 fill-white text-white opacity-90" />
              </div>
              
              <button
                onClick={() => {
                  if (favoriteSongs.size > 0) {
                    const firstFavId = Array.from(favoriteSongs)[0];
                    const song = songsCatalog.find(s => s.id === firstFavId);
                    if (song) {
                      playSong(song);
                      showToast('Playing Liked Songs', 'music');
                    }
                  }
                }}
                disabled={favoriteSongs.size === 0}
                className="w-full py-3.5 mt-2 rounded-xl text-black font-black hover:brightness-110 transition flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                style={{ backgroundColor: artistColor }}
              >
                <Play className="w-4 h-4 fill-black" /> Play All
              </button>
            </div>

            <div className="w-full md:w-2/3 flex flex-col gap-4 bg-white/5 border border-white/10 rounded-3xl p-6">
              <h3 className="text-lg font-bold text-white">Tracks ({favoriteSongs.size})</h3>
              
              {favoriteSongs.size === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12 text-white/40">
                  <Heart className="w-12 h-12 mb-3 opacity-20" />
                  <p className="text-sm font-semibold">No liked songs yet</p>
                  <p className="text-xs text-center max-w-xs mt-1">Tap the heart on any track to add it to your Liked Songs.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {Array.from(favoriteSongs).map((songId, index) => {
                    const song = songsCatalog.find(s => s.id === songId);
                    if (!song) return null;
                    return (
                      <div 
                        key={songId + index} 
                        onClick={() => playSong(song)}
                        className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 group transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <img src={song.albumArt} alt="" className="w-10 h-10 rounded-md object-cover" />
                          <div>
                            <p className="text-sm font-bold text-white leading-tight">{song.title}</p>
                            <p className="text-[11px] text-white/60">{song.artist}</p>
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const updated = new Set(favoriteSongs);
                            updated.delete(songId);
                            useMusicStore.setState({ favoriteSongs: updated });
                            showToast('Removed from Liked Songs', 'info');
                          }}
                          className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center transition"
                          style={{ color: artistColor }}
                        >
                          <Heart className="w-4 h-4 fill-current" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'edit-playlist' && activePlaylist && (
        <div className="flex flex-col gap-6 animate-in fade-in duration-300">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => {
                setActiveTab('overview');
                setEditingPlaylistId(null);
              }}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-2xl font-black text-white">Edit Playlist</h2>
              <p className="text-xs text-white/50">Manage details and tracks</p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-8">
            <div className="w-full md:w-1/3 flex flex-col gap-4">
              <div className="aspect-square rounded-2xl bg-gradient-to-br from-[#4A5D6E] via-[#2A3744] to-[#161B22] border border-white/10 shadow-2xl flex flex-col items-center justify-center relative overflow-hidden group">
                <Music className="w-16 h-16 text-white/20" />
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition cursor-pointer">
                  <Camera className="w-8 h-8 text-white" />
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-bold text-white/60">NAME</label>
                <input
                  type="text"
                  value={activePlaylist.name}
                  onChange={(e) => editPlaylist(activePlaylist.id, e.target.value)}
                  className="w-full bg-white/5 border border-white/20 rounded-xl px-3 py-2 text-white focus:border-white/50 outline-none"
                />
              </div>

              <button
                onClick={() => {
                  const songs = activePlaylist.songs.map((item) => enrichPlaylistTrack(item, songsCatalog));
                  playPlaylist({ ...activePlaylist, songs }, 0);
                }}
                className="w-full py-2.5 mt-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-bold transition flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" /> Play Full Playlist
              </button>

              <button
                onClick={() => {
                  if (confirm('Are you sure you want to delete this playlist?')) {
                    removePlaylist(activePlaylist.id);
                    setActiveTab('overview');
                    showToast('Playlist deleted', 'info');
                  }
                }}
                className="w-full py-2.5 mt-2 rounded-xl border border-rose-500/50 text-rose-400 font-bold hover:bg-rose-500/10 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> Delete Playlist
              </button>
            </div>

            <div className="w-full md:w-2/3 flex flex-col gap-4 bg-white/5 border border-white/10 rounded-3xl p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Tracks ({activePlaylist.songs.length})</h3>
                {activePlaylist.songs.length > 0 && (
                  <button
                    onClick={() => {
                      const songs = activePlaylist.songs.map((item) => enrichPlaylistTrack(item, songsCatalog));
                      playPlaylist({ ...activePlaylist, songs }, 0);
                    }}
                    className="text-xs text-purple-300 hover:text-purple-200 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" /> Play All
                  </button>
                )}
              </div>
              
              {activePlaylist.songs.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12 text-white/40">
                  <Music className="w-12 h-12 mb-3 opacity-20" />
                  <p className="text-sm font-semibold">Playlist is empty</p>
                  <p className="text-xs text-center max-w-xs mt-1">Browse the music catalog and add tracks to this playlist to see them here.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {activePlaylist.songs.map((songItem, index) => {
                    const song = enrichPlaylistTrack(songItem, songsCatalog);
                    const songId = song.canonicalTrackId || song.id;
                    return (
                      <div
                        key={`${songId}-${index}`}
                        onClick={() => {
                          const songs = activePlaylist.songs.map((item) => enrichPlaylistTrack(item, songsCatalog));
                          playPlaylist({ ...activePlaylist, songs }, index);
                        }}
                        className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 group transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <img src={song.albumArt} alt="" className="w-10 h-10 rounded-md object-cover" />
                          <div>
                            <p className="text-sm font-bold text-white leading-tight group-hover:text-purple-300 transition">{song.title}</p>
                            <p className="text-[11px] text-white/60">{song.artist}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const songs = activePlaylist.songs.map((item) => enrichPlaylistTrack(item, songsCatalog));
                              playPlaylist({ ...activePlaylist, songs }, index);
                            }}
                            className="w-8 h-8 rounded-full hover:bg-white/20 text-white/60 hover:text-white flex items-center justify-center transition"
                            title="Play from this track"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSongFromPlaylist(activePlaylist.id, songId);
                            }}
                            className="w-8 h-8 rounded-full hover:bg-rose-500/20 text-white/40 hover:text-rose-400 flex items-center justify-center transition opacity-0 group-hover:opacity-100"
                            title="Remove from playlist"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'overview' && (
        <>
          {/* HERO ARTIST PROFILE SECTION */}
          <div className="relative p-6 md:p-8 overflow-hidden rounded-3xl glass-retina-card border border-[#0F969C]/25 bg-gradient-to-br from-[#0F969C]/20 via-[#0a1b1d]/80 to-[#0c0d12]/90 shrink-0">
            <div className="absolute -top-16 -left-16 w-80 h-80 rounded-full blur-[90px] pointer-events-none opacity-40" style={{ backgroundColor: artistColor }} />
            <div className="absolute -bottom-20 right-0 w-72 h-72 rounded-full bg-[#0F969C]/20 blur-[90px] pointer-events-none" />

            <div className="flex flex-col md:flex-row items-center md:items-center gap-6 md:gap-8 relative z-10">
              <div className="relative shrink-0">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-28 h-28 md:w-36 md:h-36 rounded-full ring-2 ring-white/25 shadow-2xl overflow-hidden relative group cursor-pointer bg-gradient-to-tr from-[#313A49] via-[#485669] to-[#8C9AA8] flex items-center justify-center"
                  title="Click to change profile picture"
                >
                  {userProfile.avatarUrl ? (
                    <img src={userProfile.avatarUrl} alt={userProfile.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-white/80">
                      <span className="text-3xl md:text-4xl font-extrabold tracking-wider font-sans">
                        {userProfile.name.split(' ').map((n) => n[0]).join('').toUpperCase() || 'U'}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition duration-200">
                    <Camera className="w-6 h-6 text-white mb-1" />
                    <span className="text-[10px] font-bold text-white uppercase tracking-wider">Upload</span>
                  </div>
                </div>
              </div>

              <div className="flex-1 flex flex-col items-center md:items-start text-center md:text-left space-y-2.5 min-w-0">
                {isEditing ? (
                  <div className="w-full max-w-md space-y-2">
                    <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="text-2xl font-black text-white bg-black/50 border border-white/20 rounded-xl px-3 py-1.5 w-full focus:outline-none focus:border-white/50" placeholder="Display Name" />
                    <div className="flex gap-2">
                      <input type="text" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} className="text-xs text-white/80 bg-black/50 border border-white/20 rounded-xl px-3 py-1 flex-1 focus:outline-none focus:border-white/50" placeholder="Location (e.g. Los Angeles, CA)" />
                    </div>
                    <textarea value={editBio} onChange={(e) => setEditBio(e.target.value)} rows={2} className="text-xs text-white/80 bg-black/50 border border-white/20 rounded-xl p-2.5 w-full focus:outline-none focus:border-white/50 resize-none" placeholder="Bio tagline..." />
                  </div>
                ) : (
                  <>
                    <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight leading-tight font-sans">{userProfile.name}</h1>
                    <p className="text-sm font-semibold text-white/55">{userProfile.username}</p>
                    <p className="text-xs text-white/75 font-medium tracking-wide">
                      <span className="font-bold text-white">{formatListeningTime(totalListeningSeconds)}</span> listened ·{' '}
                      <span className="font-bold text-white">{tracksPlayedCount}</span> {tracksPlayedCount === 1 ? 'track' : 'tracks'} played · {userProfile.location || 'Global'}
                    </p>
                    <p className="text-xs text-white/65 max-w-xl leading-relaxed">{userProfile.bio || userProfile.tagline || 'Synth-pop producer & vocalist — night-drive sound.'}</p>
                  </>
                )}

                <div className="flex items-center gap-3 pt-1.5">
                  <button onClick={() => { setIsFollowing(!isFollowing); showToast(isFollowing ? 'Unfollowed artist' : 'Following artist', 'check'); }} className={`px-6 py-2 rounded-full text-xs font-semibold transition border cursor-pointer ${isFollowing ? 'bg-white/20 border-white/30 text-white' : 'bg-white/10 hover:bg-white/15 border-white/15 text-white'}`}>
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                  <button onClick={() => showToast('Profile link copied to clipboard', 'check')} className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white flex items-center justify-center transition cursor-pointer" title="More Options">
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* MY PLAYLISTS SECTION */}
          <div className="space-y-4 pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-4 rounded-full inline-block shadow-sm" style={{ backgroundColor: artistColor }} />
                <h3 className="text-xl font-bold text-white tracking-tight">My playlists</h3>
              </div>
              <button
                onClick={() => setShowSpotifyModal(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/40 text-[#1DB954] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Sync Spotify</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {playlists.map((playlist) => {
                const firstSong = playlist.songs[0];
                const resolvedCover = playlist.coverArt || (typeof firstSong === 'object' && firstSong?.albumArt ? firstSong.albumArt : null);

                return (
                  <div
                    key={playlist.id}
                    onClick={() => openPlaylistView(playlist.id)}
                    className="group space-y-2 relative cursor-pointer"
                  >
                    <div className="w-full aspect-square rounded-2xl bg-gradient-to-br from-[#202530] via-[#161a22] to-[#0c0e14] ring-1 ring-white/10 shadow-lg group-hover:scale-[1.03] transition-all duration-300 relative overflow-hidden flex items-center justify-center">
                      {resolvedCover ? (
                        <img
                          src={resolvedCover}
                          alt={playlist.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <Music className="w-10 h-10 text-white/30 group-hover:text-[#0F969C] transition-colors" />
                      )}

                      <div className="absolute inset-0 bg-black/30 group-hover:bg-black/50 transition-colors duration-300" />

                      {/* Delete Playlist Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          useMusicStore.getState().removePlaylist(playlist.id);
                          showToast(`Deleted "${playlist.name}"`, 'info');
                        }}
                        className="absolute top-2 right-2 z-20 w-7 h-7 rounded-full bg-black/70 hover:bg-rose-500/80 border border-white/15 flex items-center justify-center text-white/75 hover:text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer"
                        title="Delete playlist"
                        aria-label={`Delete ${playlist.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Hover Overlay with #0F969C Play Button */}
                      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (playlist.songs.length > 0) {
                              const songs = playlist.songs.map((item) => enrichPlaylistTrack(item, songsCatalog));
                              playPlaylist({ ...playlist, songs }, 0);
                            } else {
                              openPlaylistView(playlist.id);
                            }
                          }}
                          className="w-12 h-12 rounded-full bg-[#0F969C] hover:bg-[#14b2b9] hover:scale-110 text-black flex items-center justify-center shadow-2xl transition-all transform translate-y-1 group-hover:translate-y-0"
                          title="Play Playlist"
                        >
                          <Play className="w-5 h-5 ml-0.5 fill-black text-black" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-white truncate group-hover:text-[#0F969C] transition-colors">
                        {playlist.name}
                      </h4>
                      <p className="text-[11px] text-white/50">
                        {playlist.songs.length} {playlist.songs.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </div>
                  </div>
                );
              })}

              <div
                onClick={() => setActiveTab('create-playlist')}
                className="w-full aspect-square rounded-2xl border border-dashed border-white/20 hover:border-[#0F969C]/70 bg-white/[0.02] hover:bg-[#0F969C]/[0.06] cursor-pointer transition-all flex flex-col items-center justify-center text-white/50 hover:text-white space-y-2 group"
                title="Create New Playlist"
              >
                <div className="w-10 h-10 rounded-full border border-dashed border-white/30 group-hover:border-[#0F969C] group-hover:scale-110 flex items-center justify-center transition-all bg-white/[0.02]">
                  <Plus className="w-5 h-5 text-white/60 group-hover:text-[#0F969C] transition-colors" />
                </div>
                <span className="text-xs font-semibold group-hover:text-[#0F969C] transition-colors">New Playlist</span>
              </div>
            </div>
          </div>

          {/* LIKED SONGS SECTION */}
          <div className="pt-4 w-full">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-4 rounded-full inline-block shadow-sm" style={{ backgroundColor: artistColor }} />
                <h3 className="text-xl font-bold text-white tracking-tight">Liked songs</h3>
              </div>

              <div
                onClick={() => {
                  if (isEditing) return;
                  setActiveView('favorite-music');
                }}
                className="w-full bg-[#161720]/80 hover:bg-[#1c1e2a] border border-white/10 hover:border-white/20 rounded-2xl p-4 flex items-center justify-between cursor-pointer transition shadow-lg group relative"
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-tr from-[#A68F4D] via-[#65552F] to-[#2B281E] flex items-center justify-center shadow-md shrink-0">
                    <Heart className="w-6 h-6 fill-white text-white" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold tracking-wider uppercase text-white/90 group-hover:text-white transition">Liked Songs</h4>
                    <p className="text-xs text-white/50">{favoriteSongs.size || 0} songs</p>
                  </div>
                </div>

                {!isEditing && <ChevronRight className="w-5 h-5 text-white/40 group-hover:text-white group-hover:translate-x-1 transition" />}
                
                {isEditing && (
                  <button onClick={(e) => { e.stopPropagation(); if (confirm('Clear all liked songs?')) { clearFavoriteSongs(); showToast('Liked songs cleared', 'info'); } }} className="w-9 h-9 rounded-full bg-white/5 hover:bg-rose-500/20 text-white/40 hover:text-rose-400 flex items-center justify-center transition" title="Clear Liked Songs">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="text-center pt-8 pb-2">
            <p className="text-[10px] font-mono tracking-widest text-white/30 uppercase">MARQUEE · ARTIST PROFILE #NR-0091</p>
          </div>
        </>
      )}

      </div>

      {/* SPOTIFY SYNC MODAL */}
      {showSpotifyModal && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => !isSyncingSpotify && setShowSpotifyModal(false)}
        >
          <div
            className="w-full max-w-md bg-[#13151d] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">Import from Spotify</h3>
              <button
                onClick={() => !isSyncingSpotify && setShowSpotifyModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70"
              >
                ✕
              </button>
            </div>
            <div className="flex gap-2 border-b border-white/10 pb-2">
              <button
                type="button"
                onClick={() => setSpotifyTab('url')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  spotifyTab === 'url' ? 'bg-[#1DB954] text-black' : 'bg-white/10 text-white/70'
                }`}
              >
                Playlist Link
              </button>
              <button
                type="button"
                onClick={() => setSpotifyTab('file')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  spotifyTab === 'file' ? 'bg-[#1DB954] text-black' : 'bg-white/10 text-white/70'
                }`}
              >
                Import File / Paste
              </button>
            </div>
            {spotifyTab === 'url' ? (
              <>
                <p className="text-xs text-white/60">
                  Paste any public Spotify playlist link to transfer its tracks into your MARQUEE library.
                </p>
                <form onSubmit={handleSyncSpotifyPlaylist} className="space-y-4">
                  <input
                    type="url"
                    required
                    value={spotifyUrl}
                    onChange={(e) => {
                      setSpotifyUrl(e.target.value);
                      if (spotifyError) setSpotifyError(null);
                    }}
                    placeholder="https://open.spotify.com/playlist/..."
                    className="w-full bg-black/50 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#1DB954]"
                  />
                  {spotifyError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 space-y-2">
                      <p>{spotifyError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSpotifyError(null);
                          setSpotifyTab('file');
                        }}
                        className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                      >
                        Import from file or paste
                      </button>
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={isSyncingSpotify}
                      onClick={() => setShowSpotifyModal(false)}
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSyncingSpotify || !spotifyUrl.trim()}
                      className="px-5 py-2 rounded-xl bg-[#1DB954] hover:brightness-110 text-black text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {isSyncingSpotify ? 'Syncing...' : 'Import Playlist'}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <form onSubmit={handleImportParsedTracks} className="space-y-3">
                <p className="text-xs text-white/60">
                  Works without Spotify login: upload a Spotify export (<code className="text-white/80">Playlist1.json</code> / CSV) or paste <code className="text-white/80">Artist - Title</code> lines.
                </p>
                <input
                  type="text"
                  value={spotifyCustomName}
                  onChange={(e) => setSpotifyCustomName(e.target.value)}
                  placeholder="Playlist name"
                  className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#1DB954]"
                />
                <input
                  type="file"
                  accept=".json,.csv,.txt"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setSpotifyPasteText(await file.text());
                      setSpotifyCustomName(file.name.replace(/\.[^.]+$/, ''));
                    }
                  }}
                  className="block w-full text-xs text-white/70 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-white/10 file:text-white hover:file:bg-white/20"
                />
                <textarea
                  rows={4}
                  value={spotifyPasteText}
                  onChange={(e) => setSpotifyPasteText(e.target.value)}
                  placeholder={"Arijit Singh - Kesariya\nThe Weeknd - Starboy"}
                  className="w-full bg-black/50 border border-white/15 rounded-xl p-3 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#1DB954] resize-none"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-white/60">
                    {parseImportedTracks(spotifyPasteText).length} tracks detected
                  </span>
                  <button
                    type="submit"
                    disabled={isSyncingSpotify || parseImportedTracks(spotifyPasteText).length === 0}
                    className="px-5 py-2 rounded-xl bg-[#1DB954] hover:brightness-110 text-black text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {isSyncingSpotify ? 'Importing...' : 'Import Tracks'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* FIXED EDIT PROFILE BOTTOM BAR */}
      {isEditing && activeTab === 'overview' && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] bg-[#191B24]/95 backdrop-blur-xl border border-white/15 rounded-2xl px-5 py-3 shadow-2xl flex items-center gap-4 text-xs max-w-xl w-[90%] md:w-auto animate-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: `${artistColor}25` }}>
              <Edit3 className="w-4 h-4" style={{ color: artistColor }} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">Editing profile — <span className="text-white/60">changes save on this device</span></p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={handleDiscardChanges} className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium transition">Discard</button>
            <button onClick={handleSaveProfile} className="px-5 py-1.5 rounded-xl text-black font-bold transition hover:brightness-110 shadow-lg" style={{ backgroundColor: artistColor }}>Save</button>
          </div>
        </div>
      )}
    </div>
  );
};
