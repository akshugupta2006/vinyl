'use client';

import {
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '@/store/useStore';
import SafeImage from './SafeImage';
import Lyrics from './Lyrics';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

function formatTime(secs: number): string {
  if (!isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ─────────────────────────────────────────────────────────────────────────────

export default function Player() {
  const {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    volume,
    progress,
    duration,
    streamUrl,
    proxyUrl,
    usingProxy,
    isLoading,
    showLyrics,
    autoplay,
    isLiked,
    toggleLike,
    isOffline,
    saveOffline,
    removeOffline,
    setIsPlaying,
    setProgress,
    setDuration,
    setIsLoading,
    setUsingProxy,
    setShowLyrics,
    toggleAutoplay,
    setVolume,
    playNext,
    playPrev,
    playFromQueue,
    addToQueue,
  } = useStore();

  const audioRef = useRef<HTMLAudioElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [sleepTimerTime, setSleepTimerTime] = useState<number | null>(null);
  const [showSleepPicker, setShowSleepPicker] = useState(false);
  const [customSleepMin, setCustomSleepMin] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);

  const SLEEP_PRESETS = [5, 10, 15, 20, 30, 45, 60, 90];

  const activateSleepTimer = (minutes: number) => {
    setSleepTimerTime(Date.now() + minutes * 60 * 1000);
    setShowSleepPicker(false);
    setCustomSleepMin('');
  };

  const cancelSleepTimer = () => {
    setSleepTimerTime(null);
    setShowSleepPicker(false);
  };

  const getSleepTimerLabel = () => {
    if (!sleepTimerTime) return 'Sleep Timer';
    const mins = Math.ceil((sleepTimerTime - Date.now()) / 60000);
    return `Sleep in ${mins}m`;
  };

  const sleepTimerRemaining = sleepTimerTime
    ? Math.ceil((sleepTimerTime - Date.now()) / 60000)
    : null;

  // Refs to avoid stale closures inside event handlers
  const proxyUrlRef = useRef<string | null>(null);
  const usingProxyRef = useRef(false);
  const isPlayingRef = useRef(false);

  useEffect(() => { proxyUrlRef.current = proxyUrl; }, [proxyUrl]);
  useEffect(() => { usingProxyRef.current = usingProxy; }, [usingProxy]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  // ── Sync audio src when streamUrl changes ──────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !streamUrl) return;

    audio.src = streamUrl;
    setUsingProxy(false);

    audio.load();
    if (isPlayingRef.current) {
      audio.play().catch(() => {});
    }
  }, [streamUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sync play / pause ──────────────────────────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.play().catch((err) => {
        // AutoPlay policy — silently set paused state
        if (err.name === 'NotAllowedError') setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sync volume ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // ── Attach persistent audio event listeners ────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      if (!isSeeking) setProgress(audio.currentTime);
    };
    const onDurationChange = () => setDuration(isFinite(audio.duration) ? audio.duration : 0);
    const onEnded = () => playNext();
    const onWaiting = () => setIsLoading(true);
    const onCanPlay = () => setIsLoading(false);

    // CORS fallback — only fires once per src change
    const onError = () => {
      const proxy = proxyUrlRef.current;
      if (!proxy || usingProxyRef.current) return;

      console.warn('[Vinyl] CDN blocked — switching to proxy stream');
      audio.src = proxy;
      setUsingProxy(true);
      usingProxyRef.current = true;
      audio.load();
      if (isPlayingRef.current) {
        audio.play().catch(() => {});
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sleep Timer ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!sleepTimerTime) return;
    const interval = setInterval(() => {
      if (Date.now() >= sleepTimerTime) {
        setIsPlaying(false);
        setSleepTimerTime(null);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepTimerTime, setIsPlaying]);

  // ── Media Session API (OS Notification Controls) ─────────────────────────
  useEffect(() => {
    if (!currentTrack || !('mediaSession' in navigator)) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist_str || currentTrack.artists?.join(', '),
      album: currentTrack.album || '',
      artwork: [
        { src: currentTrack.image, sizes: '500x500', type: 'image/jpeg' },
      ],
    });

    navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true));
    navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false));
    navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
    navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
    
    // Cleanup is not strictly necessary for metadata, but good practice
    return () => {
      navigator.mediaSession.metadata = null;
    };
  }, [currentTrack, playNext, playPrev, setIsPlaying]);

  // ── Smart Autoplay: fetch radio recommendations when on the final song ──────
  useEffect(() => {
    if (!currentTrack || !autoplay) return;
    // Trigger exactly when we reach the last track in the queue so that
    // new recommendations are ready before the current song ends.
    const remaining = queue.length - queueIndex - 1;
    if (remaining > 0) return;

    fetch(`${API_BASE}/radio/${currentTrack.id}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.tracks) && data.tracks.length > 0) {
          addToQueue(data.tracks);
        }
      })
      .catch(() => {});
  }, [queue.length, queueIndex, currentTrack?.id, autoplay]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Seek ───────────────────────────────────────────────────────────────────
  const handleSeekStart = () => setIsSeeking(true);
  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setProgress(parseFloat(e.target.value));
  };
  // Void commit handler — compatible with onMouseUp / onTouchEnd signatures
  const handleSeekCommit = () => {
    const time = useStore.getState().progress;
    if (audioRef.current) audioRef.current.currentTime = time;
    setIsSeeking(false);
  };

  const handleDownloadClick = async () => {
    if (!currentTrack || isDownloading) return;
    
    // If already offline, remove it
    if (isOffline(currentTrack.id)) {
      removeOffline(currentTrack.id);
      if (typeof caches !== 'undefined') {
        caches.open('vinyl-offline').then(cache => cache.delete(`/offline/${currentTrack.id}`));
      }
      return;
    }

    // Otherwise download it
    setIsDownloading(true);
    try {
      const res = await fetch(`${API_BASE}/proxy/${currentTrack.id}?dl=1`);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      
      if (typeof caches !== 'undefined') {
        const cache = await caches.open('vinyl-offline');
        await cache.put(`/offline/${currentTrack.id}`, new Response(blob, {
          headers: { 'Content-Type': 'audio/mp4' }
        }));
        saveOffline(currentTrack);
      }
    } catch (e) {
      console.error('[Vinyl] Offline download failed', e);
    } finally {
      setIsDownloading(false);
    }
  };

  const liked = currentTrack ? isLiked(currentTrack.id) : false;
  const offline = currentTrack ? isOffline(currentTrack.id) : false;
  const progressPct = duration > 0 ? (progress / duration) * 100 : 0;

  // No track — still render the hidden <audio> element
  if (!currentTrack) {
    return <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />;
  }

  return (
    <>
      {/* Hidden audio element — always present */}
      <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />

      {/* ── Lyrics overlay ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showLyrics && (
          <Lyrics onClose={() => setShowLyrics(false)} />
        )}
      </AnimatePresence>

      {/* ── Expanded view ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {expanded && !showLyrics && (
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed inset-0 z-50 bg-bg-base overflow-y-auto overflow-x-hidden flex flex-col pb-12"
          >
            {/* Top header with collapse button */}
            <div className="sticky top-0 z-10 w-full flex justify-between items-center px-4 py-4 bg-bg-base/90 backdrop-blur-lg border-b border-white/5">
              <button
                onClick={() => setExpanded(false)}
                className="p-2 text-text-muted hover:text-text-primary transition-colors rounded-full bg-white/5 hover:bg-white/10"
                aria-label="Collapse player"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                  <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" />
                </svg>
              </button>
              <span className="text-[10px] font-bold tracking-[0.2em] text-text-muted uppercase">Now Playing</span>
              <div className="w-10"></div>
            </div>

            <div className="px-6 py-6 flex flex-col items-center gap-6">
                    {/* Static square album art — clean, borderless */}
                    <div className="relative w-48 h-48">
                      <div className="w-48 h-48 rounded-2xl overflow-hidden shadow-glow">
                        <SafeImage
                          src={currentTrack.image}
                          alt={currentTrack.title}
                          width={192}
                          height={192}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      {/* Loading spinner */}
                      {isLoading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-2xl">
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                            className="w-8 h-8 rounded-full border-2 border-white/30 border-t-white"
                          />
                        </div>
                      )}
                    </div>

                    {/* Track info */}
                    <div className="w-full text-center">
                      <h3 className="text-xl font-bold text-text-primary truncate mb-1">
                        {currentTrack.title}
                      </h3>
                      <p className="text-sm text-text-secondary truncate">
                        {currentTrack.artist_str || currentTrack.artists.join(', ')}
                      </p>
                      {usingProxy && (
                        <p className="text-[10px] text-accent-soft mt-1">
                          streaming via proxy
                        </p>
                      )}
                    </div>

                    {/* Progress bar */}
                    <div className="w-full">
                      <div className="relative mb-2">
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-accent-primary to-accent-secondary transition-none"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={duration || 100}
                          value={progress}
                          step={0.1}
                          onMouseDown={handleSeekStart}
                          onTouchStart={handleSeekStart}
                          onChange={handleSeekChange}
                          onMouseUp={handleSeekCommit}
                          onTouchEnd={handleSeekCommit}
                          className="absolute inset-0 w-full opacity-0 cursor-pointer h-1.5"
                          aria-label="Seek"
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-text-muted">
                        <span>{formatTime(progress)}</span>
                        <span>{formatTime(duration)}</span>
                      </div>
                    </div>

                    {/* Main Controls Row */}
                    <div className="flex items-center justify-between w-full px-2 mt-2">
                      {/* Smart Autoplay toggle */}
                      <button
                        onClick={toggleAutoplay}
                        className={`p-2 rounded-full transition-all duration-200 ${
                          autoplay
                            ? 'text-accent-secondary bg-accent-primary/15'
                            : 'text-text-muted hover:text-text-secondary'
                        }`}
                        aria-label={autoplay ? 'Disable autoplay' : 'Enable autoplay'}
                        title={autoplay ? 'Smart Autoplay ON' : 'Smart Autoplay OFF'}
                      >
                        {/* Infinity / autoplay icon */}
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                        </svg>
                      </button>

                      {/* Prev */}
                      <button
                        onClick={playPrev}
                        className="p-2 text-text-secondary hover:text-text-primary transition-colors"
                        aria-label="Previous track"
                      >
                        <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7">
                          <path d="M9.195 18.44c1.25.713 2.805-.19 2.805-1.629v-2.34l6.945 3.968c1.25.714 2.805-.19 2.805-1.628V8.688c0-1.44-1.555-2.342-2.805-1.628L12 11.03v-2.34c0-1.44-1.555-2.343-2.805-1.629l-7.108 4.062c-1.26.72-1.26 2.536 0 3.256l7.108 4.061z" />
                        </svg>
                      </button>

                      {/* Play / Pause */}
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        onClick={() => setIsPlaying(!isPlaying)}
                        className="w-16 h-16 rounded-full bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center shadow-glow"
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isLoading ? (
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                            className="w-6 h-6 rounded-full border-2 border-white border-t-transparent"
                          />
                        ) : isPlaying ? (
                          <svg viewBox="0 0 24 24" fill="white" className="w-7 h-7">
                            <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" fill="white" className="w-7 h-7 ml-1">
                            <path d="M8 5.14v14l11-7-11-7z" />
                          </svg>
                        )}
                      </motion.button>

                      {/* Next */}
                      <button
                        onClick={playNext}
                        className="p-2 text-text-secondary hover:text-text-primary transition-colors"
                        aria-label="Next track"
                      >
                        <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7">
                          <path d="M5.055 7.06c-1.25-.714-2.805.189-2.805 1.628v8.123c0 1.44 1.555 2.342 2.805 1.628L12 14.471v2.34c0 1.44 1.555 2.342 2.805 1.628l7.108-4.061c1.26-.72 1.26-2.536 0-3.256L14.805 7.06C13.555 6.346 12 7.25 12 8.688v2.34L5.055 7.06z" />
                        </svg>
                      </button>

                      {/* Like */}
                      <button
                        onClick={() => currentTrack && toggleLike(currentTrack)}
                        className={`p-2 rounded-full transition-all duration-200 ${
                          liked ? 'text-accent-secondary' : 'text-text-muted hover:text-text-secondary'
                        }`}
                        aria-label={liked ? 'Unlike' : 'Like'}
                      >
                        <svg viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
                        </svg>
                      </button>
                    </div>

                    {/* Secondary Controls Row (Download, Sleep, Lyrics) */}
                    <div className="flex items-center justify-between w-full px-4 mt-6">
                      {/* Download */}
                      <button
                        onClick={handleDownloadClick}
                        disabled={isDownloading}
                        className={`p-2 rounded-full transition-all duration-200 flex items-center gap-2 group ${
                          offline ? 'text-accent-primary bg-accent-primary/10' : 'text-text-muted hover:text-accent-soft'
                        } ${isDownloading ? 'opacity-50 cursor-wait' : ''}`}
                        aria-label={offline ? 'Remove from offline' : 'Download song'}
                      >
                        {isDownloading ? (
                           <div className="w-5 h-5 rounded-full border-2 border-accent-soft border-t-accent-primary animate-spin" />
                        ) : (
                          <svg viewBox="0 0 24 24" fill={offline ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" className="w-5 h-5 group-hover:scale-110 transition-transform">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                          </svg>
                        )}
                      </button>

                      {/* Sleep Timer */}
                      <button
                        onClick={() => setShowSleepPicker(true)}
                        className={`p-2 rounded-full transition-all duration-200 relative flex items-center gap-2 group ${
                          sleepTimerTime
                            ? 'text-accent-secondary bg-accent-primary/15'
                            : 'text-text-muted hover:text-text-secondary'
                        }`}
                        aria-label={getSleepTimerLabel()}
                        title={getSleepTimerLabel()}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5 group-hover:scale-110 transition-transform">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                        </svg>
                        {sleepTimerRemaining !== null && (
                          <span className="absolute -top-1 -right-1 bg-bg-surface text-accent-secondary text-[8px] px-1 rounded-full font-bold">
                            {sleepTimerRemaining}m
                          </span>
                        )}
                      </button>

                      {/* Sleep Timer Picker Modal */}
                      <AnimatePresence>
                        {showSleepPicker && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center px-4 pb-8"
                            onClick={() => setShowSleepPicker(false)}
                          >
                            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
                            <motion.div
                              initial={{ y: 60, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={{ y: 60, opacity: 0 }}
                              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                              className="relative w-full max-w-sm glass-heavy rounded-2xl p-5 border border-white/10"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-between mb-4">
                                <h3 className="text-base font-bold text-text-primary">🌙 Sleep Timer</h3>
                                {sleepTimerTime && (
                                  <button
                                    onClick={cancelSleepTimer}
                                    className="text-xs text-red-400 hover:text-red-300 transition-colors px-2 py-1 rounded-lg bg-red-500/10"
                                  >
                                    Cancel timer
                                  </button>
                                )}
                              </div>

                              {sleepTimerTime && (
                                <div className="mb-4 px-3 py-2 rounded-xl bg-accent-primary/10 border border-accent-primary/20 text-center">
                                  <p className="text-xs text-text-muted">Active timer</p>
                                  <p className="text-lg font-bold text-accent-secondary">{sleepTimerRemaining} min remaining</p>
                                </div>
                              )}

                              <p className="text-xs text-text-muted mb-3">Stop music after…</p>
                              <div className="grid grid-cols-4 gap-2 mb-4">
                                {SLEEP_PRESETS.map((min) => (
                                  <button
                                    key={min}
                                    onClick={() => activateSleepTimer(min)}
                                    className={`py-2.5 rounded-xl text-sm font-semibold transition-all ${
                                      sleepTimerRemaining === min
                                        ? 'bg-accent-primary text-white'
                                        : 'bg-white/5 text-text-secondary hover:bg-accent-primary/20 hover:text-accent-secondary'
                                    }`}
                                  >
                                    {min}m
                                  </button>
                                ))}
                              </div>

                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={480}
                                  value={customSleepMin}
                                  onChange={(e) => setCustomSleepMin(e.target.value)}
                                  placeholder="Custom mins"
                                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-primary/60 transition-colors"
                                />
                                <button
                                  onClick={() => {
                                    const val = parseInt(customSleepMin);
                                    if (val > 0 && val <= 480) activateSleepTimer(val);
                                  }}
                                  disabled={!customSleepMin || parseInt(customSleepMin) <= 0}
                                  className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-accent-primary text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-accent-secondary transition-colors"
                                >
                                  Set
                                </button>
                              </div>
                            </motion.div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Lyrics */}
                      <button
                        onClick={() => setShowLyrics(true)}
                        className="p-2 rounded-full text-text-muted hover:text-accent-soft transition-colors flex items-center gap-2 group"
                        aria-label="Show lyrics"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5 group-hover:scale-110 transition-transform">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
                        </svg>
                      </button>
                    </div>

                    {/* Volume */}
                    <div className="flex items-center gap-3 w-full max-w-xs">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-text-muted flex-shrink-0">
                        <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905H6.44l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06z" />
                      </svg>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={volume}
                        onChange={(e) => setVolume(parseFloat(e.target.value))}
                        className="flex-1"
                        aria-label="Volume"
                      />
                      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-text-muted flex-shrink-0">
                        <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905H6.44l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM17.78 9.22a.75.75 0 10-1.06 1.06L18.44 12l-1.72 1.72a.75.75 0 001.06 1.06l1.72-1.72 1.72 1.72a.75.75 0 001.06-1.06L20.56 12l1.72-1.72a.75.75 0 00-1.06-1.06l-1.72 1.72-1.72-1.72z" />
                      </svg>
                    </div>

                    {/* ── Up Next queue ─────────────────────────────────────── */}
                    <div className="w-full">
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-semibold text-text-muted uppercase tracking-widest">
                          Up Next
                        </p>
                        {autoplay && (
                          <span className="text-[10px] text-accent-secondary bg-white/5 px-2 py-0.5 rounded-full">
                            Smart Shuffle
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 max-h-52 overflow-y-auto no-scrollbar">
                        {queue.slice(queueIndex + 1, queueIndex + 7).length > 0 ? (
                          queue.slice(queueIndex + 1, queueIndex + 7).map((track, i) => {
                            const targetIndex = queueIndex + 1 + i;
                            return (
                              <motion.button
                                key={`${track.id}-upnext-${i}`}
                                whileHover={{ x: 3 }}
                                onClick={() => playFromQueue(targetIndex)}
                                className="w-full flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/5 transition-colors text-left group"
                              >
                                <span className="text-[10px] text-text-muted w-4 flex-shrink-0 text-center">
                                  {i + 1}
                                </span>
                                <div className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0 bg-bg-elevated">
                                  <SafeImage
                                    src={track.image}
                                    alt={track.title}
                                    width={36}
                                    height={36}
                                    className="w-full h-full object-cover"
                                    upscale={false}
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium text-text-primary truncate group-hover:text-accent-secondary transition-colors">
                                    {track.title}
                                  </p>
                                  <p className="text-[10px] text-text-muted truncate">
                                    {track.artist_str || track.artists?.join(', ')}
                                  </p>
                                </div>
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  className="w-3.5 h-3.5 text-text-muted opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 5.14v14l11-7-11-7z" />
                                </svg>
                              </motion.button>
                            );
                          })
                        ) : (
                          <div className="flex flex-col items-center py-6 gap-2 text-center">
                            {autoplay ? (
                              <>
                                <motion.div
                                  animate={{ rotate: 360 }}
                                  transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                                  className="w-5 h-5 rounded-full border border-text-muted/30 border-t-text-secondary"
                                />
                                <p className="text-[11px] text-text-muted">Fetching recommendations…</p>
                              </>
                            ) : (
                              <p className="text-[11px] text-text-muted">
                                Enable Smart Autoplay (↺) to load<br />similar track recommendations
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Collapsed mini-player bar ────────────────────────────────────────── */}
      <AnimatePresence>
        {!expanded && !showLyrics && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed left-0 right-0 z-[45] px-2 pointer-events-none"
            style={{ bottom: 'calc(64px + env(safe-area-inset-bottom) + 8px)' }}
          >
            <div className="glass-heavy border border-white/5 rounded-2xl shadow-glass overflow-hidden pointer-events-auto">
              {/* Thin progress line */}
              <div className="h-0.5 bg-white/5">
                <motion.div
                  className="h-full bg-gradient-to-r from-accent-primary to-accent-secondary"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex items-center gap-3 px-4 py-3">
                {/* Art — tap to expand */}
                <button
                  onClick={() => setExpanded((e) => !e)}
                  className="relative w-12 h-12 rounded-xl overflow-hidden flex-shrink-0"
                  aria-label="Expand player"
                >
                  <SafeImage
                    src={currentTrack.image}
                    alt={currentTrack.title}
                    width={48}
                    height={48}
                    className="w-full h-full object-cover"
                  />
                </button>

                {/* Title + artist */}
                <button
                  onClick={() => setExpanded((e) => !e)}
                  className="flex-1 min-w-0 text-left"
                >
                  <p className="text-sm font-semibold text-text-primary truncate leading-tight">
                    {currentTrack.title}
                  </p>
                  <p className="text-xs text-text-muted truncate">
                    {currentTrack.artist_str || currentTrack.artists.join(', ')}
                  </p>
                </button>

                {/* Like */}
                <button
                  onClick={() => toggleLike(currentTrack)}
                  className={`p-2 flex-shrink-0 transition-colors ${
                    liked ? 'text-accent-secondary' : 'text-text-muted'
                  }`}
                  aria-label={liked ? 'Unlike' : 'Like'}
                >
                  <svg viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
                  </svg>
                </button>

                {/* Play / Pause */}
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="w-10 h-10 rounded-full bg-accent-primary flex items-center justify-center flex-shrink-0 shadow-glow-sm"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isLoading ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                      className="w-4 h-4 rounded-full border-2 border-white border-t-transparent"
                    />
                  ) : isPlaying ? (
                    <svg viewBox="0 0 24 24" fill="white" className="w-5 h-5">
                      <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="white" className="w-5 h-5 ml-0.5">
                      <path d="M8 5.14v14l11-7-11-7z" />
                    </svg>
                  )}
                </motion.button>

                {/* Next */}
                <button
                  onClick={playNext}
                  className="p-1.5 text-text-muted hover:text-text-primary transition-colors flex-shrink-0"
                  aria-label="Next track"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path d="M5.055 7.06c-1.25-.714-2.805.189-2.805 1.628v8.123c0 1.44 1.555 2.342 2.805 1.628L12 14.471v2.34c0 1.44 1.555 2.342 2.805 1.628l7.108-4.061c1.26-.72 1.26-2.536 0-3.256L14.805 7.06C13.555 6.346 12 7.25 12 8.688v2.34L5.055 7.06z" />
                  </svg>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
