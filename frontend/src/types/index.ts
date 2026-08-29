export interface Track {
  id: string;
  title: string;
  subtitle: string;
  artists: string[];
  artist_str: string;
  album: string;
  image: string;
  duration: number;
  year: string;
  language: string;
  has_lyrics: boolean;
  encrypted_media_url?: string;
}

export interface Shelf {
  title: string;
  tracks: Track[];
}

export interface HomeData {
  shelves: Shelf[];
}

export interface SearchResult {
  results: Track[];
  query: string;
  count: number;
}

export interface Suggestion {
  type: 'song' | 'artist';
  id: string;
  title: string;
  subtitle: string;
  image: string;
}

export interface SuggestResult {
  suggestions: Suggestion[];
  query: string;
}

export interface StreamData extends Track {
  stream_url: string;
  proxy_url: string;
}

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LrclibResponse {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  trackName: string;
  artistName: string;
}
