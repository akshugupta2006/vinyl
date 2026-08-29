'use client';

import { useRef } from 'react';
import { motion } from 'framer-motion';
import TrackCard from './TrackCard';
import type { Shelf } from '@/types';

interface ShelfProps {
  shelf: Shelf;
}

export default function ShelfComponent({ shelf }: ShelfProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollBy = (amount: number) => {
    scrollRef.current?.scrollBy({ left: amount, behavior: 'smooth' });
  };

  if (!shelf.tracks.length) return null;

  return (
    <section className="mb-10">
      {/* Header */}
      <div className="flex items-center justify-between px-4 mb-4">
        <h2 className="text-lg font-bold text-text-primary tracking-tight">
          {shelf.title}
        </h2>
        <div className="flex gap-2">
          <button
            onClick={() => scrollBy(-320)}
            className="p-1.5 rounded-full glass text-text-secondary hover:text-text-primary transition-colors"
            aria-label="Scroll left"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>
          <button
            onClick={() => scrollBy(320)}
            className="p-1.5 rounded-full glass text-text-secondary hover:text-text-primary transition-colors"
            aria-label="Scroll right"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>
      </div>

      {/* Scrollable row */}
      <div
        ref={scrollRef}
        className="flex gap-4 px-4 overflow-x-auto no-scrollbar pb-2"
      >
        {shelf.tracks.map((track, idx) => (
          <motion.div
            key={track.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.04, duration: 0.4 }}
          >
            <TrackCard
              track={track}
              queueContext={shelf.tracks}
              queueIndex={idx}
            />
          </motion.div>
        ))}
      </div>
    </section>
  );
}
