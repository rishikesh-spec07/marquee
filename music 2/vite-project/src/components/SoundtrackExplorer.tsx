import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Film,
  Play,
  Bookmark,
  ImageOff,
  Star,
  Calendar,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  X
} from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import {
  getMediaByCategory,
  type MovieItem
} from '../services/mediaService';
import type { Movie } from '../types';
import { useIsMobile } from '../hooks/useIsMobile';

interface MovieCardProps {
  movie: MovieItem;
  isSelected: boolean;
  isFav: boolean;
  onPlay: (movie: MovieItem) => void;
  onHover: (movie: MovieItem) => void;
  onLeave: () => void;
  onToggleFavorite: (id: string) => void;
}

const MovieCard: React.FC<MovieCardProps> = ({
  movie,
  isSelected,
  isFav,
  onPlay,
  onHover,
  onLeave,
  onToggleFavorite
}) => {
  const [imgError, setImgError] = useState(false);
  const ratingNum = movie.vote_average
    ? movie.vote_average.toFixed(1)
    : movie.rating
    ? movie.rating.replace('★', '').trim()
    : 'N/A';

  return (
    <div
      onClick={() => onPlay(movie)}
      onMouseEnter={() => onHover(movie)}
      onMouseLeave={onLeave}
      onFocus={() => onHover(movie)}
      tabIndex={0}
      className={`group cursor-pointer flex flex-col transition-all duration-300 outline-none select-none ${
        isSelected ? 'scale-[1.03]' : 'hover:scale-[1.03]'
      }`}
    >
      {/* 2:3 Vertical Poster Container */}
      <div
        className={`relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-zinc-900 border transition-all duration-300 shadow-md ${
          isSelected
            ? 'border-amber-400 ring-2 ring-amber-400/60 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
            : 'border-white/10 group-hover:border-white/30'
        }`}
      >
        {movie.posterUrl && !imgError ? (
          <img
            src={movie.posterUrl}
            alt={movie.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 brightness-95"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-900 text-white/30 p-2 text-center gap-1">
            <ImageOff className="w-8 h-8 text-white/20" />
            <span className="text-[10px] font-medium">No Artwork</span>
          </div>
        )}

        {/* Top-Right Bookmark Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(movie.id.toString());
          }}
          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 hover:text-amber-400 hover:bg-black/80 hover:scale-110 transition shadow-md z-10"
          title="Save to Library"
        >
          <Bookmark className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
        </button>

        {/* Bottom Rating Badge (e.g. 7.8, 8.1, 5.9) */}
        {ratingNum !== 'N/A' && (
          <div className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/90 backdrop-blur-md text-black font-extrabold text-[11px] shadow-lg flex items-center gap-0.5 z-10">
            <span>{ratingNum}</span>
          </div>
        )}

        {/* Hover Dark Overlay with Play Icon */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition duration-300">
          <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-2xl group-hover:scale-110 transition">
            <Play className="w-4 h-4 fill-black ml-0.5" />
          </div>
        </div>
      </div>

      {/* Title & Year Below Poster */}
      <div className="mt-2 px-0.5">
        <h4 className="text-xs md:text-sm font-bold text-white truncate leading-tight group-hover:text-amber-300 transition">
          {movie.title}
        </h4>
        <span className="text-[11px] text-white/50 leading-tight block mt-0.5">
          {movie.year || '2024'}
        </span>
      </div>
    </div>
  );
};

export const SoundtrackExplorer: React.FC = () => {
  const isMobile = useIsMobile();
  const { currentCategory, activeView, searchQuery, setSearchQuery, favorites, toggleMovieFavorite, openVideo, showToast } = useMusicStore();
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [activePreview, setActivePreview] = useState<MovieItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const hoverTimerRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);

  const isAnimation = currentCategory === 'Animation';
  const isTVSeries = currentCategory === 'TV Series';
  const isMystery = currentCategory === 'Mystery';

  const scopedStorageKey = isAnimation ? 'marquee_animation_recents' : 'marquee_movies_recents';
  const [scopedRecents, setScopedRecents] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(scopedStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleScopedSearchSubmit = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    setSearchQuery(trimmed);
    const updated = [trimmed, ...scopedRecents.filter((s) => s !== trimmed)].slice(0, 8);
    setScopedRecents(updated);
    try {
      localStorage.setItem(scopedStorageKey, JSON.stringify(updated));
    } catch {}
  };

  useEffect(() => {
    // 300ms search debounce and AbortController request cancellation
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);

    const timer = setTimeout(async () => {
      try {
        const results = await getMediaByCategory(currentCategory, searchQuery, controller.signal);

        if (!controller.signal.aborted) {
          setMovies(results);
          setIsLoading(false);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setMovies([]);
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [currentCategory, searchQuery]);

  // Default preview to the first real TMDB result whenever movies change
  useEffect(() => {
    if (movies.length > 0) {
      setActivePreview(movies[0]);
    } else {
      setActivePreview(null);
    }
  }, [movies]);

  // Lightweight 180ms hover debounce to update the cinematic preview
  const handleCardHover = useCallback((item: MovieItem) => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
    }
    hoverTimerRef.current = setTimeout(() => {
      setActivePreview(item);
    }, 180);
  }, []);

  const handleCardLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
    }
  }, []);

  let displayItems = movies;
  if (activeView === 'favorites') {
    displayItems = displayItems.filter((m) => favorites.has(m.id.toString()));
  }

  const handleWatchMovie = useCallback((item: MovieItem) => {
    const isAnim = item.mediaType === 'animation' || isAnimation;
    const isTv = item.mediaType === 'tv' || isTVSeries;

    // Transform strictly to Movie object without invoking any music playback
    const movie: Movie = {
      id: `tmdb-${item.id}`,
      tmdbId: item.id,
      mediaType: isAnim ? 'animation' : 'movie',
      isTv,
      category: isAnim ? 'Animation' : isTv ? 'TV Series' : isMystery ? 'Mystery' : 'Movies',
      title: item.title,
      description: item.overview,
      posterImg: item.posterUrl || undefined,
      bannerImg: item.backdropUrl || item.posterUrl || undefined,
      poster: item.posterUrl || undefined,
      year: item.year,
      rating: item.rating,
      quality: '4K HDR',
      duration: isTv ? 'Series' : '2h 10m',
      genre: isAnim ? 'Animation' : isTv ? 'TV Series' : isMystery ? 'Mystery' : 'Cinema',
      tags: ['TMDB 4K', isAnim ? 'Animation' : isTv ? 'TV Series' : isMystery ? 'Mystery' : 'Cinema'],
      subTags: [isAnim ? 'Animation' : isTv ? 'TV Series' : 'Movie', item.rating]
    };

    openVideo(movie);
    showToast(`Opening "${item.title}"`, 'video');
  }, [isAnimation, isTVSeries, isMystery, openVideo, showToast]);

  const handleScrollLeft = () => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ top: -300, behavior: 'smooth' });
    }
  };

  const handleScrollRight = () => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ top: 300, behavior: 'smooth' });
    }
  };

  const sectionTitle =
    activeView === 'favorites'
      ? 'Saved Library Favorites'
      : isAnimation
      ? 'Popular Animation & Anime'
      : isTVSeries
      ? 'Trending TV Series'
      : isMystery
      ? 'Mystery Universe'
      : 'Popular Movies & Cinema';

  const previewBackdrop = activePreview?.backdropUrl || activePreview?.posterUrl;
  const activeRating = activePreview?.vote_average
    ? activePreview.vote_average.toFixed(1)
    : activePreview?.rating
    ? activePreview.rating.replace('★', '').trim()
    : 'N/A';

  return (
    <div ref={containerRef} className="flex-1 h-full overflow-y-auto relative custom-scrollbar scroll-smooth">
      {/* Scoped Mobile Search Bar under tabs */}
      <div className="md:hidden px-4 pt-24 pb-2 flex flex-col gap-2 z-20 relative">
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-white/50 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleScopedSearchSubmit(searchQuery);
            }}
            placeholder={isAnimation ? "Search animation..." : "Search movies..."}
            className="w-full h-11 pl-10 pr-10 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder-white/50 focus:outline-none focus:border-white/40 shadow-inner"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-white/70 active:scale-90"
              title="Clear"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Scoped Recents Chips */}
        {scopedRecents.length > 0 && !searchQuery && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
            <span className="text-[10px] uppercase font-bold text-white/40 shrink-0">Recent:</span>
            {scopedRecents.slice(0, 5).map((recent) => (
              <button
                key={recent}
                onClick={() => setSearchQuery(recent)}
                className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] text-white/80 whitespace-nowrap active:scale-95"
              >
                {recent}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* PAGE 1: FULL SCREEN CINEMATIC HERO COVER */}
      {activePreview && (
        <section
          style={{ minHeight: 'calc(min(92vh, 940px))', height: 'calc(min(92vh, 940px))' }}
          className="relative w-full flex flex-col justify-between items-center text-center px-6 pt-[108px] pb-6 md:px-16 select-none shrink-0"
        >
          {/* Hero Ambient Cover Backdrop stretched across 100% of Page 1 */}
          {previewBackdrop && (
            <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
              <img
                key={activePreview?.id}
                src={previewBackdrop}
                alt={activePreview?.title || ''}
                className="w-full h-full object-cover object-center brightness-[0.6] transition-all duration-700 animate-in fade-in scale-105"
              />
              {/* Multi-layer ambient vignettes: top darkening for header buttons, bottom darkening for clean finish */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d12] via-black/25 to-black/85" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-transparent to-black/85" />
            </div>
          )}

          {/* Invisible spacer to balance vertical flex centering */}
          <div className="w-full h-2" />

          {/* Centered Hero Content */}
          <div className="max-w-4xl flex flex-col items-center my-auto animate-in fade-in duration-300">
            {/* Title */}
            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-white tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] text-center mb-3 leading-tight">
              {activePreview.title}
            </h1>

            {/* Metadata Line */}
            <div className="flex items-center justify-center gap-3 text-sm md:text-base text-white/90 font-medium mb-3">
              <span className="font-semibold text-white/95">{isAnimation ? 'Animation' : isTVSeries ? 'TV Series' : isMystery ? 'Mystery' : 'Movie'}</span>
              {activeRating !== 'N/A' && (
                <>
                  <span className="text-white/40">•</span>
                  <span className="flex items-center gap-1.5 font-bold text-white">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    {activeRating}
                  </span>
                </>
              )}
              {activePreview.year && (
                <>
                  <span className="text-white/40">•</span>
                  <span className="flex items-center gap-1.5 text-white/80">
                    <Calendar className="w-4 h-4 text-white/60" />
                    {activePreview.year}
                  </span>
                </>
              )}
            </div>

            {/* Centered Short Description */}
            <p className="max-w-2xl text-center text-xs sm:text-sm md:text-base text-white/85 leading-relaxed font-normal mb-6 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] line-clamp-3 md:line-clamp-4">
              {activePreview.overview || 'No overview available for this title.'}
            </p>

            {/* Centered Buttons: [ ▶ Play Now ] [ Details → ] */}
            <div className="flex items-center justify-center gap-4">
              <button
                onClick={() => handleWatchMovie(activePreview)}
                className="px-8 py-3 rounded-xl bg-white text-black font-extrabold text-sm md:text-base flex items-center gap-2.5 hover:bg-white/90 shadow-[0_8px_30px_rgba(0,0,0,0.8)] hover:scale-105 active:scale-95 transition cursor-pointer"
                title="Play Now"
              >
                <Play className="w-4 h-4 fill-black" />
                <span>Play Now</span>
              </button>

              <button
                onClick={() => handleWatchMovie(activePreview)}
                className="px-8 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm md:text-base flex items-center gap-2.5 shadow-xl hover:scale-105 active:scale-95 transition backdrop-blur-md cursor-pointer"
                title="Details"
              >
                <span>Details</span>
                <ArrowRight className="w-4 h-4 text-white/80" />
              </button>
            </div>
          </div>

          {/* Bottom of First Cover: subtle scroll indicator stretching to the bottom edge of page 1 */}
          <button
            onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="flex flex-col items-center gap-1 text-white/50 hover:text-white transition duration-300 group cursor-pointer pb-4 z-10"
            title="Explore titles below"
          >
            <span className="text-[10px] uppercase font-bold tracking-widest text-white/40 group-hover:text-white/80 transition">
              Explore Titles
            </span>
            <ChevronDown className="w-4 h-4 animate-bounce text-amber-400/80 group-hover:text-amber-400" />
          </button>
        </section>
      )}

      {/* CATALOG SECTION: POSITIONED DIRECTLY BELOW PAGE 1 */}
      <section ref={catalogRef} className="px-6 md:px-8 py-8 relative z-10 bg-[#0c0d12]/80 backdrop-blur-md">
        <div className="flex items-center justify-between text-xs mb-4">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-400" />
            <h3 className="font-bold text-sm md:text-base text-white drop-shadow">
              {sectionTitle}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-white/60">{displayItems.length} Titles</span>
            <div className="flex items-center gap-1">
              <button
                onClick={handleScrollLeft}
                className="w-7 h-7 rounded-lg bg-black/40 border border-white/15 backdrop-blur-md hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition shadow"
                title="Scroll Up"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleScrollRight}
                className="w-7 h-7 rounded-lg bg-black/40 border border-white/15 backdrop-blur-md hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition shadow"
                title="Scroll Down"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Cards Grid: 2:3 Vertical Posters with Bookmark & Rating */}
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {[...Array(12)].map((_, i) => (
              <div
                key={i}
                className="aspect-[2/3] rounded-2xl bg-white/5 animate-pulse border border-white/5 p-3 flex flex-col justify-between"
              >
                <div className="flex justify-end">
                  <div className="w-7 h-7 rounded-full bg-white/10" />
                </div>
                <div className="w-8 h-4 rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : displayItems.length === 0 ? (
          <div className="h-64 rounded-3xl border border-white/10 bg-white/5 flex flex-col items-center justify-center text-center p-6">
            <Film className="w-10 h-10 text-white/20 mb-3" />
            <h3 className="text-sm font-semibold text-white/80">No titles found</h3>
            <p className="text-xs text-white/40 mt-1 max-w-sm">
              {searchQuery
                ? `No titles matching "${searchQuery}". Try a different search term.`
                : 'Unable to load titles right now. Please verify your connection or TMDB API key.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 pb-12">
            {displayItems.map((movie) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                isSelected={activePreview?.id === movie.id}
                isFav={favorites.has(movie.id.toString())}
                onPlay={handleWatchMovie}
                onHover={handleCardHover}
                onLeave={handleCardLeave}
                onToggleFavorite={toggleMovieFavorite}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
