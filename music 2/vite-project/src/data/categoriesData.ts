export interface CategoryCard {
  id: string;
  title: string;
  color: string;
  gradient: string;
  image: string;
  genreTag: string;
}

export const BROWSE_CATEGORIES: CategoryCard[] = [
  {
    id: 'cat-1',
    title: 'Apple Music Radio',
    color: '#e11d48',
    gradient: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)',
    image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Radio'
  },
  {
    id: 'cat-2',
    title: 'Concerts',
    color: '#f59e0b',
    gradient: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Live'
  },
  {
    id: 'cat-3',
    title: 'Apple Music Live',
    color: '#0284c7',
    gradient: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Live'
  },
  {
    id: 'cat-4',
    title: 'Bollywood',
    color: '#9333ea',
    gradient: 'linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)',
    image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Bollywood'
  },
  {
    id: 'cat-5',
    title: 'Pop',
    color: '#db2777',
    gradient: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
    image: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Pop'
  },
  {
    id: 'cat-6',
    title: 'Charts',
    color: '#059669',
    gradient: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
    image: 'https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Charts'
  },
  {
    id: 'cat-7',
    title: 'Sing',
    color: '#e11d48',
    gradient: 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)',
    image: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Sing'
  },
  {
    id: 'cat-8',
    title: 'Punjabi',
    color: '#d97706',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #c2410c 100%)',
    image: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Punjabi'
  },
  {
    id: 'cat-9',
    title: 'Hip-Hop/Rap',
    color: '#2563eb',
    gradient: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
    image: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Hip-Hop/Rap'
  },
  {
    id: 'cat-10',
    title: 'Live Music',
    color: '#ea580c',
    gradient: 'linear-gradient(135deg, #f97316 0%, #c2410c 100%)',
    image: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Live'
  },
  {
    id: 'cat-11',
    title: 'Tamil',
    color: '#7c3aed',
    gradient: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
    image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Tamil'
  },
  {
    id: 'cat-12',
    title: 'Kids',
    color: '#0d9488',
    gradient: 'linear-gradient(135deg, #14b8a6 0%, #0f766e 100%)',
    image: 'https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Kids'
  },
  {
    id: 'cat-13',
    title: 'Family',
    color: '#16a34a',
    gradient: 'linear-gradient(135deg, #22c55e 0%, #15803d 100%)',
    image: 'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Family'
  },
  {
    id: 'cat-14',
    title: 'Up Next',
    color: '#dc2626',
    gradient: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
    image: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Up Next'
  },
  {
    id: 'cat-15',
    title: 'Telugu',
    color: '#c026d3',
    gradient: 'linear-gradient(135deg, #d946ef 0%, #a21caf 100%)',
    image: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Telugu'
  },
  {
    id: 'cat-16',
    title: 'Hey Siri, Play...',
    color: '#0284c7',
    gradient: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
    image: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Curated'
  },
  {
    id: 'cat-17',
    title: 'Rock',
    color: '#b91c1c',
    gradient: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)',
    image: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Rock'
  },
  {
    id: 'cat-18',
    title: 'Indian Independent',
    color: '#059669',
    gradient: 'linear-gradient(135deg, #10b981 0%, #0f766e 100%)',
    image: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Indie'
  },
  {
    id: 'cat-19',
    title: 'DJ Mixes',
    color: '#7c3aed',
    gradient: 'linear-gradient(135deg, #8b5cf6 0%, #581c87 100%)',
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
    genreTag: 'DJ Mixes'
  },
  {
    id: 'cat-20',
    title: 'Dance',
    color: '#06b6d4',
    gradient: 'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)',
    image: 'https://images.unsplash.com/photo-1545128485-c400e7702796?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Dance'
  },
  {
    id: 'cat-21',
    title: 'K-Pop',
    color: '#db2777',
    gradient: 'linear-gradient(135deg, #f472b6 0%, #be185d 100%)',
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80',
    genreTag: 'K-Pop'
  },
  {
    id: 'cat-22',
    title: 'Love',
    color: '#e11d48',
    gradient: 'linear-gradient(135deg, #fb7185 0%, #be123c 100%)',
    image: 'https://images.unsplash.com/photo-1539185441755-769473a23570?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Love'
  },
  {
    id: 'cat-23',
    title: 'Heartbreak',
    color: '#6366f1',
    gradient: 'linear-gradient(135deg, #818cf8 0%, #4338ca 100%)',
    image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Soul'
  },
  {
    id: 'cat-24',
    title: 'Kannada',
    color: '#7c3aed',
    gradient: 'linear-gradient(135deg, #a855f7 0%, #6b21a8 100%)',
    image: 'https://images.unsplash.com/photo-1507838153414-b4b713384a76?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Kannada'
  },
  {
    id: 'cat-25',
    title: 'Alternative',
    color: '#d97706',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)',
    image: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=600&auto=format&fit=crop&q=80',
    genreTag: 'Alternative'
  }
];
