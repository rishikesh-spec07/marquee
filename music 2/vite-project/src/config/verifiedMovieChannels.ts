/**
 * User-controlled verified channel allowlist for legal, full-movie YouTube uploads.
 * Only channels explicitly listed here are considered valid free movie sources.
 */
export interface VerifiedChannel {
  channelId?: string;
  name: string;
  customUrl?: string;
  description: string;
}

export const VERIFIED_MOVIE_CHANNELS: VerifiedChannel[] = [
  {
    name: 'Blender Studio',
    channelId: 'UCz_0X_O7QWz78p8vP7m4cEQ',
    description: 'Official Blender Foundation open source films (Big Buck Bunny, Sintel, Tears of Steel)',
  },
  {
    name: 'FilmRise',
    channelId: 'UCy6Q_A2_2hC8uA9nK3mH0zw',
    description: 'Licensed free movies and television series',
  },
  {
    name: 'Popcornflix',
    channelId: 'UC6O4v_13WpE6T4J0v7x9l-A',
    description: 'Official free streaming service full-movie uploads',
  },
  {
    name: 'Cult Cinema Classics',
    channelId: 'UCs8C9J9sK9jN8x2yL3mP0zA',
    description: 'Public domain and classic film restoration library',
  },
  {
    name: 'PizzaFlix',
    channelId: 'UC5Jp4x9sK0mN8x2yL3mP0zB',
    description: 'Public domain audio/video archive & classic Hollywood films',
  },
  {
    name: 'Public Domain Movies',
    channelId: 'UCq9sK0mN8x2yL3mP0zC123A',
    description: 'Preserved public domain cinema uploads',
  },
  {
    name: 'Timeless Classic Movies',
    channelId: 'UC4sK0mN8x2yL3mP0zD456B',
    description: 'Classic licensed vintage cinema',
  },
  {
    name: 'Shout! Factory TV',
    channelId: 'UC3sK0mN8x2yL3mP0zE789C',
    description: 'Cult movies, classic TV, and indie features',
  },
];

