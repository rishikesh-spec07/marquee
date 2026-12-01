import React, { useMemo } from 'react';
import { Heart } from 'lucide-react';
import { useMusicStore } from '../store/useMusicStore';
import type { Song } from '../types';

interface QuickAccessGridProps {
  isDesktop?: boolean;
}

export const QuickAccessGrid: React.FC<QuickAccessGridProps> = ({ isDesktop = false }) => {
  const {
    songsCatalog,
    playSong,
    setActiveView,
    showToast
  } = useMusicStore();

  const quickBlindingLights = useMemo(() => {
    return (
      songsCatalog.find((s) => s.title.toLowerCase().includes('blinding lights')) ||
      ({
        id: 'track-blinding-lights',
        canonicalTrackId: 'itunes:blinding-lights',
        title: 'Blinding Lights',
        artist: 'The Weeknd',
        album: 'After Hours',
        albumArt:
          'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/61/e7/3f/61e73f94-018d-5f50-50ec-8521952bc72e/20UM1IM11629.rgb.jpg/600x600bb.jpg',
        audioUrl:
          'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/2e/0f/a6/2e0fa65c-6b1d-2396-857a-36067db162b8/mzaf_7136018376174780516.plus.aac.p.m4a',
        genre: 'Pop',
        duration: 200,
        playbackType: 'full',
        youtubeId: '4NRXx6U8ABQ'
      } as Song)
    );
  }, [songsCatalog]);

  const quickStarboy = useMemo(() => {
    return (
      songsCatalog.find((s) => s.title.toLowerCase().includes('starboy')) ||
      ({
        id: 'track-starboy',
        canonicalTrackId: 'itunes:starboy',
        title: 'Starboy',
        artist: 'The Weeknd ft. Daft Punk',
        album: 'Starboy',
        albumArt:
          'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/b5/92/bb/b592bb72-52e3-e756-9b26-9f56d08f47ab/16UMGIM67864.rgb.jpg/600x600bb.jpg',
        audioUrl:
          'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/bf/f9/0c/bff90ce9-688d-4a11-85b5-bc5ba96e838e/mzaf_8465922379373898161.plus.aac.p.m4a',
        genre: 'Pop',
        duration: 230,
        playbackType: 'full',
        youtubeId: '34Na4j8AVgA'
      } as Song)
    );
  }, [songsCatalog]);

  const quickKesariya = useMemo(() => {
    return (
      songsCatalog.find((s) => s.title.toLowerCase().includes('kesariya')) ||
      ({
        id: 'track-kesariya',
        canonicalTrackId: 'itunes:kesariya',
        title: 'Kesariya',
        artist: 'Arijit Singh & Pritam',
        album: 'Brahmāstra',
        albumArt:
          'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/9f/13/ca/9f13ca3b-e533-03e0-f19a-f0aaa774581d/196589311191.jpg/600x600bb.jpg',
        audioUrl:
          'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/38/4c/5c/384c5c8f-3ff8-e457-b2f7-3158ce108649/mzaf_12389299033886433185.plus.aac.p.m4a',
        genre: 'Bollywood',
        duration: 268,
        playbackType: 'full',
        youtubeId: 'BddP6PYo2gs'
      } as Song)
    );
  }, [songsCatalog]);

  const quickChaleya = useMemo(() => {
    return (
      songsCatalog.find((s) => s.title.toLowerCase().includes('chaleya')) ||
      ({
        id: 'track-chaleya',
        canonicalTrackId: 'itunes:chaleya',
        title: 'Chaleya',
        artist: 'Arijit Singh & Shilpa Rao',
        album: 'Jawan',
        albumArt:
          'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/1e/ff/32/1eff3216-190d-6fd9-8f68-acbba846e6ee/8903431956026_cover.jpg/600x600bb.jpg',
        audioUrl:
          'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/55/fb/9c/55fb9c31-320a-5dba-0a3f-5e69552085a7/mzaf_13508224660474474886.plus.aac.p.m4a',
        genre: 'Bollywood',
        duration: 200,
        playbackType: 'full',
        youtubeId: 'VAdGW7QDJhU'
      } as Song)
    );
  }, [songsCatalog]);

  const quickItems = [
    {
      id: 'liked-songs',
      title: 'Liked Songs',
      type: 'liked' as const,
      onClick: () => setActiveView('favorite-music')
    },
    {
      id: 'bollywood-hits',
      title: 'Bollywood Hits',
      type: 'song' as const,
      image: quickKesariya.albumArt,
      onClick: () => {
        playSong(quickKesariya);
        showToast('Playing Bollywood Hits', 'music');
      }
    },
    {
      id: 'blinding-lights',
      title: 'Blinding Lights',
      type: 'song' as const,
      image: quickBlindingLights.albumArt,
      onClick: () => playSong(quickBlindingLights)
    },
    {
      id: 'kesariya',
      title: 'Kesariya',
      type: 'song' as const,
      image: quickKesariya.albumArt,
      onClick: () => playSong(quickKesariya)
    },
    {
      id: 'starboy',
      title: 'Starboy',
      type: 'song' as const,
      image: quickStarboy.albumArt,
      onClick: () => playSong(quickStarboy)
    },
    {
      id: 'chaleya',
      title: 'Chaleya',
      type: 'song' as const,
      image: quickChaleya.albumArt,
      onClick: () => playSong(quickChaleya)
    }
  ];

  return (
    <div className="w-full flex flex-col mb-6">
      {/* Good Day Greeting */}
      <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mb-3.5">
        Good Day
      </h2>

      {/* 2-Column (or 3-Column on desktop) Quick Access Grid */}
      <div className={`grid ${isDesktop ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2'} gap-2.5 sm:gap-3`}>
        {quickItems.map((item) => (
          <div
            key={item.id}
            onClick={item.onClick}
            className="group relative flex items-center bg-[#15161f]/90 hover:bg-white/[0.12] active:bg-white/[0.16] border border-white/5 hover:border-white/15 rounded-2xl overflow-hidden cursor-pointer active:scale-[0.98] transition-all duration-200 shadow-md select-none"
            style={{ height: isDesktop ? '58px' : '54px' }}
          >
            {item.type === 'liked' ? (
              <div className="w-13 h-13 sm:w-14 sm:h-14 bg-gradient-to-br from-[#4f24ef] via-[#7e22ce] to-[#db2777] flex items-center justify-center shrink-0 shadow-inner">
                <Heart className="w-5 h-5 sm:w-6 sm:h-6 fill-white text-white drop-shadow" />
              </div>
            ) : (
              <img
                src={item.image}
                alt={item.title}
                loading="lazy"
                className="w-13 h-13 sm:w-14 sm:h-14 object-cover shrink-0"
              />
            )}
            <span className="font-bold text-xs sm:text-sm text-white truncate px-3 flex-1">
              {item.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
