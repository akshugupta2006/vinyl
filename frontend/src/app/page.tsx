'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { HomeData } from '@/types';
import Shelf from '@/components/Shelf';
import { useStore } from '@/store/useStore';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

// ── Skeleton shelf ────────────────────────────────────────────────────────────

function SkeletonShelf() {
  return (
    <section className="mb-10">
      <div className="px-4 mb-4">
        <div className="skeleton h-5 w-40 rounded" />
      </div>
      <div className="flex gap-4 px-4 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex-shrink-0 w-44">
            <div className="skeleton w-full aspect-square rounded-xl mb-3" />
            <div className="skeleton h-4 w-32 rounded mb-2" />
            <div className="skeleton h-3 w-24 rounded" />
          </div>
        ))}
      </div>
    </section>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DiscoverPage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const history = useStore((state) => state.history);
  const offlineTracks = useStore((state) => state.offlineTracks);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${API_BASE}/home`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<HomeData>;
      })
      .then((d) => setData(d))
      .catch((err) => {
        if (err.name !== 'AbortError') setError(true);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  return (
    <div className="min-h-screen">
      {/* ── Hero header ───────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden px-4 pt-14 pb-10">

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative z-10"
        >
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center text-white font-bold text-xs shadow-glow-sm">
                V
              </div>
              <h1 className="text-xl font-black tracking-tight text-text-primary">
                VINYL <span className="text-[10px] font-medium text-text-muted uppercase tracking-widest ml-1 bg-white/5 px-2 py-0.5 rounded-full border border-white/10">by Akash</span>
              </h1>
            </div>
          </div>
          <p className="text-xs font-semibold text-accent-soft uppercase tracking-widest mb-2">
            Good{' '}
            {new Date().getHours() < 12
              ? 'morning'
              : new Date().getHours() < 17
              ? 'afternoon'
              : 'evening'} 🎵
          </p>
          <h1 className="text-3xl font-extrabold text-text-primary leading-tight">
            Discover
            <br />
            <span className="gradient-text">New Music</span>
          </h1>
        </motion.div>
      </div>

      {/* ── Shelves ───────────────────────────────────────────────────────── */}
      {loading && (
        <>
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonShelf key={i} />
          ))}
        </>
      )}

      {error && !loading && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center justify-center py-24 px-6 text-center"
        >
          <div className="text-5xl mb-4">📡</div>
          <h2 className="text-lg font-semibold text-text-primary mb-2">
            Can&apos;t reach the server
          </h2>
          <p className="text-sm text-text-muted mb-6 max-w-xs">
            Make sure the Vinyl backend is running on{' '}
            <code className="text-accent-soft">{API_BASE}</code>
          </p>
          <button
            onClick={() => {
              setError(false);
              setLoading(true);
              fetch(`${API_BASE}/home`)
                .then((r) => r.json())
                .then((d) => setData(d))
                .catch(() => setError(true))
                .finally(() => setLoading(false));
            }}
            className="px-6 py-2.5 rounded-xl bg-accent-primary text-white text-sm font-semibold hover:bg-accent-secondary transition-colors"
          >
            Retry
          </button>
        </motion.div>
      )}

      {data && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          {(() => {
            const finalShelves = [...data.shelves];
            
            // Insert Offline Songs at index 2
            if (offlineTracks && offlineTracks.length > 0) {
               finalShelves.splice(2, 0, { title: 'Offline Songs (Downloads)', tracks: offlineTracks });
            }

            // Insert Most Listened
            if (history && history.length > 0) {
               finalShelves.splice(2, 0, { title: 'Most Listened Songs', tracks: history.slice(0, 20) });
            }
            
            return finalShelves.map((shelf) => (
              <Shelf key={shelf.title} shelf={shelf} />
            ));
          })()}
          
          <div className="flex justify-center mt-12 mb-6">
            <p className="text-[10px] font-bold text-text-muted tracking-[0.2em] uppercase">
              Vinyl by Akash
            </p>
          </div>
        </motion.div>
      )}
    </div>
  );
}
