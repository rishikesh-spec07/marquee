export interface Song {
  id: string;
  canonicalTrackId: string;
  providerTrackId?: string;
  provider: string;
  title: string;
  artist: string;
  album: string;
  albumArt: string;
  audioUrl?: string;
  themeGradient?: string;
  themeColor?: string;
  sourceType: 'direct' | 'youtube' | 'html5' | 'none';
  playbackType: 'full' | 'preview' | 'youtube';
  duration: number;
  isPlayable: boolean;
  genre: string;
  language?: string;
  viewCount?: number;
  youtubeId?: string;
  lyrics?: {
    type: 'synced' | 'plain';
    lines?: Array<{ time: number; text: string }>;
    text?: string;
  };
}

export type SongCatalogItem = Song;
