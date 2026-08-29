'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '@/store/useStore';
import type { LyricLine, LrclibResponse } from '@/types';

// ─── LRC parser ───────────────────────────────────────────────────────────────

function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const lineRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]\s*(.*)/;

  for (const rawLine of raw.split('\n')) {
    const m = rawLine.match(lineRegex);
    if (!m) continue;
    const minutes = parseInt(m[1], 10);
    const seconds = parseInt(m[2], 10);
    const centiseconds = parseInt(m[3].padEnd(3, '0').slice(0, 3), 10);
    const time = minutes * 60 + seconds + centiseconds / 1000;
    const text = m[4].trim();
    if (text) lines.push({ time, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

function findCurrentLine(lines: LyricLine[], progress: number): number {
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= progress) idx = i;
    else break;
  }
  return idx;
}

// ─── Component ────────────────────────────────────────────────────────────────

interface LyricsProps {
  onClose: () => void;
}

export default function Lyrics({ onClose }: LyricsProps) {
  const { currentTrack, progress } = useStore();
  const [lines, setLines] = useState<LyricLine[]>([]);
  const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLParagraphElement | null)[]>([]);

  // Fetch from LRCLIB when track changes — multi-step fallback
  useEffect(() => {
    if (!currentTrack) {
      setLoading(false);
      setError(true);
      return;
    }

    setLoading(true);
    setError(false);
    setLines([]);
    setPlainLyrics(null);

    // Clean title: remove parentheses/brackets so "Song (From Movie)" → "Song"
    const cleanTitle = currentTrack.title
      .replace(/[\(\[\{][^)\]\}]*[\)\]\}]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // First primary artist only
    const cleanArtist = (currentTrack.artist_str || currentTrack.artists[0] || '')
      .split(',')[0]
      .trim();

    // Helper: try a search query and return the best result or null
    const trySearch = async (params: Record<string, string>) => {
      const qs = new URLSearchParams(params);
      const r = await fetch(`https://lrclib.net/api/search?${qs}`);
      if (!r.ok) return null;
      const data: any[] = await r.json();
      return data && data.length > 0 ? data[0] : null;
    };

    const applyMatch = (match: any) => {
      if (match.syncedLyrics) {
        setLines(parseLrc(match.syncedLyrics));
        return true;
      } else if (match.plainLyrics) {
        setPlainLyrics(match.plainLyrics);
        return true;
      }
      return false;
    };

    (async () => {
      try {
        // Step 1: full search (title + artist + album + duration)
        let match = await trySearch({
          track_name: cleanTitle,
          artist_name: cleanArtist,
          album_name: currentTrack.album || '',
          duration: String(currentTrack.duration || 0),
        });
        if (match && applyMatch(match)) return;

        // Step 2: title + artist only
        match = await trySearch({
          track_name: cleanTitle,
          artist_name: cleanArtist,
        });
        if (match && applyMatch(match)) return;

        // Step 3: title only (catches Bollywood transliterations)
        match = await trySearch({ track_name: cleanTitle });
        if (match && applyMatch(match)) return;

        // All steps failed
        setError(true);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [currentTrack?.id]);

  // Auto-scroll to current line
  const currentIdx = lines.length > 0 ? findCurrentLine(lines, progress) : -1;

  useEffect(() => {
    if (currentIdx < 0) return;
    const el = lineRefs.current[currentIdx];
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [currentIdx]);

  return (
    <motion.div
      initial={{ opacity: 0, y: '100%' }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: '100%' }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="fixed inset-0 z-50 flex flex-col glass-heavy"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 pt-12 pb-4 flex-shrink-0">
        <div>
          <p className="text-xs text-text-muted uppercase tracking-widest mb-1">Lyrics</p>
          <h2 className="text-lg font-bold text-text-primary truncate">
            {currentTrack?.title ?? '—'}
          </h2>
          <p className="text-sm text-text-secondary truncate">
            {currentTrack?.artist_str ?? ''}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-2.5 rounded-full glass text-text-secondary hover:text-text-primary transition-colors"
          aria-label="Close lyrics"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>
      </div>

      {/* Body */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto no-scrollbar px-6 pb-32"
      >
        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
              className="w-10 h-10 rounded-full border-2 border-accent-primary border-t-transparent"
            />
            <p className="text-sm text-text-muted">Finding lyrics…</p>
          </div>
        )}

        {/* No lyrics — graceful UI message */}
        {!loading && error && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center h-full gap-4 text-center"
          >
            <div className="w-20 h-20 rounded-2xl bg-bg-elevated flex items-center justify-center text-4xl">
              🎵
            </div>
            <div>
              <h3 className="text-base font-semibold text-text-primary mb-1">
                Lyrics not found
              </h3>
              <p className="text-sm text-text-muted max-w-xs">
                We couldn&apos;t find lyrics for this track in the LRCLIB database.
                <br />
                Sit back and enjoy the music!
              </p>
            </div>
            <button
              onClick={() => {
                setError(false);
                setLoading(true);
                // Re-trigger the effect by resetting — use a tiny state trick
                setTimeout(() => setLoading(false), 200);
              }}
              className="mt-2 px-4 py-2 rounded-xl text-xs font-semibold text-text-muted bg-white/5 hover:bg-white/10 hover:text-text-primary transition-colors"
            >
              ↺ Try again
            </button>
          </motion.div>
        )}

        {/* Synced lyrics */}
        {!loading && lines.length > 0 && (
          <div className="py-16 space-y-5">
            {lines.map((line, i) => {
              const isCurrent = i === currentIdx;
              const isPast = i < currentIdx;
              return (
                <p
                  key={i}
                  ref={(el) => { lineRefs.current[i] = el; }}
                  className={`text-left leading-snug transition-all duration-500 ${
                    isCurrent
                      ? 'text-2xl font-bold text-text-primary glow-text'
                      : isPast
                      ? 'text-lg font-medium text-text-muted/50'
                      : 'text-lg font-medium text-text-muted/70'
                  }`}
                >
                  {line.text}
                </p>
              );
            })}
          </div>
        )}

        {/* Plain (unsynced) lyrics */}
        {!loading && !error && lines.length === 0 && plainLyrics && (
          <div className="py-16">
            <p className="text-xs text-text-muted uppercase tracking-widest mb-6">
              Unsynced lyrics
            </p>
            <pre className="text-text-secondary text-sm font-sans leading-relaxed whitespace-pre-wrap">
              {plainLyrics}
            </pre>
          </div>
        )}
      </div>
    </motion.div>
  );
}
