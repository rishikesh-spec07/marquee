import React, { useState } from 'react';
import { X, Plus, Check, Music, ListPlus } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';

export const AddToPlaylistModal: React.FC = () => {
  const {
    showAddToPlaylistModal,
    songForPlaylistModal,
    closeAddToPlaylistModal,
    playlists,
    addPlaylist,
    addSongToPlaylist,
    openPlaylistView
  } = useMusicStore();

  const [newPlaylistName, setNewPlaylistName] = useState('');

  if (!showAddToPlaylistModal || !songForPlaylistModal) {
    return null;
  }

  const trackId = songForPlaylistModal.canonicalTrackId || songForPlaylistModal.id;

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    if (!name) return;

    const newId = addPlaylist(name);
    if (newId) {
      addSongToPlaylist(newId, songForPlaylistModal);
      setNewPlaylistName('');
      closeAddToPlaylistModal();
    }
  };

  const handleAdd = (playlistId: string) => {
    addSongToPlaylist(playlistId, songForPlaylistModal);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 select-none"
      onClick={closeAddToPlaylistModal}
    >
      <div
        className="w-full max-w-md bg-[#16171f]/95 border border-white/15 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col text-white animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-white/5">
          <div className="flex items-center gap-2">
            <ListPlus className="w-5 h-5 text-[#1DB954]" />
            <h3 className="text-base font-bold text-white tracking-tight">Add to Playlist</h3>
          </div>
          <button
            onClick={closeAddToPlaylistModal}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/50 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Song Preview Banner */}
        <div className="px-6 py-4 bg-white/[0.02] flex items-center gap-3 border-b border-white/5">
          <img
            src={songForPlaylistModal.albumArt}
            alt={songForPlaylistModal.title}
            className="w-12 h-12 rounded-xl object-cover border border-white/10 shadow-md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white truncate leading-tight">
              {songForPlaylistModal.title}
            </p>
            <p className="text-xs text-white/50 truncate leading-tight mt-0.5">
              {songForPlaylistModal.artist}
            </p>
          </div>
        </div>

        {/* Playlists List */}
        <div className="px-6 py-4 flex-1 max-h-60 overflow-y-auto custom-scrollbar space-y-2">
          {playlists.length === 0 ? (
            <div className="py-6 text-center text-xs text-white/40 flex flex-col items-center">
              <Music className="w-8 h-8 mb-2 opacity-30" />
              <p>You have no playlists yet.</p>
              <p className="mt-1 text-[11px] text-white/30">Create your first playlist below to add this track!</p>
            </div>
          ) : (
            playlists.map((pl) => {
              const isAlreadyIn = pl.songs.some((s) => {
                const sId = typeof s === 'string' ? s : s.canonicalTrackId || s.id;
                return sId === trackId;
              });

              return (
                <div
                  key={pl.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition group"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-bold text-white truncate group-hover:text-emerald-300 transition">
                      {pl.name}
                    </p>
                    <p className="text-[10px] text-white/40">
                      {pl.songs.length} {pl.songs.length === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>

                  {isAlreadyIn ? (
                    <span className="px-3 py-1 rounded-full text-xs font-bold text-[#1DB954] bg-[#1DB954]/10 border border-[#1DB954]/30 flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" /> Added
                    </span>
                  ) : (
                    <button
                      onClick={() => handleAdd(pl.id)}
                      className="px-3 py-1 rounded-full text-xs font-bold bg-white/10 hover:bg-[#1DB954] text-white hover:text-black transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Create New Playlist & Add Form */}
        <form onSubmit={handleCreateAndAdd} className="p-4 px-6 border-t border-white/5 bg-black/30">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Create new playlist..."
              className="flex-1 bg-white/5 hover:bg-white/10 border border-white/10 focus:border-[#1DB954] rounded-full px-4 py-2 text-xs text-white placeholder-white/30 outline-none transition"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="px-4 py-2 rounded-full bg-[#1DB954] disabled:opacity-40 disabled:pointer-events-none text-black font-bold text-xs hover:scale-105 active:scale-95 transition flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 fill-black" /> Create & Add
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
