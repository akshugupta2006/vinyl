'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { Track } from '@/types';
import SearchBar from '@/components/SearchBar';
import TrackCard from '@/components/TrackCard';
import { useStore } from '@/store/useStore';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';
const HISTORY_KEY = 'vinyl-search-history';
const MAX_HISTORY = 8;

function getStoredHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function saveToHistory(query: string) {
  if (typeof window === 'undefined') return;
  const prev = getStoredHistory().filter((q) => q !== query);
  localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify([query, ...prev].slice(0, MAX_HISTORY))
  );
}

// ── Skeleton list ─────────────────────────────────────────────────────────────
function SkeletonList() {
  return (
    <div className="flex flex-col gap-2 px-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-2">
          <div className="skeleton w-14 h-14 rounded-lg flex-shrink-0" />
          <div className="flex-1">
            <div className="skeleton h-4 w-3/4 rounded mb-2" />
            <div className="skeleton h-3 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function SearchPage() {
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const { setQueue } = useStore();

  // Load history on mount (client only)
  useEffect(() => {
    setHistory(getStoredHistory());
  }, []);

  const handleSearch = (q: string) => {
    if (!q.trim()) return;
    setQuery(q);
    setLoading(true);
    setResults([]);
    saveToHistory(q.trim());
    setHistory(getStoredHistory());

    fetch(`${API_BASE}/search?q=${encodeURIComponent(q)}&n=30`)
      .then((r) => r.json())
      .then((data) => setResults(Array.isArray(data.results) ? data.results : []))
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  };

  const removeHistory = (item: string) => {
    const next = history.filter((h) => h !== item);
    setHistory(next);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  };

  const clearAllHistory = () => {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  };

  const noResults = !loading && query && results.length === 0;

  return (
    <div className="min-h-screen pt-12 pb-4">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="px-4 mb-6">
        <h1 className="text-2xl font-extrabold text-text-primary mb-4">Search</h1>
        <SearchBar onSearch={handleSearch} />
      </div>

      {/* ── Search history chips ───────────────────────────────────────────── */}
      <AnimatePresence>
        {!query && history.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="px-4 mb-8"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-text-secondary">Recent searches</h2>
              <button
                onClick={clearAllHistory}
                className="text-xs text-text-muted hover:text-accent-soft transition-colors"
              >
                Clear all
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {history.map((h) => (
                <motion.div
                  key={h}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass text-sm text-text-secondary hover:text-text-primary transition-colors cursor-pointer group"
                >
                  <button
                    onClick={() => handleSearch(h)}
                    className="flex items-center gap-1.5"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-3.5 h-3.5 text-text-muted">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {h}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); removeHistory(h); }}
                    className="ml-0.5 text-text-muted/50 hover:text-text-muted opacity-0 group-hover:opacity-100 transition-all"
                    aria-label={`Remove ${h}`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ── Empty-state prompt ─────────────────────────────────────────────── */}
      {!query && history.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center py-20 px-6 text-center"
        >
          <div className="w-20 h-20 rounded-3xl bg-bg-elevated flex items-center justify-center text-4xl mb-4">
            🔍
          </div>
          <h2 className="text-base font-semibold text-text-primary mb-1">Find your next track</h2>
          <p className="text-sm text-text-muted">Search by song, artist, or album</p>
        </motion.div>
      )}

      {/* ── Loading skeletons ──────────────────────────────────────────────── */}

      {/* ── No results ────────────────────────────────────────────────────── */}
      {noResults && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center py-20 px-6 text-center"
        >
          <div className="text-4xl mb-4">🎵</div>
          <h2 className="text-base font-semibold text-text-primary mb-1">
            No results for &ldquo;{query}&rdquo;
          </h2>
          <p className="text-sm text-text-muted">Try a different spelling or artist name</p>
        </motion.div>
      )}

      {/* ── Loading state ──────────────────────────────────────────────────── */}
      {loading && (
        <motion.div
          key="loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="mt-6"
        >
          <SkeletonList />
        </motion.div>
      )}

      {/* ── Results list ───────────────────────────────────────────────────── */}
      {!loading && results.length > 0 && (
        <motion.div
          key="results"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="mt-6 flex flex-col gap-1 px-3 pb-24"
        >
          {results.map((track) => (
            <button
              key={track.id}
              onClick={() => {
                setQueue([track]);
              }}
              className="flex items-center gap-4 p-2 rounded-xl active:bg-white/5 transition-colors text-left group"
            >
              <img
                src={track.image}
                className="w-14 h-14 rounded-lg object-cover flex-shrink-0 shadow-sm"
                alt=""
                loading="lazy"
              />
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h3 className="text-[15.5px] font-medium text-text-primary truncate">
                  {track.title}
                </h3>
                <p className="text-[13px] text-text-muted truncate mt-0.5">
                  {track.artist_str || track.artists.join(', ')}
                </p>
              </div>
              <div className="p-2 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 text-text-muted">
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path d="M8 5.14v14l11-7-11-7z" />
                </svg>
              </div>
            </button>
          ))}
        </motion.div>
      )}
    </div>
  );
}
