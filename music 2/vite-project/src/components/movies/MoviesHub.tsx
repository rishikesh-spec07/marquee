import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Film,
  Play,
  Bookmark,
  Check,
  Star,
  Clock,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Filter,
  Sparkles,
  ExternalLink,
  Info,
  SlidersHorizontal,
} from 'lucide-react';
import {
  getTrendingMovies,
  getPopularMovies,
  getTopRatedMovies,
  getNowPlayingMovies,
  getUpcomingMovies,
  getBollywoodMovies,
  getRegionalIndianMovies,
  getHollywoodMovies,
  getMoviesByGenre,
  searchMovies,
  resolveMovieTrailer,
  TMDB_POSTER_BASE_W342,
  TMDB_POSTER_BASE_W500,
  TMDB_BACKDROP_BASE_W1280,
  type MovieItem,
} from '../../services/mediaService';
import { resolvePlaybackSource, type PlaybackSource } from '../../services/playbackResolver';
import { MediaDetailsModal } from './MediaDetailsModal';
import { MovieVideoPlayer } from '../player/MovieVideoPlayer';
import { useMusicStore } from '../../store/useMusicStore';
import { useIsMobile } from '../../hooks/useIsMobile';
import { apiUrl } from '../../services/apiClient';

const MOVIE_GENRES = [
  { id: 28, name: 'Action' },
  { id: 35, name: 'Comedy' },
  { id: 18, name: 'Drama' },
  { id: 53, name: 'Thriller' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Sci-Fi' },
  { id: 27, name: 'Horror' },
  { id: 10751, name: 'Family' },
];

export const MoviesHub: React.FC = () => {
  const isMobile = useIsMobile();
  const { isAuthenticated, showToast } = useMusicStore();

  // Primary Movie Shelves Data
  const [trendingMovies, setTrendingMovies] = useState<MovieItem[]>([]);
  const [popularMovies, setPopularMovies] = useState<MovieItem[]>([]);
  const [topRatedMovies, setTopRatedMovies] = useState<MovieItem[]>([]);
  const [nowPlayingMovies, setNowPlayingMovies] = useState<MovieItem[]>([]);
  const [upcomingMovies, setUpcomingMovies] = useState<MovieItem[]>([]);
  const [bollywoodMovies, setBollywoodMovies] = useState<MovieItem[]>([]);
  const [regionalMovies, setRegionalMovies] = useState<MovieItem[]>([]);
  const [hollywoodMovies, setHollywoodMovies] = useState<MovieItem[]>([]);
  const [genreShelves, setGenreShelves] = useState<Record<number, MovieItem[]>>({});
  const [continueWatching, setContinueWatching] = useState<any[]>([]);

  // Featured Hero Movie
  const [heroMovie, setHeroMovie] = useState<MovieItem | null>(null);
  const [heroLegalSource, setHeroLegalSource] = useState<PlaybackSource | null>(null);
  const [heroTrailerKey, setHeroTrailerKey] = useState<string | null>(null);
  const [isHeroInWatchlist, setIsHeroInWatchlist] = useState<boolean>(false);

  // Scoped Search State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<MovieItem[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Modals & Active Player
  const [selectedMovie, setSelectedMovie] = useState<MovieItem | null>(null);
  const [activePlayerState, setActivePlayerState] = useState<{
    source?: PlaybackSource;
    movie: MovieItem;
    season?: number;
    episode?: number;
    serverId?: string;
  } | null>(null);

  // "See All" Grid Modal State
  const [seeAllModal, setSeeAllModal] = useState<{
    isOpen: boolean;
    title: string;
    genreId?: number;
    items: MovieItem[];
    page: number;
    hasMore: boolean;
    sort: string;
  }>({
    isOpen: false,
    title: '',
    items: [],
    page: 1,
    hasMore: true,
    sort: 'popularity.desc',
  });

  // Load Recent Searches
  useEffect(() => {
    try {
      const saved = localStorage.getItem('marquee_recent_searches_movies');
      if (saved) setRecentSearches(JSON.parse(saved));
    } catch (e) {}
  }, []);

  const saveRecentSearch = (term: string) => {
    if (!term || !term.trim()) return;
    const clean = term.trim();
    const updated = [clean, ...recentSearches.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    setRecentSearches(updated);
    try {
      localStorage.setItem('marquee_recent_searches_movies', JSON.stringify(updated));
    } catch (e) {}
  };

  // Load Initial Movie Data & Shelves
  useEffect(() => {
    let active = true;

    async function loadShelves() {
      try {
        const trending = await getTrendingMovies('day');
        if (!active) return;
        setTrendingMovies(trending);

        if (trending.length > 0) {
          const featured = trending[0];
          setHeroMovie(featured);

          // Resolve legal source & trailer for featured movie
          resolvePlaybackSource(featured).then((src) => {
            if (active) setHeroLegalSource(src);
          });
          resolveMovieTrailer(featured).then((key) => {
            if (active) setHeroTrailerKey(key);
          });
        }

        // Parallel load core shelves
        getPopularMovies().then((data) => active && setPopularMovies(data));
        getTopRatedMovies().then((data) => active && setTopRatedMovies(data));
        getNowPlayingMovies().then((data) => active && setNowPlayingMovies(data));
        getUpcomingMovies().then((data) => active && setUpcomingMovies(data));
        getBollywoodMovies().then((data) => active && setBollywoodMovies(data));
        getRegionalIndianMovies().then((data) => active && setRegionalMovies(data));
        getHollywoodMovies().then((data) => active && setHollywoodMovies(data));

        // Load Action, Comedy, Drama genre rows
        [28, 35, 18, 878].forEach((gId) => {
          getMoviesByGenre(gId, 1).then((res) => {
            if (active) {
              setGenreShelves((prev) => ({ ...prev, [gId]: res.items }));
            }
          });
        });

        // Load Continue Watching
        fetch(apiUrl('/api/progress?filter_type=movie'))
          .then((res) => res.json())
          .then((data) => {
            if (active && data.items) setContinueWatching(data.items);
          })
          .catch(() => {});
      } catch (e) {
        console.warn('[MoviesHub] Shelf loading warning:', e);
      }
    }

    loadShelves();
    return () => { active = false; };
  }, []);

  // Scoped Search with 300ms Debounce
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchMovies(searchQuery, 1);
        setSearchResults(res.items);
      } catch (e) {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // "See All" Infinite Scroll Handler
  const handleOpenSeeAll = async (title: string, genreId?: number, initialItems: MovieItem[] = []) => {
    setSeeAllModal({
      isOpen: true,
      title,
      genreId,
      items: initialItems,
      page: 1,
      hasMore: true,
      sort: 'popularity.desc',
    });
  };

  const handleLoadMoreSeeAll = async () => {
    if (!seeAllModal.hasMore || !seeAllModal.genreId) return;
    const nextPage = seeAllModal.page + 1;
    const res = await getMoviesByGenre(seeAllModal.genreId, nextPage);
    if (res.items.length === 0 || nextPage >= res.totalPages) {
      setSeeAllModal((prev) => ({
        ...prev,
        items: [...prev.items, ...res.items],
        page: nextPage,
        hasMore: false,
      }));
    } else {
      setSeeAllModal((prev) => ({
        ...prev,
        items: [...prev.items, ...res.items],
        page: nextPage,
      }));
    }
  };

  const handleHeroWatchlistToggle = async () => {
    if (!heroMovie) return;
    const nextState = !isHeroInWatchlist;
    setIsHeroInWatchlist(nextState);

    if (isAuthenticated) {
      try {
        if (nextState) {
          await fetch(apiUrl('/api/watchlist'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tmdb_id: heroMovie.id,
              media_type: 'movie',
              title: heroMovie.title,
              poster_path: heroMovie.poster_path,
              backdrop_path: heroMovie.backdrop_path,
              vote_average: heroMovie.vote_average,
              release_year: heroMovie.year,
            }),
          });
          showToast('Added to My List', 'check-circle');
        } else {
          await fetch(apiUrl(`/api/watchlist?tmdb_id=${heroMovie.id}&media_type=movie`), { method: 'DELETE' });
          showToast('Removed from My List', 'info');
        }
      } catch (e) {}
    } else {
      showToast(nextState ? 'Added to My List (Local)' : 'Removed from My List', 'info');
    }
  };

  // Horizontal Scroll Helper
  const scrollShelf = (shelfId: string, direction: 'left' | 'right') => {
    const el = document.getElementById(shelfId);
    if (el) {
      const scrollAmount = direction === 'left' ? -el.clientWidth * 0.75 : el.clientWidth * 0.75;
      el.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <div className="w-full flex flex-col pb-24 text-white select-none">
      {/* SCOPED SEARCH BAR (Movies Window Only) */}
      <div className="w-full px-4 md:px-8 pt-4 md:pt-6 pb-3 flex flex-col gap-2 z-20">
        <div className="relative w-full max-w-xl mx-auto">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveRecentSearch(searchQuery);
            }}
            placeholder="Search movies by title, actor, or genre..."
            className="w-full pl-11 pr-10 py-2.5 rounded-full bg-white/10 hover:bg-white/15 focus:bg-black/80 border border-white/15 focus:border-white/40 text-xs md:text-sm text-white placeholder-white/40 backdrop-blur-xl transition focus:outline-none shadow-lg"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-white/20 text-white/60 hover:text-white transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Recent Searches Chips */}
        {!searchQuery && recentSearches.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto justify-center scrollbar-none py-1">
            <span className="text-[10px] text-white/40 font-semibold uppercase shrink-0">Recent:</span>
            {recentSearches.map((term) => (
              <button
                key={term}
                onClick={() => setSearchQuery(term)}
                className="px-2.5 py-0.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/70 hover:text-white transition shrink-0"
              >
                {term}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SEARCH RESULTS VIEW (When query active) */}
      {searchQuery.trim() ? (
        <div className="w-full px-4 md:px-8 py-4 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base md:text-lg font-bold text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-amber-400" /> Results for &ldquo;{searchQuery}&rdquo;
            </h2>
            <span className="text-xs text-white/50">{searchResults.length} titles found</span>
          </div>

          {isSearching ? (
            <div className="py-20 flex justify-center items-center text-xs text-white/40">
              Searching movies...
            </div>
          ) : searchResults.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4">
              {searchResults.map((m) => (
                <MovieCard
                  key={m.id}
                  movie={m}
                  onClick={() => setSelectedMovie(m)}
                  onPlay={(src) => setActivePlayerState({ source: src, movie: m })}
                />
              ))}
            </div>
          ) : (
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-center text-white/40">
              <Film className="w-8 h-8 opacity-40" />
              <p className="text-sm font-semibold">No movies found</p>
              <p className="text-xs">Try searching with a different title or keyword</p>
            </div>
          )}
        </div>
      ) : (
        /* MAIN MOVIES PAGE FEED */
        <>
          {/* 1. HERO BANNER */}
          {heroMovie && (
            <div className="relative w-full h-[360px] md:h-[480px] shrink-0 overflow-hidden mb-6 md:mb-10">
              {heroMovie.backdrop_path ? (
                <img
                  src={`${TMDB_BACKDROP_BASE_W1280}${heroMovie.backdrop_path}`}
                  alt={heroMovie.title}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-purple-950 via-slate-900 to-black" />
              )}

              {/* Glass Gradients */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d12] via-[#0c0d12]/40 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0c0d12] via-[#0c0d12]/70 to-transparent w-full md:w-3/4" />

              {/* Hero Content */}
              <div className="absolute bottom-6 left-4 md:bottom-12 md:left-10 max-w-xl flex flex-col gap-2.5 z-10">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                    Featured Trending
                  </span>
                  <span className="text-white/70 font-medium">{heroMovie.year}</span>
                  <span className="text-amber-400 font-bold flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-400" /> {heroMovie.vote_average?.toFixed(1) || '8.5'}
                  </span>
                </div>

                <h1 className="text-2xl md:text-4xl lg:text-5xl font-black text-white tracking-tight leading-none line-clamp-2">
                  {heroMovie.title}
                </h1>

                <p className="text-xs md:text-sm text-white/80 line-clamp-2 leading-relaxed">
                  {heroMovie.overview}
                </p>

                {/* Hero Buttons */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    onClick={() => setActivePlayerState({ source: heroLegalSource || undefined, movie: heroMovie, serverId: 'server-1' })}
                    className="px-5 py-2.5 rounded-full bg-white text-black font-black text-xs md:text-sm hover:bg-white/90 transition flex items-center gap-2 shadow-2xl cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-black" /> Watch
                  </button>

                  {heroTrailerKey && (
                    <button
                      onClick={() => setActivePlayerState({
                        source: {
                          kind: 'youtube',
                          url: heroTrailerKey,
                          sourceName: 'Official Trailer',
                          tmdbId: heroMovie.id,
                          mediaType: 'movie',
                          title: `${heroMovie.title} (Trailer)`,
                        },
                        movie: heroMovie,
                      })}
                      className="px-5 py-2.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 text-white font-bold text-xs md:text-sm backdrop-blur-md transition flex items-center gap-2 cursor-pointer"
                    >
                      <Film className="w-4 h-4" /> Watch trailer
                    </button>
                  )}

                  <button
                    onClick={() => setSelectedMovie(heroMovie)}
                    className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs md:text-sm backdrop-blur-md transition flex items-center gap-1.5"
                  >
                    <Info className="w-4 h-4" /> Details
                  </button>

                  <button
                    onClick={handleHeroWatchlistToggle}
                    className={`p-2.5 rounded-full border transition ${
                      isHeroInWatchlist
                        ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300'
                        : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                    }`}
                    title={isHeroInWatchlist ? 'In My List' : 'Add to My List'}
                  >
                    {isHeroInWatchlist ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. CONTINUE WATCHING (if present) */}
          {continueWatching.length > 0 && (
            <ShelfRow
              id="shelf-continue-watching"
              title="Continue Watching"
              badge="Resume"
              items={continueWatching.map((cw) => ({
                id: cw.tmdb_id,
                title: cw.title || 'Movie',
                overview: '',
                poster_path: cw.poster_path,
                backdrop_path: null,
                release_date: '',
                vote_average: 0,
                genre_ids: [],
                posterUrl: cw.poster_path ? `${TMDB_POSTER_BASE_W500}${cw.poster_path}` : null,
                backdropUrl: null,
                year: '',
                rating: '',
                mediaType: 'movie',
              }))}
              onSelect={(m) => setSelectedMovie(m)}
              onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            />
          )}

          {/* 3. CORE SHELVES */}
          <ShelfRow
            id="shelf-trending"
            title="Trending Today"
            items={trendingMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Trending Today', undefined, trendingMovies)}
          />

          <ShelfRow
            id="shelf-popular"
            title="Popular Movies"
            items={popularMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Popular Movies', undefined, popularMovies)}
          />

          <ShelfRow
            id="shelf-bollywood"
            title="Bollywood & Hindi Cinema"
            badge="India"
            items={bollywoodMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Bollywood Cinema', undefined, bollywoodMovies)}
          />

          <ShelfRow
            id="shelf-top-rated"
            title="Top Rated Classics"
            items={topRatedMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Top Rated', undefined, topRatedMovies)}
          />

          <ShelfRow
            id="shelf-now-playing"
            title="Now Playing in Theaters"
            items={nowPlayingMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Now Playing', undefined, nowPlayingMovies)}
          />

          <ShelfRow
            id="shelf-upcoming"
            title="Upcoming Blockbusters"
            items={upcomingMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Upcoming Blockbusters', undefined, upcomingMovies)}
          />

          <ShelfRow
            id="shelf-regional"
            title="Regional Indian Cinema"
            badge="South Cinema"
            items={regionalMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Regional Cinema', undefined, regionalMovies)}
          />

          <ShelfRow
            id="shelf-hollywood"
            title="Hollywood Blockbusters"
            items={hollywoodMovies}
            onSelect={(m) => setSelectedMovie(m)}
            onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
            onSeeAll={() => handleOpenSeeAll('Hollywood Blockbusters', undefined, hollywoodMovies)}
          />

          {/* 4. GENRE ROWS */}
          {MOVIE_GENRES.map((g) => (
            <ShelfRow
              key={g.id}
              id={`shelf-genre-${g.id}`}
              title={`${g.name} Movies`}
              items={genreShelves[g.id] || []}
              onSelect={(m) => setSelectedMovie(m)}
              onPlayMovie={(m, src) => setActivePlayerState({ source: src, movie: m })}
              onSeeAll={() => handleOpenSeeAll(`${g.name} Movies`, g.id, genreShelves[g.id] || [])}
            />
          ))}

          {/* TMDB MANDATORY ATTRIBUTION BANNER */}
          <div className="w-full px-4 md:px-8 pt-8 pb-4 border-t border-white/10 mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/50">
            <div className="flex items-center gap-2">
              <img
                src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg"
                alt="TMDB Logo"
                className="w-6 h-6 object-contain"
              />
              <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
            </div>
            <span>Where to watch data provided by JustWatch</span>
          </div>
        </>
      )}

      {/* DETAIL MODAL */}
      {selectedMovie && (
        <MediaDetailsModal
          movie={selectedMovie}
          isOpen={Boolean(selectedMovie)}
          onClose={() => setSelectedMovie(null)}
          onPlay={(movie, source, season, episode, serverId) => {
            setSelectedMovie(null);
            setActivePlayerState({ source, movie, season, episode, serverId });
          }}
          onPlayTrailer={(movie, trailerKey) => {
            setSelectedMovie(null);
            setActivePlayerState({
              source: {
                kind: 'youtube',
                url: trailerKey,
                sourceName: 'Official Trailer',
                tmdbId: movie.id,
                mediaType: 'movie',
                title: `${movie.title} (Trailer)`,
              },
              movie,
            });
          }}
        />
      )}

      {/* DEDICATED FULLSCREEN LEGAL PLAYER */}
      {activePlayerState && (
        <MovieVideoPlayer
          source={activePlayerState.source}
          title={activePlayerState.movie.title}
          posterPath={activePlayerState.movie.poster_path}
          tmdbId={activePlayerState.movie.id}
          mediaType={activePlayerState.movie.mediaType || 'movie'}
          season={activePlayerState.season}
          episode={activePlayerState.episode}
          initialServerId={activePlayerState.serverId}
          onClose={() => setActivePlayerState(null)}
        />
      )}

      {/* SEE ALL GRID MODAL */}
      {seeAllModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-2xl flex flex-col p-4 md:p-8 overflow-y-auto">
          <div className="flex items-center justify-between pb-4 border-b border-white/15 mb-6">
            <h2 className="text-xl md:text-2xl font-black text-white">{seeAllModal.title}</h2>
            <button
              onClick={() => setSeeAllModal((prev) => ({ ...prev, isOpen: false }))}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4 flex-1">
            {seeAllModal.items.map((m) => (
              <MovieCard
                key={m.id}
                movie={m}
                onClick={() => setSelectedMovie(m)}
                onPlay={(src) => setActivePlayerState({ source: src, movie: m })}
              />
            ))}
          </div>

          {seeAllModal.hasMore && (
            <div className="py-8 flex justify-center">
              <button
                onClick={handleLoadMoreSeeAll}
                className="px-6 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white transition"
              >
                Load More
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// SHELF ROW COMPONENT (Scroll-snap with navigation arrows & skeletons)
// ============================================================================

interface ShelfRowProps {
  id: string;
  title: string;
  badge?: string;
  items: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem, source?: PlaybackSource) => void;
  onSeeAll?: () => void;
}

const ShelfRow: React.FC<ShelfRowProps> = ({
  id,
  title,
  badge,
  items,
  onSelect,
  onPlayMovie,
  onSeeAll,
}) => {
  const scrollShelf = (direction: 'left' | 'right') => {
    const el = document.getElementById(id);
    if (el) {
      const scrollAmount = direction === 'left' ? -el.clientWidth * 0.75 : el.clientWidth * 0.75;
      el.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <div className="w-full px-4 md:px-8 py-3 md:py-4 flex flex-col gap-2.5 group/shelf">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-sm md:text-base font-bold text-white tracking-wide">{title}</h2>
          {badge && (
            <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-white/10 text-white/80 border border-white/15">
              {badge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onSeeAll && (
            <button
              onClick={onSeeAll}
              className="text-xs text-white/50 hover:text-white font-medium transition"
            >
              See all
            </button>
          )}

          <div className="hidden md:flex items-center gap-1 opacity-0 group-hover/shelf:opacity-100 transition">
            <button
              onClick={() => scrollShelf('left')}
              className="p-1 rounded-full bg-white/10 hover:bg-white/25 text-white/80 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => scrollShelf('right')}
              className="p-1 rounded-full bg-white/10 hover:bg-white/25 text-white/80 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Scroll Shelf */}
      <div
        id={id}
        className="flex gap-3 md:gap-4 overflow-x-auto pb-3 pt-1 scroll-smooth snap-x snap-mandatory scrollbar-none"
      >
        {items.length === 0
          ? Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="w-28 sm:w-36 md:w-44 shrink-0 aspect-[2/3] rounded-2xl bg-white/5 animate-pulse border border-white/10"
              />
            ))
          : items.map((m) => (
              <div key={m.id} className="snap-start shrink-0">
                <MovieCard
                  movie={m}
                  onClick={() => onSelect(m)}
                  onPlay={(src) => onPlayMovie(m, src)}
                />
              </div>
            ))}
      </div>
    </div>
  );
};

// ============================================================================
// MOVIE CARD COMPONENT (VisionOS Glass Card)
// ============================================================================

interface MovieCardProps {
  movie: MovieItem;
  onClick: () => void;
  onPlay: (source?: PlaybackSource) => void;
}

const MovieCard: React.FC<MovieCardProps> = ({ movie, onClick, onPlay }) => {
  const [legalSource, setLegalSource] = useState<PlaybackSource | null>(null);

  useEffect(() => {
    let active = true;
    resolvePlaybackSource(movie).then((src) => {
      if (active) setLegalSource(src);
    });
    return () => { active = false; };
  }, [movie]);

  const posterSrc = movie.poster_path
    ? `${TMDB_POSTER_BASE_W342}${movie.poster_path}`
    : movie.posterUrl;

  return (
    <div
      onClick={onClick}
      className="group relative flex flex-col gap-1.5 w-28 sm:w-36 md:w-44 shrink-0 cursor-pointer select-none"
    >
      <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-white/5 border border-white/15 group-hover:border-white/40 transition duration-300 shadow-md group-hover:shadow-2xl">
        {posterSrc ? (
          <img
            src={posterSrc}
            alt={movie.title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-indigo-950/40 to-black">
            <Film className="w-6 h-6 text-white/30 mb-1" />
            <span className="text-[11px] font-bold text-white/70 line-clamp-2">{movie.title}</span>
          </div>
        )}

        {/* Hover Action Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-2.5">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(legalSource || undefined);
            }}
            className="w-full py-1.5 rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-1 shadow-lg hover:bg-white/90 transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-black" /> Watch
          </button>
        </div>

        {/* Rating Badge */}
        {movie.vote_average ? (
          <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-md border border-white/20 text-[10px] font-bold text-amber-400 flex items-center gap-0.5">
            <Star className="w-2.5 h-2.5 fill-amber-400" />
            {movie.vote_average.toFixed(1)}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col px-0.5">
        <h3 className="text-xs md:text-sm font-semibold text-white/90 group-hover:text-amber-400 line-clamp-1 transition">
          {movie.title}
        </h3>
        <p className="text-[10px] md:text-[11px] text-white/50">{movie.year || '2024'}</p>
      </div>
    </div>
  );
};
