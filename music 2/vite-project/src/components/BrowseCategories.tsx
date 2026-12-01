import React, { useState, useEffect, useRef } from 'react';
import { LayoutGrid, ArrowLeft, Search, Music, Play, Heart, Loader2, Sparkles, Radio, ExternalLink, X } from 'lucide-react';
import { BROWSE_CATEGORIES } from '../data/categoriesData';
import type { CategoryCard } from '../data/categoriesData';
import { useMusicStore } from '../store/useMusicStore';
import { fetchCategorySongs, getTrackFallbackArtwork } from '../services/musicService';
import { BollywoodCategoryHub } from './BollywoodCategoryHub';
import { PopCategoryHub } from './PopCategoryHub';
import type { Song } from '../types';

interface CategoryCardItemProps {
  cat: CategoryCard;
  isSelected: boolean;
  onClick: () => void;
}

const CategoryCardItem: React.FC<CategoryCardItemProps> = ({ cat, isSelected, onClick }) => {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseMove={handleMouseMove}
      className={`relative h-32 rounded-3xl overflow-hidden p-4 cursor-pointer transition-all duration-300 ease-out group flex flex-col justify-between select-none transform hover:-translate-y-2 hover:scale-[1.04] active:scale-95 ${
        isSelected
          ? 'ring-2 ring-white scale-[1.04] -translate-y-1.5 z-20 border-white/90'
          : 'border border-white/20 hover:border-white/60'
      }`}
      style={{
        boxShadow: isSelected
          ? `0 0 35px rgba(255, 255, 255, 0.45), 0 14px 40px ${cat.color}99, inset 0 0 15px rgba(255, 255, 255, 0.35)`
          : isHovered
          ? `0 20px 40px -4px rgba(255, 255, 255, 0.22), 0 0 35px ${cat.color}80, inset 0 1px 2px rgba(255, 255, 255, 0.5)`
          : `0 10px 25px -4px rgba(255, 255, 255, 0.08), 0 6px 18px rgba(0, 0, 0, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.28)`
      }}
    >
      {/* 1. Interactive Cursor Light Spotlight (Tracks mouse pointer coordinates) */}
      {isHovered && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-200 z-10 mix-blend-screen opacity-100"
          style={{
            background: `radial-gradient(circle 120px at ${mousePos.x}px ${mousePos.y}px, rgba(255, 255, 255, 0.45) 0%, ${cat.color}77 40%, transparent 75%)`
          }}
        />
      )}

      {/* 2. Diagonal Glossy Specular Sheen Sweep on hover */}
      <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out pointer-events-none z-10 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-12" />

      {/* 3. Base Photographic Artwork with Rich Dynamic Zoom */}
      <img
        src={cat.image}
        alt={cat.title}
        loading="lazy"
        className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 pointer-events-none z-0 ${
          isSelected
            ? 'scale-115 opacity-95 brightness-110'
            : 'group-hover:scale-110 group-hover:brightness-110 group-hover:contrast-105 opacity-80 brightness-95'
        }`}
        onError={(e) => {
          e.currentTarget.src =
            'https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=600&auto=format&fit=crop&q=80';
        }}
      />

      {/* 4. Vibrant Color Gradient Wash */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-300 z-0"
        style={{
          background: cat.gradient,
          opacity: isSelected ? 0.8 : isHovered ? 0.75 : 0.65,
          mixBlendMode: 'overlay'
        }}
      />

      {/* 5. Radial Ambient Light Aura */}
      <div
        className="absolute inset-0 pointer-events-none z-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(circle at 80% 20%, ${cat.color}aa 0%, transparent 60%)`,
          opacity: isSelected ? 0.95 : isHovered ? 0.85 : 0.6
        }}
      />

      {/* 6. Soft Frosted Specular Glaze */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-white/15 pointer-events-none z-0" />

      {/* Top Header Interactive Badges */}
      <div className="flex justify-between items-center z-10">
        {isSelected ? (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white text-black font-extrabold text-[9px] uppercase tracking-wider shadow-lg animate-in zoom-in-95">
            <span className="flex items-center gap-0.5">
              <span className="w-1 h-2 bg-black rounded-full animate-bounce" />
              <span className="w-1 h-3 bg-black rounded-full animate-bounce [animation-delay:150ms]" />
              <span className="w-1 h-1.5 bg-black rounded-full animate-bounce [animation-delay:300ms]" />
            </span>
            <span>Active</span>
          </span>
        ) : (
          <span />
        )}

        {/* Dynamic Top Right Badge: Transforms on Cursor Hover! */}
        <div
          className={`p-1.5 rounded-full backdrop-blur-md transition-all duration-300 shadow-md ${
            isSelected
              ? 'bg-white text-black shadow-[0_0_20px_rgba(255,255,255,0.9)] scale-110'
              : 'bg-black/40 text-white/80 border border-white/20 group-hover:bg-white group-hover:text-black group-hover:border-white group-hover:scale-115 group-hover:shadow-[0_0_20px_rgba(255,255,255,0.9)]'
          }`}
          title="Play or Browse Category"
        >
          {isHovered || isSelected ? (
            <Play className="w-3.5 h-3.5 fill-current transition-transform group-hover:translate-x-0.5" />
          ) : (
            <Music className="w-3.5 h-3.5 transition drop-shadow" />
          )}
        </div>
      </div>

      {/* Card Title with Crisp Typography & Luminous Text Glow */}
      <div className="z-10">
        <h3
          className={`text-sm font-extrabold tracking-tight transition-all duration-300 ${
            isSelected
              ? 'text-white scale-105 origin-left drop-shadow-[0_2px_14px_rgba(255,255,255,0.85)]'
              : 'text-white group-hover:translate-x-1 group-hover:text-white group-hover:drop-shadow-[0_2px_12px_rgba(255,255,255,0.85)] drop-shadow-md'
          }`}
        >
          {cat.title}
        </h3>
      </div>
    </div>
  );
};

export const BrowseCategories: React.FC = () => {
  const { playSong, activeTrack, songsCatalog, favoriteSongs, toggleSongFavorite } = useMusicStore();
  const [selectedCategory, setSelectedCategory] = useState<CategoryCard | null>(null);
  const [fullHubCategory, setFullHubCategory] = useState<CategoryCard | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [categorySongs, setCategorySongs] = useState<Song[]>([]);
  const [isLoadingCategory, setIsLoadingCategory] = useState(false);
  const songsSectionRef = useRef<HTMLDivElement>(null);

  const filteredCategories = BROWSE_CATEGORIES.filter((cat) =>
    cat.title.toLowerCase().includes(filterQuery.toLowerCase())
  );

  useEffect(() => {
    if (!selectedCategory) {
      setCategorySongs([]);
      return;
    }

    let isMounted = true;
    setIsLoadingCategory(true);

    fetchCategorySongs(selectedCategory.title, 24).then((songs) => {
      if (isMounted) {
        setCategorySongs(songs);
        setIsLoadingCategory(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [selectedCategory]);

  const localFilteredSongs = selectedCategory
    ? songsCatalog.filter(
        (s) =>
          s.genre?.toLowerCase() === selectedCategory.genreTag.toLowerCase() ||
          s.title.toLowerCase().includes(selectedCategory.title.toLowerCase()) ||
          s.artist.toLowerCase().includes(selectedCategory.title.toLowerCase())
      )
    : songsCatalog;

  const displayCategorySongs = categorySongs.length > 0 ? categorySongs : localFilteredSongs;

  // Full Screen Hub for Dedicated Experience if explicitly requested
  if (fullHubCategory) {
    if (fullHubCategory.title.toLowerCase() === 'bollywood') {
      return <BollywoodCategoryHub onBack={() => setFullHubCategory(null)} />;
    }
    if (fullHubCategory.title.toLowerCase() === 'pop') {
      return <PopCategoryHub onBack={() => setFullHubCategory(null)} />;
    }
  }

  const handleCardClick = (cat: CategoryCard) => {
    if (selectedCategory?.id === cat.id) {
      if (cat.title.toLowerCase() === 'bollywood' || cat.title.toLowerCase() === 'pop') {
        setFullHubCategory(cat);
        return;
      }
    }
    setSelectedCategory(cat);

    setTimeout(() => {
      songsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 150);
  };

  return (
    <div className="flex-1 flex flex-col justify-between pt-6 px-6 pb-6 overflow-hidden relative w-full">
      {/* Top Header & Search Filter */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <h2 className="text-base font-extrabold text-white leading-tight flex items-center gap-2">
            <LayoutGrid className="w-5 h-5 text-indigo-400" /> Browse Categories
          </h2>
          <p className="text-[11px] text-white/60">Explore genre collections & curated spatial playlists</p>
        </div>

        <div className="relative w-64">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Search categories..."
            className="w-full bg-black/40 border border-white/20 rounded-full pl-9 pr-4 py-1.5 text-xs text-white placeholder-white/40 focus:outline-none focus:bg-black/60 focus:border-white/40 transition shadow-inner"
          />
        </div>
      </div>

      {/* Main Categories Area */}
      <div className="flex-1 w-full overflow-y-auto pr-1">
        {/* 25-Category Cards Grid with Interactive Cursor Effects */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 pb-6">
          {filteredCategories.map((cat) => (
            <CategoryCardItem
              key={cat.id}
              cat={cat}
              isSelected={selectedCategory?.id === cat.id}
              onClick={() => handleCardClick(cat)}
            />
          ))}
        </div>

        {/* Selected Category Tracks Panel (Shows when any card is clicked!) */}
        {selectedCategory && (
          <div
            ref={songsSectionRef}
            className="mt-2 mb-20 p-6 rounded-3xl bg-[#100918]/85 border border-white/20 backdrop-blur-3xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] animate-in fade-in slide-in-from-bottom-4 duration-400 relative overflow-hidden"
            style={{
              boxShadow: `0 20px 60px rgba(0, 0, 0, 0.85), 0 0 40px ${selectedCategory.color}25`
            }}
          >
            {/* Background Ambient Glow */}
            <div
              className="absolute -top-24 -left-24 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-40"
              style={{ background: selectedCategory.color }}
            />

            {/* Header of Active Category */}
            <div className="flex items-center justify-between flex-wrap gap-4 mb-6 relative z-10 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3.5">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/25 shadow-lg overflow-hidden relative"
                  style={{ background: selectedCategory.gradient }}
                >
                  <img
                    src={selectedCategory.image}
                    alt={selectedCategory.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                  <Music className="w-5 h-5 text-white relative z-10 drop-shadow" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">
                      Curated Playlist
                    </span>
                    <span className="w-1 h-1 rounded-full bg-white/40" />
                    <span className="text-[10px] text-white/60">
                      {isLoadingCategory ? 'Loading...' : `${displayCategorySongs.length} Tracks`}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    {selectedCategory.title}
                  </h3>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5">
                {displayCategorySongs.length > 0 && (
                  <button
                    onClick={() => {
                      playSong(displayCategorySongs[0]);
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold text-black bg-white hover:bg-white/90 active:scale-95 shadow-[0_4px_20px_rgba(255,255,255,0.4)] transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-black" />
                    <span>Play Category Radio</span>
                  </button>
                )}

                {(selectedCategory.title.toLowerCase() === 'bollywood' ||
                  selectedCategory.title.toLowerCase() === 'pop') && (
                  <button
                    onClick={() => setFullHubCategory(selectedCategory)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 active:scale-95 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Full Hub</span>
                  </button>
                )}

                <button
                  onClick={() => setSelectedCategory(null)}
                  className="p-2 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition"
                  title="Close category view"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Loading Indicator */}
            {isLoadingCategory && (
              <div className="flex items-center justify-center py-12 gap-2 text-sm text-white/70">
                <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
                <span>Fetching live songs for {selectedCategory.title}...</span>
              </div>
            )}

            {/* Songs Grid */}
            {!isLoadingCategory && displayCategorySongs.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 relative z-10">
                {displayCategorySongs.slice(0, 16).map((song) => {
                  const isActive =
                    (activeTrack?.canonicalTrackId || activeTrack?.id) ===
                    (song.canonicalTrackId || song.id);
                  const isFav = favoriteSongs.has(song.id);

                  return (
                    <div
                      key={song.canonicalTrackId || song.id}
                      onClick={() => playSong(song)}
                      className={`group relative rounded-2xl p-3 flex items-center gap-3 cursor-pointer transition-all duration-300 border ${
                        isActive
                          ? 'border-emerald-400/80 bg-emerald-950/30 ring-1 ring-emerald-400/50 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                          : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/25 hover:-translate-y-0.5'
                      }`}
                    >
                      {/* Album Art Frame */}
                      <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/15 bg-black/40">
                        <img
                          src={song.albumArt}
                          alt={song.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          onError={(e) => {
                            e.currentTarget.src = getTrackFallbackArtwork(song.title, song.artist);
                          }}
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                          <Play className="w-4 h-4 text-white fill-white" />
                        </div>
                      </div>

                      {/* Title & Artist */}
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-white truncate group-hover:text-purple-300 transition">
                          {song.title}
                        </h4>
                        <p className="text-[11px] text-white/50 truncate">{song.artist}</p>
                      </div>

                      {/* Heart Action */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSongFavorite(song.id);
                        }}
                        className="p-1.5 rounded-full text-white/40 hover:text-rose-400 hover:bg-white/10 transition shrink-0"
                        title="Favorite"
                      >
                        <Heart
                          className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
