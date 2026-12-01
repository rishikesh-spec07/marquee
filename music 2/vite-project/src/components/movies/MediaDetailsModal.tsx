import React, { useEffect, useState } from 'react';
import {
  X,
  Play,
  Bookmark,
  Check,
  Star,
  Clock,
  Calendar,
  Film,
  ExternalLink,
  ShieldCheck,
  ChevronRight,
  Server,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  getMovieDetails,
  getTVDetails,
  getTVSeasonDetails,
  getWatchProviders,
  resolveMovieTrailer,
  TMDB_POSTER_BASE_W500,
  TMDB_BACKDROP_BASE_W1280,
  TMDB_PROFILE_BASE_W185,
  TMDB_STILL_BASE_W300,
  type MovieItem,
  type WatchProvidersData,
  type TVSeasonInfo,
} from '../../services/mediaService';
import { resolvePlaybackSource, type PlaybackSource } from '../../services/playbackResolver';
import { MOVIE_SERVERS, MovieServer } from '../../services/movieServers';
import { useMusicStore } from '../../store/useMusicStore';
import { apiUrl } from '../../services/apiClient';

interface MediaDetailsModalProps {
  movie: MovieItem;
  isOpen: boolean;
  onClose: () => void;
  onPlay: (
    movie: MovieItem,
    source?: PlaybackSource,
    season?: number,
    episode?: number,
    serverId?: string
  ) => void;
  onPlayTrailer: (movie: MovieItem, trailerKey: string) => void;
}

export const MediaDetailsModal: React.FC<MediaDetailsModalProps> = ({
  movie,
  isOpen,
  onClose,
  onPlay,
  onPlayTrailer,
}) => {
  const { isAuthenticated, showToast } = useMusicStore();
  const [details, setDetails] = useState<MovieItem>(movie);
  const [providers, setProviders] = useState<WatchProvidersData | null>(null);
  const [playableSource, setPlayableSource] = useState<PlaybackSource | null>(null);
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [isResolvingSource, setIsResolvingSource] = useState<boolean>(true);
  const [isInWatchlist, setIsInWatchlist] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'servers' | 'episodes' | 'providers' | 'similar'>('overview');
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [seasonData, setSeasonData] = useState<TVSeasonInfo | null>(null);
  const [isLoadingSeason, setIsLoadingSeason] = useState<boolean>(false);

  const isTv = movie.mediaType === 'tv';

  // Check watchlist state
  useEffect(() => {
    let active = true;

    async function checkWatchlist() {
      // 1. Check local guest watchlist
      try {
        const local = localStorage.getItem('marquee_local_watchlist_v1');
        if (local) {
          const arr = JSON.parse(local);
          const found = arr.some((w: any) => Number(w.tmdb_id) === movie.id);
          if (found && active) setIsInWatchlist(true);
        }
      } catch (e) {}

      // 2. If authenticated, check server watchlist
      if (isAuthenticated) {
        try {
          const res = await fetch(apiUrl('/api/watchlist'));
          if (res.ok) {
            const data = await res.json();
            const found = (data.watchlist || []).some((w: any) => Number(w.tmdb_id) === movie.id);
            if (active) setIsInWatchlist(found);
          }
        } catch (e) {}
      }
    }

    checkWatchlist();
    return () => { active = false; };
  }, [movie.id, isAuthenticated]);

  // Load detailed movie or TV metadata + legal playback sources
  useEffect(() => {
    let active = true;
    setIsResolvingSource(true);

    async function loadData() {
      try {
        // Fetch full TMDB details
        const fullDetails = isTv
          ? await getTVDetails(movie.id)
          : await getMovieDetails(movie.id);

        if (active && fullDetails) {
          setDetails(fullDetails);
        }

        // Fetch watch providers (JustWatch)
        const prov = await getWatchProviders(movie.id, isTv ? 'tv' : 'movie');
        if (active) setProviders(prov);

        // Resolve legal source
        const resolved = await resolvePlaybackSource(fullDetails || movie);
        if (active) setPlayableSource(resolved);

        // Resolve official trailer key
        const trailer = await resolveMovieTrailer(fullDetails || movie);
        if (active) setTrailerKey(trailer);
      } catch (e) {
        console.warn('[MediaDetailsModal] Error loading details:', e);
      } finally {
        if (active) setIsResolvingSource(false);
      }
    }

    loadData();
    return () => { active = false; };
  }, [movie.id, isTv]);

  // Load season episodes if TV series
  useEffect(() => {
    if (!isTv || activeTab !== 'episodes') return;

    let active = true;
    setIsLoadingSeason(true);

    async function loadSeason() {
      try {
        const sData = await getTVSeasonDetails(movie.id, selectedSeason);
        if (active) setSeasonData(sData);
      } catch (e) {
        console.warn('[MediaDetailsModal] Error loading season:', e);
      } finally {
        if (active) setIsLoadingSeason(false);
      }
    }

    loadSeason();
    return () => { active = false; };
  }, [movie.id, isTv, selectedSeason, activeTab]);

  const handleToggleWatchlist = async () => {
    const nextState = !isInWatchlist;
    setIsInWatchlist(nextState);

    // Always update local cache
    const localKey = 'marquee_local_watchlist_v1';
    try {
      const raw = localStorage.getItem(localKey);
      let list = raw ? JSON.parse(raw) : [];
      if (nextState) {
        list.push({
          tmdb_id: movie.id,
          media_type: movie.mediaType,
          title: movie.title,
          poster_path: movie.poster_path,
          added_at: new Date().toISOString(),
        });
      } else {
        list = list.filter((i: any) => Number(i.tmdb_id) !== movie.id);
      }
      localStorage.setItem(localKey, JSON.stringify(list));
    } catch (e) {}

    // If authenticated, sync with server
    if (isAuthenticated) {
      try {
        if (nextState) {
          await fetch(apiUrl('/api/watchlist'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tmdb_id: movie.id,
              media_type: movie.mediaType,
              title: movie.title,
              poster_path: movie.poster_path,
            }),
          });
          showToast(`Added "${movie.title}" to My List`, 'check');
        } else {
          await fetch(apiUrl(`/api/watchlist?tmdb_id=${movie.id}&media_type=${movie.mediaType}`), {
            method: 'DELETE',
          });
          showToast(`Removed "${movie.title}" from My List`, 'info');
        }
      } catch (e) {
        console.error('Watchlist sync error:', e);
      }
    } else {
      showToast(nextState ? `Saved to Local List` : `Removed from Local List`, 'check');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-3 md:p-6 overflow-hidden animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-[#0c0d16] border border-white/20 rounded-[32px] overflow-hidden flex flex-col shadow-[0_25px_80px_rgba(0,0,0,0.9)]">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-30 p-2.5 rounded-full bg-black/60 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 backdrop-blur-md transition cursor-pointer"
          title="Close (Esc)"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header Backdrop */}
        <div className="relative w-full h-72 md:h-96 shrink-0 overflow-hidden bg-black/50">
          {details.backdrop_path ? (
            <img
              src={`${TMDB_BACKDROP_BASE_W1280}${details.backdrop_path}`}
              alt={details.title}
              className="w-full h-full object-cover opacity-60 scale-105"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-indigo-950/40 via-purple-950/40 to-black" />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d16] via-[#0c0d16]/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c0d16] via-[#0c0d16]/40 to-transparent" />

          {/* Header Info Overlay */}
          <div className="absolute bottom-6 left-6 right-6 flex gap-5 items-end">
            {/* Poster Card */}
            {details.poster_path && (
              <div className="hidden md:block w-36 aspect-[2/3] rounded-2xl overflow-hidden border border-white/25 shadow-2xl shrink-0 bg-white/5">
                <img
                  src={`${TMDB_POSTER_BASE_W500}${details.poster_path}`}
                  alt={details.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Title & Actions */}
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {details.year && (
                  <span className="text-xs text-white/70 font-semibold">{details.year}</span>
                )}
                {details.runtime ? (
                  <span className="text-xs text-white/70 font-medium">
                    {Math.floor(details.runtime / 60)}h {details.runtime % 60}m
                  </span>
                ) : details.number_of_seasons ? (
                  <span className="text-xs text-white/70 font-medium">
                    {details.number_of_seasons} Season{details.number_of_seasons > 1 ? 's' : ''}
                  </span>
                ) : null}
                <span className="text-xs text-amber-400 font-bold flex items-center gap-1">
                  <Star className="w-3 h-3 fill-amber-400" /> {details.vote_average?.toFixed(1) || '8.5'}
                </span>
              </div>

              <h1 className="text-xl md:text-3xl font-black text-white tracking-tight line-clamp-2">
                {details.title}
              </h1>

              {details.tagline && (
                <p className="text-xs md:text-sm text-white/60 italic line-clamp-1">{details.tagline}</p>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  onClick={() => onPlay(details, playableSource || undefined, selectedSeason, 1, 'server-1')}
                  className="px-5 py-2 rounded-full bg-white text-black font-black text-xs md:text-sm hover:bg-white/90 transition flex items-center gap-2 shadow-xl cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-black" /> Watch
                </button>

                <button
                  onClick={() => setActiveTab('servers')}
                  className={`px-4 py-2 rounded-full border transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                    activeTab === 'servers'
                      ? 'bg-blue-600 text-white border-blue-400'
                      : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                  }`}
                >
                  <Server className="w-4 h-4 text-blue-400" />
                  <span>Servers (1-6)</span>
                </button>

                {trailerKey && (
                  <button
                    onClick={() => onPlayTrailer(details, trailerKey)}
                    className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold text-xs md:text-sm backdrop-blur-md transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Film className="w-4 h-4" /> Watch trailer
                  </button>
                )}

                <button
                  onClick={() => setActiveTab('providers')}
                  className={`px-4 py-2 rounded-full border transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                    activeTab === 'providers'
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-white/10 hover:bg-white/20 border-white/20 text-white/80'
                  }`}
                >
                  <ExternalLink className="w-4 h-4" /> Where to watch
                </button>

                <button
                  onClick={handleToggleWatchlist}
                  className={`p-2 md:px-4 md:py-2 rounded-full border transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                    isInWatchlist
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                      : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                  }`}
                  title={isInWatchlist ? 'In My List' : 'Add to My List'}
                >
                  {isInWatchlist ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  <span className="hidden md:inline">{isInWatchlist ? 'In My List' : 'My List'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div id="details-modal-tabs" className="flex items-center gap-2 px-4 md:px-8 border-b border-white/10 pt-2 shrink-0 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-2.5 text-xs md:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'overview' ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
            }`}
          >
            Overview
          </button>

          <button
            onClick={() => setActiveTab('servers')}
            className={`pb-2.5 text-xs md:text-sm font-bold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'servers' ? 'border-blue-400 text-white' : 'border-transparent text-white/50 hover:text-white/80'
            }`}
          >
            <Server className="w-3.5 h-3.5 text-blue-400" />
            <span>Servers (1-6)</span>
          </button>

          {isTv && details.seasons && details.seasons.length > 0 && (
            <button
              onClick={() => setActiveTab('episodes')}
              className={`pb-2.5 text-xs md:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === 'episodes' ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
              }`}
            >
              Episodes
            </button>
          )}

          <button
            id="tab-where-to-watch"
            onClick={() => setActiveTab('providers')}
            className={`pb-2.5 text-xs md:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'providers' ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
            }`}
          >
            Where to Watch
          </button>

          {details.similar?.results && details.similar.results.length > 0 && (
            <button
              onClick={() => setActiveTab('similar')}
              className={`pb-2.5 text-xs md:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === 'similar' ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
              }`}
            >
              More Like This
            </button>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 flex flex-col gap-6">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-6">
              {/* Quick Streaming Servers Bar */}
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Server className="w-4 h-4 text-blue-400 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-white block">Streaming Servers (1-6)</span>
                    <span className="text-[11px] text-white/60 block">Multi-Audio • Direct CDN • Hindi Dub • EU Mirrors</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {MOVIE_SERVERS.map((srv) => (
                    <button
                      key={srv.id}
                      onClick={() => onPlay(details, playableSource || undefined, selectedSeason, 1, srv.id)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white text-white hover:text-black text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                      title={srv.description}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: srv.color }} />
                      Server {srv.serverNumber}
                    </button>
                  ))}
                </div>
              </div>

              {/* Synopsis */}
              <div>
                <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2">Synopsis</h3>
                <p className="text-sm md:text-base text-white/90 leading-relaxed font-normal">
                  {details.overview || 'No synopsis available for this title.'}
                </p>
              </div>

              {/* Genres */}
              {details.genres && details.genres.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2">Genres</h3>
                  <div className="flex flex-wrap gap-2">
                    {details.genres.map((g) => (
                      <span key={g.id} className="px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs text-white/80 font-medium">
                        {g.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Cast Carousel */}
              {details.credits?.cast && details.credits.cast.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-3">Cast</h3>
                  <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                    {details.credits.cast.map((c) => (
                      <div key={c.id} className="w-20 md:w-24 shrink-0 flex flex-col items-center text-center gap-1.5">
                        {c.profile_path ? (
                          <img
                            src={`${TMDB_PROFILE_BASE_W185}${c.profile_path}`}
                            alt={c.name}
                            className="w-16 h-16 md:w-20 md:h-20 rounded-full object-cover border border-white/15"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-xs font-bold text-white/40">
                            {c.name.charAt(0)}
                          </div>
                        )}
                        <p className="text-[11px] font-semibold text-white leading-tight line-clamp-1">{c.name}</p>
                        <p className="text-[10px] text-white/50 leading-tight line-clamp-1">{c.character}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SERVERS TAB (Requested 6 Servers) */}
          {activeTab === 'servers' && (
            <div className="flex flex-col gap-6 animate-in fade-in duration-200">
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <Server className="w-4 h-4 text-blue-400" /> Available Streaming Servers
                </h3>
                <p className="text-xs text-white/60">
                  Select a server below to stream immediately. If a stream buffers or audio is in another language, switch to another server.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {MOVIE_SERVERS.map((srv) => (
                  <div
                    key={srv.id}
                    className="p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 transition flex flex-col justify-between gap-3 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: srv.color }}
                          />
                          <h4 className="text-sm font-bold text-white group-hover:text-blue-300 transition">
                            Server {srv.serverNumber}
                          </h4>
                        </div>
                        <p className="text-xs font-semibold text-white/90 mt-0.5">
                          {srv.name.split('(')[1]?.replace(')', '') || srv.name}
                        </p>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white/10 text-white/80 border border-white/15">
                        {srv.badge}
                      </span>
                    </div>

                    <p className="text-[11px] text-white/60 line-clamp-2">
                      {srv.description}
                    </p>

                    <button
                      onClick={() => onPlay(details, playableSource || undefined, selectedSeason, 1, srv.id)}
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-white text-white hover:text-black font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Stream on Server {srv.serverNumber}
                    </button>
                  </div>
                ))}
              </div>

              {playableSource && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" /> Official {playableSource.sourceName}
                    </h4>
                    <p className="text-[11px] text-white/60">{playableSource.licenseNote}</p>
                  </div>
                  <button
                    onClick={() => onPlay(details, playableSource, selectedSeason, 1)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs transition shrink-0 cursor-pointer"
                  >
                    Play Native Stream
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TV EPISODES TAB */}
          {activeTab === 'episodes' && (
            <div className="flex flex-col gap-4">
              {/* Season Selector */}
              <div className="flex items-center gap-3">
                <span className="text-xs text-white/60 font-semibold">Season:</span>
                <select
                  value={selectedSeason}
                  onChange={(e) => setSelectedSeason(Number(e.target.value))}
                  className="bg-black/60 border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-white/40 cursor-pointer"
                >
                  {(details.seasons || []).filter((s) => s.season_number > 0).map((s) => (
                    <option key={s.id} value={s.season_number} className="bg-black text-white">
                      {s.name || `Season ${s.season_number}`} ({s.episode_count} Episodes)
                    </option>
                  ))}
                </select>
              </div>

              {/* Episodes List */}
              {isLoadingSeason ? (
                <div className="py-12 flex justify-center items-center text-white/50 text-xs">
                  Loading season episodes...
                </div>
              ) : seasonData?.episodes && seasonData.episodes.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {seasonData.episodes.map((ep) => (
                    <div
                      key={ep.id}
                      className="flex gap-3 md:gap-4 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition group cursor-pointer"
                      onClick={() => {
                        onPlay(details, playableSource || undefined, selectedSeason, ep.episode_number, 'server-1');
                      }}
                    >
                      {/* Still Thumbnail */}
                      <div className="relative w-28 md:w-40 aspect-video rounded-xl overflow-hidden bg-white/5 shrink-0 border border-white/10">
                        {ep.still_path ? (
                          <img src={ep.still_path} alt={ep.name} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/30 text-xs">
                            Ep {ep.episode_number}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/30 group-hover:bg-transparent transition flex items-center justify-center">
                          <Play className="w-5 h-5 text-white/90 fill-white/80 group-hover:scale-110 transition" />
                        </div>
                      </div>

                      {/* Episode Info */}
                      <div className="flex-1 flex flex-col justify-center gap-1">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs md:text-sm font-bold text-white group-hover:text-amber-400 transition">
                            {ep.episode_number}. {ep.name}
                          </h4>
                          {ep.runtime ? (
                            <span className="text-[10px] text-white/50 font-mono">{ep.runtime}m</span>
                          ) : null}
                        </div>
                        <p className="text-[11px] md:text-xs text-white/60 line-clamp-2 leading-relaxed">
                          {ep.overview || 'No overview available for this episode.'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-white/50 text-xs">No episodes found for this season.</div>
              )}
            </div>
          )}

          {/* WHERE TO WATCH TAB (JustWatch with required legal attribution) */}
          {activeTab === 'providers' && (
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Streaming Availability</h3>
                <span className="text-[10px] text-white/50 font-medium">Data provided by JustWatch</span>
              </div>

              {providers && (providers.flatrate?.length || providers.free?.length || providers.rent?.length || providers.buy?.length) ? (
                <div className="flex flex-col gap-5">
                  {/* Subscription Streams */}
                  {providers.flatrate && providers.flatrate.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-emerald-400 mb-2.5 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" /> Stream (Subscription)
                      </h4>
                      <div className="flex flex-wrap gap-3">
                        {providers.flatrate.map((p) => (
                          <a
                            key={p.provider_id}
                            href={providers.link || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
                          >
                            {p.logo_path && (
                              <img src={`https://image.tmdb.org/t/p/w92${p.logo_path}`} alt={p.provider_name} className="w-7 h-7 rounded-lg" />
                            )}
                            <span className="text-xs font-medium text-white">{p.provider_name}</span>
                            <ExternalLink className="w-3 h-3 text-white/40" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Free / Ads */}
                  {((providers.free && providers.free.length > 0) || (providers.ads && providers.ads.length > 0)) && (
                    <div>
                      <h4 className="text-xs font-semibold text-amber-400 mb-2.5">Free with Ads</h4>
                      <div className="flex flex-wrap gap-3">
                        {[...(providers.free || []), ...(providers.ads || [])].map((p) => (
                          <a
                            key={p.provider_id}
                            href={providers.link || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
                          >
                            {p.logo_path && (
                              <img src={`https://image.tmdb.org/t/p/w92${p.logo_path}`} alt={p.provider_name} className="w-7 h-7 rounded-lg" />
                            )}
                            <span className="text-xs font-medium text-white">{p.provider_name}</span>
                            <ExternalLink className="w-3 h-3 text-white/40" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rent / Buy */}
                  {((providers.rent && providers.rent.length > 0) || (providers.buy && providers.buy.length > 0)) && (
                    <div>
                      <h4 className="text-xs font-semibold text-white/70 mb-2.5">Rent or Buy</h4>
                      <div className="flex flex-wrap gap-3">
                        {[...(providers.rent || []), ...(providers.buy || [])].map((p) => (
                          <a
                            key={p.provider_id}
                            href={providers.link || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
                          >
                            {p.logo_path && (
                              <img src={`https://image.tmdb.org/t/p/w92${p.logo_path}`} alt={p.provider_name} className="w-7 h-7 rounded-lg" />
                            )}
                            <span className="text-xs font-medium text-white">{p.provider_name}</span>
                            <ExternalLink className="w-3 h-3 text-white/40" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2">
                    <a
                      href={providers.link || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1"
                    >
                      View all regional watch options on JustWatch <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center">
                  <p className="text-xs text-white/70">No direct streaming providers registered in your region for this title.</p>
                  <button
                    onClick={() => setActiveTab('servers')}
                    className="mt-3 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Server className="w-3.5 h-3.5" /> Watch on Streaming Servers (1-6)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SIMILAR TITLES TAB */}
          {activeTab === 'similar' && details.similar?.results && (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
              {details.similar.results.map((s) => (
                <div
                  key={s.id}
                  onClick={() => {
                    setDetails(s);
                    setActiveTab('overview');
                  }}
                  className="group flex flex-col gap-2 cursor-pointer"
                >
                  <div className="aspect-[2/3] rounded-2xl overflow-hidden bg-white/5 border border-white/10 group-hover:border-white/30 transition shadow-lg">
                    {s.poster_path ? (
                      <img
                        src={`${TMDB_POSTER_BASE_W500}${s.poster_path}`}
                        alt={s.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-white/40 font-semibold p-2 text-center">
                        {s.title}
                      </div>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white group-hover:text-amber-400 transition truncate">{s.title}</h4>
                    <span className="text-[10px] text-white/50">{s.year}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer Attributions */}
        <div className="px-6 py-3 border-t border-white/10 flex items-center justify-between text-[10px] text-white/40 shrink-0 bg-black/40">
          <div className="flex items-center gap-2">
            <img
              src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg"
              alt="TMDB Logo"
              className="w-4 h-4 object-contain"
            />
            <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
          </div>
          <span>Where to watch data provided by JustWatch</span>
        </div>
      </div>
    </div>
  );
};
