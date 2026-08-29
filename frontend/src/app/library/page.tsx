'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useStore } from '@/store/useStore';
import type { Playlist } from '@/store/useStore';
import TrackCard from '@/components/TrackCard';
import SafeImage from '@/components/SafeImage';
import type { Track } from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

type LibraryTab = 'history' | 'liked' | 'downloads' | 'playlists';

// ── Downloads hook using Cache API + SW messaging ─────────────────────────────

function useDownloads() {
  const { history } = useStore();

  const cacheTrack = async (track: Track, proxyUrl: string) => {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
      console.warn('[Vinyl] SW not active; cannot cache audio');
      return;
    }
    navigator.serviceWorker.controller.postMessage({
      type: 'CACHE_AUDIO',
      url: proxyUrl,
      cacheKey: `vinyl-audio:${track.id}`,
    });
  };

  const removeDownload = (trackId: string) => {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
    navigator.serviceWorker.controller.postMessage({
      type: 'DELETE_AUDIO',
      cacheKey: `vinyl-audio:${trackId}`,
    });
  };

  return { cacheTrack, removeDownload };
}

// ── Download track row ────────────────────────────────────────────────────────

function DownloadRow({ track }: { track: Track }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const { cacheTrack } = useDownloads();
  const { loadTrack } = useStore();

  const handleDownload = async () => {
    setStatus('loading');
    try {
      const res = await fetch(`${API_BASE}/stream/${track.id}`);
      if (!res.ok) throw new Error('Stream resolve failed');
      const data = await res.json();
      await cacheTrack(track, data.proxy_url);
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="flex items-center gap-3 p-3 rounded-xl glass group">
      <div className="w-12 h-12 rounded-lg overflow-hidden flex-shrink-0">
        <SafeImage src={track.image} alt={track.title} width={48} height={48} className="w-full h-full object-cover" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary truncate">{track.title}</p>
        <p className="text-xs text-text-muted truncate">{track.artist_str || track.artists.join(', ')}</p>
      </div>
      {status === 'done' ? (
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadTrack(track)}
            className="p-1.5 rounded-full bg-accent-primary/20 text-accent-soft"
            aria-label="Play offline"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 ml-0.5">
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
          </button>
          <span className="text-xs text-accent-soft">Cached</span>
        </div>
      ) : (
        <button
          onClick={handleDownload}
          disabled={status === 'loading'}
          className={`p-2 rounded-full transition-all ${
            status === 'loading'
              ? 'text-text-muted'
              : status === 'error'
              ? 'text-red-400'
              : 'text-text-secondary hover:text-accent-soft'
          }`}
          aria-label="Download for offline"
        >
          {status === 'loading' ? (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              className="w-5 h-5 rounded-full border-2 border-accent-primary border-t-transparent"
            />
          ) : status === 'error' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}

// ── Track list row ────────────────────────────────────────────────────────────

function TrackRow({
  track,
  index,
  context,
  onRemove,
}: {
  track: Track;
  index: number;
  context: Track[];
  onRemove?: () => void;
}) {
  const { currentTrack, isPlaying, isLiked, toggleLike, setQueue } = useStore();
  const isActive = currentTrack?.id === track.id;
  const liked = isLiked(track.id);

  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04 }}
      className={`flex items-center gap-3 p-3 rounded-xl group cursor-pointer transition-colors ${
        isActive ? 'bg-accent-primary/10' : 'hover:bg-white/5'
      }`}
      onClick={() => setQueue(context, index)}
    >
      <div className="relative w-12 h-12 rounded-lg overflow-hidden flex-shrink-0">
        <SafeImage src={track.image} alt={track.title} width={48} height={48} className="w-full h-full object-cover" />
        {isActive && (
          <div className="absolute inset-0 bg-accent-primary/30 flex items-center justify-center">
            <div className="flex gap-0.5 items-end h-4">
              {[1, 2, 3].map((i) => (
                <motion.div
                  key={i}
                  className="w-1 bg-white rounded-sm"
                  animate={isPlaying ? { height: ['4px', '14px', '6px', '14px', '4px'] } : { height: '4px' }}
                  transition={{ duration: 0.8, delay: i * 0.15, repeat: Infinity }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium truncate ${isActive ? 'text-accent-secondary' : 'text-text-primary'}`}>
          {track.title}
        </p>
        <p className="text-xs text-text-muted truncate">{track.artist_str || track.artists.join(', ')}</p>
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
        <button
          onClick={(e) => { e.stopPropagation(); toggleLike(track); }}
          className={`p-1.5 transition-all ${liked ? 'opacity-100 text-accent-secondary' : 'text-text-muted'}`}
          aria-label={liked ? 'Unlike' : 'Like'}
        >
          <svg viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
          </svg>
        </button>
        {onRemove && (
          <button
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
            className="p-1.5 text-text-muted hover:text-red-400 transition-colors"
            aria-label="Remove from playlist"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyState({ emoji, title, subtitle }: { emoji: string; title: string; subtitle: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center py-20 px-6 text-center"
    >
      <div className="w-20 h-20 rounded-3xl bg-bg-elevated flex items-center justify-center text-4xl mb-4">
        {emoji}
      </div>
      <h2 className="text-base font-semibold text-text-primary mb-1">{title}</h2>
      <p className="text-sm text-text-muted max-w-xs">{subtitle}</p>
    </motion.div>
  );
}

// ── Create / Rename playlist modal ────────────────────────────────────────────

function PlaylistModal({
  mode,
  initial,
  onConfirm,
  onClose,
}: {
  mode: 'create' | 'rename';
  initial?: { name: string; description?: string };
  onConfirm: (name: string, description: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [desc, setDesc] = useState(initial?.description ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) onConfirm(name.trim(), desc.trim());
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pb-8"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="relative w-full max-w-sm glass-heavy rounded-2xl p-6 border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-text-primary mb-5">
          {mode === 'create' ? '✨ New Playlist' : '✏️ Rename Playlist'}
        </h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-text-muted mb-1.5 block font-medium">Playlist Name</label>
            <input
              ref={inputRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Awesome Mix"
              maxLength={60}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-primary/60 transition-colors"
            />
          </div>
          <div>
            <label className="text-xs text-text-muted mb-1.5 block font-medium">Description (optional)</label>
            <input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="A short description..."
              maxLength={120}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-primary/60 transition-colors"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl text-sm font-semibold text-text-muted bg-white/5 hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex-1 py-3 rounded-xl text-sm font-semibold text-white bg-accent-primary hover:bg-accent-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {mode === 'create' ? 'Create' : 'Save'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Playlist card ─────────────────────────────────────────────────────────────

function PlaylistCard({
  playlist,
  onOpen,
  onRename,
  onDelete,
}: {
  playlist: Playlist;
  onOpen: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative glass rounded-2xl overflow-hidden cursor-pointer group"
    >
      {/* Cover art */}
      <div
        className="relative w-full aspect-square bg-bg-elevated overflow-hidden"
        onClick={onOpen}
      >
        {playlist.coverImage ? (
          <SafeImage
            src={playlist.coverImage}
            alt={playlist.name}
            width={200}
            height={200}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-14 h-14 text-text-muted">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" />
            </svg>
          </div>
        )}
        {/* Play overlay */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-accent-primary flex items-center justify-center shadow-lg">
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-white ml-0.5">
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
          </div>
        </div>
      </div>

      {/* Info row */}
      <div className="flex items-start justify-between gap-2 px-3 py-2.5" onClick={onOpen}>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-primary truncate">{playlist.name}</p>
          <p className="text-xs text-text-muted mt-0.5">{playlist.tracks.length} song{playlist.tracks.length !== 1 ? 's' : ''}</p>
        </div>
      </div>

      {/* ⋯ menu button */}
      <button
        onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-text-secondary hover:text-text-primary opacity-0 group-hover:opacity-100 transition-all"
        aria-label="Playlist options"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
          <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>

      {/* Dropdown menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -8 }}
            className="absolute top-10 right-2 z-20 glass-heavy rounded-xl overflow-hidden border border-white/10 min-w-[140px]"
          >
            <button
              onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onRename(); }}
              className="w-full px-4 py-2.5 text-left text-sm text-text-primary hover:bg-white/10 transition-colors flex items-center gap-2"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125" /></svg>
              Rename
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onDelete(); }}
              className="w-full px-4 py-2.5 text-left text-sm text-red-400 hover:bg-red-500/10 transition-colors flex items-center gap-2"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
              Delete
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Playlist detail view ──────────────────────────────────────────────────────

function PlaylistDetail({
  playlist,
  onBack,
}: {
  playlist: Playlist;
  onBack: () => void;
}) {
  const { setQueue, removeTrackFromPlaylist } = useStore();

  return (
    <motion.div
      key="playlist-detail"
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.22 }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 mb-4">
        <button
          onClick={onBack}
          className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center transition-colors text-text-secondary hover:text-text-primary flex-shrink-0"
          aria-label="Back to playlists"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold text-text-primary truncate">{playlist.name}</h2>
          {playlist.description && (
            <p className="text-xs text-text-muted truncate">{playlist.description}</p>
          )}
        </div>
        {playlist.tracks.length > 0 && (
          <button
            onClick={() => setQueue(playlist.tracks, 0)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent-primary text-white text-xs font-semibold hover:bg-accent-secondary transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 ml-0.5">
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
            Play all
          </button>
        )}
      </div>

      {/* Track list */}
      {playlist.tracks.length === 0 ? (
        <EmptyState
          emoji="🎶"
          title="No tracks yet"
          subtitle="Add songs from search or your history using the ⋯ menu on each track"
        />
      ) : (
        <div className="px-4 space-y-1">
          <p className="text-xs text-text-muted mb-3">{playlist.tracks.length} song{playlist.tracks.length !== 1 ? 's' : ''}</p>
          {playlist.tracks.map((track, i) => (
            <TrackRow
              key={track.id}
              track={track}
              index={i}
              context={playlist.tracks}
              onRemove={() => removeTrackFromPlaylist(playlist.id, track.id)}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}

// ── Playlists tab ─────────────────────────────────────────────────────────────

function PlaylistsTab() {
  const { playlists, createPlaylist, deletePlaylist, renamePlaylist } = useStore();
  const [modal, setModal] = useState<null | 'create' | { id: string; name: string; description?: string }>(null);
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);

  const openPlaylist = playlists.find((p) => p.id === openPlaylistId);

  if (openPlaylist) {
    return (
      <PlaylistDetail
        playlist={openPlaylist}
        onBack={() => setOpenPlaylistId(null)}
      />
    );
  }

  return (
    <motion.div
      key="playlists-list"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
      className="px-4"
    >
      {/* Create button */}
      <div className="flex items-center justify-between mb-5">
        <p className="text-xs text-text-muted">{playlists.length} playlist{playlists.length !== 1 ? 's' : ''}</p>
        <button
          id="create-playlist-btn"
          onClick={() => setModal('create')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-primary/15 border border-accent-primary/30 text-accent-secondary text-xs font-semibold hover:bg-accent-primary/25 transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-3.5 h-3.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          New Playlist
        </button>
      </div>

      {playlists.length === 0 ? (
        <EmptyState
          emoji="🎼"
          title="No playlists yet"
          subtitle="Create your first playlist to organize your favourite songs"
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {playlists.map((pl) => (
            <PlaylistCard
              key={pl.id}
              playlist={pl}
              onOpen={() => setOpenPlaylistId(pl.id)}
              onRename={() => setModal({ id: pl.id, name: pl.name, description: pl.description })}
              onDelete={() => deletePlaylist(pl.id)}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {modal === 'create' && (
          <PlaylistModal
            mode="create"
            onConfirm={(name, desc) => { createPlaylist(name, desc); setModal(null); }}
            onClose={() => setModal(null)}
          />
        )}
        {modal && typeof modal === 'object' && (
          <PlaylistModal
            mode="rename"
            initial={{ name: modal.name, description: modal.description }}
            onConfirm={(name, desc) => { renamePlaylist(modal.id, name, desc); setModal(null); }}
            onClose={() => setModal(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

const TABS: { id: LibraryTab; label: string; emoji: string }[] = [
  { id: 'history', label: 'History', emoji: '🕐' },
  { id: 'liked', label: 'Liked', emoji: '♥' },
  { id: 'playlists', label: 'Playlists', emoji: '🎼' },
  { id: 'downloads', label: 'Downloads', emoji: '⬇' },
];

export default function LibraryPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<LibraryTab>('history');
  const { history, likedTracks, clearHistory } = useStore();

  return (
    <div className="min-h-screen pt-12">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 mb-6">
        <Link
          id="library-back-btn"
          href="/"
          className="w-9 h-9 rounded-full flex items-center justify-center transition-all text-text-secondary hover:text-text-primary flex-shrink-0"
          style={{ background: 'rgba(255,255,255,0.09)' }}
          aria-label="Go back to Discover"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </Link>
        <h1 className="text-2xl font-extrabold text-text-primary">Your Library</h1>
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────────── */}
      <div className="flex gap-2 px-4 mb-6 overflow-x-auto no-scrollbar">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`library-tab-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`relative px-4 py-2 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? 'text-text-primary'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            {activeTab === tab.id && (
              <motion.div
                layoutId="library-tab-bg"
                className="absolute inset-0 rounded-xl bg-accent-primary/20 border border-accent-primary/30"
              />
            )}
            <span className="relative z-10">
              {tab.emoji} {tab.label}
            </span>
          </button>
        ))}
      </div>

      {/* ── Tab content ───────────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {/* ── History ──────────────────────────────────────────────────────── */}
        {activeTab === 'history' && (
          <motion.div
            key="history"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="px-4"
          >
            {history.length === 0 ? (
              <EmptyState
                emoji="🎵"
                title="No listening history yet"
                subtitle="Start playing tracks and they'll appear here"
              />
            ) : (
              <>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-xs text-text-muted">{history.length} tracks</p>
                  <button
                    onClick={clearHistory}
                    className="text-xs text-text-muted hover:text-red-400 transition-colors"
                  >
                    Clear history
                  </button>
                </div>
                <div className="space-y-1">
                  {history.map((track, i) => (
                    <TrackRow key={`${track.id}-${i}`} track={track} index={i} context={history} />
                  ))}
                </div>
              </>
            )}
          </motion.div>
        )}

        {/* ── Liked ────────────────────────────────────────────────────────── */}
        {activeTab === 'liked' && (
          <motion.div
            key="liked"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="px-4"
          >
            {likedTracks.length === 0 ? (
              <EmptyState
                emoji="♥"
                title="No liked songs yet"
                subtitle="Tap the heart icon on any track to save it here"
              />
            ) : (
              <>
                <p className="text-xs text-text-muted mb-4">{likedTracks.length} songs</p>
                <div className="space-y-1">
                  {likedTracks.map((track, i) => (
                    <TrackRow key={track.id} track={track} index={i} context={likedTracks} />
                  ))}
                </div>
              </>
            )}
          </motion.div>
        )}

        {/* ── Playlists ─────────────────────────────────────────────────────── */}
        {activeTab === 'playlists' && <PlaylistsTab key="playlists" />}

        {/* ── Downloads ────────────────────────────────────────────────────── */}
        {activeTab === 'downloads' && (
          <motion.div
            key="downloads"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="px-4"
          >
            {history.length === 0 ? (
              <EmptyState
                emoji="⬇"
                title="No downloads yet"
                subtitle="Download tracks from your history for offline listening"
              />
            ) : (
              <>
                <p className="text-xs text-text-muted mb-2">
                  Select tracks to cache for offline listening via the service worker.
                </p>
                <div className="space-y-2 mt-4">
                  {history.map((track) => (
                    <DownloadRow key={track.id} track={track} />
                  ))}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
