'use client';

import { motion } from 'framer-motion';
import SafeImage from './SafeImage';
import { useStore } from '@/store/useStore';
import type { Track } from '@/types';

interface TrackCardProps {
  track: Track;
  /** Array of tracks to load into the queue when this card is clicked */
  queueContext?: Track[];
  /** Index within queueContext to start from */
  queueIndex?: number;
}

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function TrackCard({
  track,
  queueContext,
  queueIndex = 0,
}: TrackCardProps) {
  const { currentTrack, isPlaying, isLiked, toggleLike, setQueue, loadTrack } =
    useStore();

  const isActive = currentTrack?.id === track.id;

  const handlePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (queueContext) {
      setQueue(queueContext, queueIndex);
    } else {
      loadTrack(track);
    }
  };

  const handleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleLike(track);
  };

  const liked = isLiked(track.id);

  return (
    <motion.div
      whileHover={{ y: -4, scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      className="group relative flex-shrink-0 w-44 cursor-pointer"
      onClick={handlePlay}
    >
      {/* Album art */}
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-3">
        <SafeImage
          src={track.image}
          alt={track.title}
          width={176}
          height={176}
          className={`w-full h-full object-cover transition-all duration-500 ${
            isActive ? 'scale-105' : 'group-hover:scale-105'
          }`}
        />

        {/* Dark overlay on hover */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-300 rounded-xl" />

        {/* Play button overlay */}
        <motion.button
          initial={{ opacity: 0, scale: 0.7 }}
          whileHover={{ scale: 1.1 }}
          className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          aria-label={`Play ${track.title}`}
        >
          <div className="w-12 h-12 rounded-full bg-accent-primary flex items-center justify-center shadow-glow">
            {isActive && isPlaying ? (
              <svg viewBox="0 0 24 24" fill="white" className="w-5 h-5">
                <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="white" className="w-5 h-5 ml-0.5">
                <path d="M8 5.14v14l11-7-11-7z" />
              </svg>
            )}
          </div>
        </motion.button>

        {/* Active indicator */}
        {isActive && (
          <div className="absolute bottom-2 left-2 flex gap-0.5 items-end h-4">
            {[1, 2, 3].map((i) => (
              <motion.div
                key={i}
                className="w-1 bg-accent-secondary rounded-sm"
                animate={isPlaying ? { height: ['4px', '14px', '6px', '14px', '4px'] } : { height: '4px' }}
                transition={{ duration: 0.8, delay: i * 0.15, repeat: Infinity }}
              />
            ))}
          </div>
        )}

        {/* Like button */}
        <button
          onClick={handleLike}
          className={`absolute top-2 right-2 p-1.5 rounded-full transition-all duration-200 ${
            liked
              ? 'bg-accent-primary/80 opacity-100'
              : 'bg-black/50 opacity-0 group-hover:opacity-100'
          }`}
          aria-label={liked ? 'Unlike' : 'Like'}
        >
          <svg
            viewBox="0 0 24 24"
            fill={liked ? 'white' : 'none'}
            stroke="white"
            strokeWidth="2"
            className="w-3.5 h-3.5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
            />
          </svg>
        </button>
      </div>

      {/* Track info */}
      <div className="px-0.5">
        <p
          className={`text-sm font-semibold truncate leading-tight mb-0.5 transition-colors ${
            isActive ? 'text-accent-secondary' : 'text-text-primary'
          }`}
        >
          {track.title}
        </p>
        <p className="text-xs text-text-muted truncate">
          {track.artist_str || track.artists.join(', ') || 'Unknown Artist'}
        </p>
        {track.duration > 0 && (
          <p className="text-[10px] text-text-muted/60 mt-0.5">
            {formatDuration(track.duration)}
          </p>
        )}
      </div>
    </motion.div>
  );
}
