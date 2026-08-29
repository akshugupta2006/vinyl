'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Track } from '@/types';

// ─── Playlist type ─────────────────────────────────────────────────────────────

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  coverImage?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

// ─── Store shape ──────────────────────────────────────────────────────────────

interface VinylStore {
  // ── Player ────────────────────────────────────────────────────────────────
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  volume: number;
  progress: number;
  duration: number;
  isLoading: boolean;
  streamUrl: string | null;
  proxyUrl: string | null;
  usingProxy: boolean;
  showLyrics: boolean;
  autoplay: boolean;

  // ── Library (persisted) ──────────────────────────────────────────────────
  history: Track[];
  likedIds: string[];
  likedTracks: Track[];
  offlineIds: string[];
  offlineTracks: Track[];

  // ── Playlists (persisted) ────────────────────────────────────────────────
  playlists: Playlist[];

  // ── Player actions ───────────────────────────────────────────────────────
  loadTrack: (track: Track) => Promise<void>;
  playNext: () => void;
  playPrev: () => void;
  playFromQueue: (index: number) => void;
  setQueue: (tracks: Track[], startIndex?: number) => void;
  addToQueue: (tracks: Track[]) => void;
  setIsPlaying: (v: boolean) => void;
  setVolume: (v: number) => void;
  setProgress: (v: number) => void;
  setDuration: (v: number) => void;
  setIsLoading: (v: boolean) => void;
  setStreamUrl: (url: string | null) => void;
  setProxyUrl: (url: string | null) => void;
  setUsingProxy: (v: boolean) => void;
  setShowLyrics: (v: boolean) => void;
  toggleAutoplay: () => void;

  // ── Library actions ──────────────────────────────────────────────────────
  toggleLike: (track: Track) => void;
  isLiked: (id: string) => boolean;
  addToHistory: (track: Track) => void;
  clearHistory: () => void;
  saveOffline: (track: Track) => void;
  removeOffline: (id: string) => void;
  isOffline: (id: string) => boolean;

  // ── Playlist actions ─────────────────────────────────────────────────────
  createPlaylist: (name: string, description?: string) => string;
  deletePlaylist: (id: string) => void;
  renamePlaylist: (id: string, name: string, description?: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  isTrackInPlaylist: (playlistId: string, trackId: string) => boolean;
}

// ─── Store implementation ─────────────────────────────────────────────────────

export const useStore = create<VinylStore>()(
  persist(
    (set, get) => ({
      // Initial state
      currentTrack: null,
      queue: [],
      queueIndex: -1,
      isPlaying: false,
      volume: 0.8,
      progress: 0,
      duration: 0,
      isLoading: false,
      streamUrl: null,
      proxyUrl: null,
      usingProxy: false,
      showLyrics: false,
      autoplay: true,
      history: [],
      likedIds: [],
      likedTracks: [],
      offlineIds: [],
      offlineTracks: [],
      playlists: [],

      // ── loadTrack ──────────────────────────────────────────────────────────
      loadTrack: async (track) => {
        set({
          currentTrack: track,
          isLoading: true,
          streamUrl: null,
          proxyUrl: null,
          usingProxy: false,
          progress: 0,
          duration: 0,
        });

        try {
          // 1. Check Offline Cache
          if (get().isOffline(track.id) && typeof caches !== 'undefined') {
            try {
              const cache = await caches.open('vinyl-offline');
              const cachedRes = await cache.match(`/offline/${track.id}`);
              if (cachedRes) {
                const blob = await cachedRes.blob();
                const blobUrl = URL.createObjectURL(blob);
                set({
                  streamUrl: blobUrl,
                  proxyUrl: blobUrl,
                  isPlaying: true,
                  isLoading: false,
                });
                get().addToHistory(track);
                return;
              }
            } catch (e) {
              console.error('[Vinyl] Failed to load from offline cache:', e);
            }
          }

          // 2. Network Fetch
          const res = await fetch(`${API_BASE}/stream/${track.id}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();

          set({
            streamUrl: data.stream_url ?? null,
            proxyUrl: data.proxy_url ?? null,
            isPlaying: true,
            isLoading: false,
          });

          get().addToHistory(track);
        } catch (err) {
          console.error('[Vinyl] Failed to resolve stream:', err);
          set({ isLoading: false, isPlaying: false });
        }
      },

      // ── Queue navigation ───────────────────────────────────────────────────
      playNext: () => {
        const { queue, queueIndex } = get();
        const nextIndex = queueIndex + 1;
        if (nextIndex < queue.length) {
          set({ queueIndex: nextIndex });
          get().loadTrack(queue[nextIndex]);
        }
      },

      playPrev: () => {
        const { queue, queueIndex } = get();
        const prevIndex = queueIndex - 1;
        if (prevIndex >= 0) {
          set({ queueIndex: prevIndex });
          get().loadTrack(queue[prevIndex]);
        }
      },

      setQueue: (tracks, startIndex = 0) => {
        set({ queue: tracks, queueIndex: startIndex });
        if (tracks[startIndex]) {
          get().loadTrack(tracks[startIndex]);
        }
      },

      playFromQueue: (index) => {
        const { queue } = get();
        if (index >= 0 && index < queue.length) {
          set({ queueIndex: index });
          get().loadTrack(queue[index]);
        }
      },

      addToQueue: (tracks) => {
        set((state) => ({ queue: [...state.queue, ...tracks] }));
      },

      // ── Primitive setters ──────────────────────────────────────────────────
      setIsPlaying: (v) => set({ isPlaying: v }),
      setVolume: (v) => set({ volume: v }),
      setProgress: (v) => set({ progress: v }),
      setDuration: (v) => set({ duration: v }),
      setIsLoading: (v) => set({ isLoading: v }),
      setStreamUrl: (url) => set({ streamUrl: url }),
      setProxyUrl: (url) => set({ proxyUrl: url }),
      setUsingProxy: (v) => set({ usingProxy: v }),
      setShowLyrics: (v) => set({ showLyrics: v }),
      toggleAutoplay: () => set((state) => ({ autoplay: !state.autoplay })),

      // ── Library ────────────────────────────────────────────────────────────
      toggleLike: (track) => {
        set((state) => {
          const already = state.likedIds.includes(track.id);
          if (already) {
            return {
              likedIds: state.likedIds.filter((id) => id !== track.id),
              likedTracks: state.likedTracks.filter((t) => t.id !== track.id),
            };
          }
          return {
            likedIds: [...state.likedIds, track.id],
            likedTracks: [track, ...state.likedTracks],
          };
        });
      },

      isLiked: (id) => get().likedIds.includes(id),

      addToHistory: (track) => {
        set((state) => ({
          history: [
            track,
            ...state.history.filter((t) => t.id !== track.id),
          ].slice(0, 50), // cap at 50 entries
        }));
      },

      clearHistory: () => set({ history: [] }),

      saveOffline: (track) => {
        set((state) => {
          if (state.offlineIds.includes(track.id)) return state;
          return {
            offlineIds: [...state.offlineIds, track.id],
            offlineTracks: [track, ...state.offlineTracks],
          };
        });
      },

      removeOffline: (id) => {
        set((state) => ({
          offlineIds: state.offlineIds.filter((oid) => oid !== id),
          offlineTracks: state.offlineTracks.filter((t) => t.id !== id),
        }));
      },

      isOffline: (id) => get().offlineIds.includes(id),

      // ── Playlists ──────────────────────────────────────────────────────────
      createPlaylist: (name, description) => {
        const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const now = Date.now();
        const playlist: Playlist = {
          id,
          name: name.trim() || 'Untitled Playlist',
          description: description?.trim(),
          tracks: [],
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({ playlists: [playlist, ...state.playlists] }));
        return id;
      },

      deletePlaylist: (id) => {
        set((state) => ({
          playlists: state.playlists.filter((p) => p.id !== id),
        }));
      },

      renamePlaylist: (id, name, description) => {
        set((state) => ({
          playlists: state.playlists.map((p) =>
            p.id === id
              ? { ...p, name: name.trim() || p.name, description: description?.trim(), updatedAt: Date.now() }
              : p
          ),
        }));
      },

      addTrackToPlaylist: (playlistId, track) => {
        set((state) => ({
          playlists: state.playlists.map((p) => {
            if (p.id !== playlistId) return p;
            if (p.tracks.some((t) => t.id === track.id)) return p;
            const updatedTracks = [...p.tracks, track];
            return {
              ...p,
              tracks: updatedTracks,
              coverImage: updatedTracks[0]?.image ?? p.coverImage,
              updatedAt: Date.now(),
            };
          }),
        }));
      },

      removeTrackFromPlaylist: (playlistId, trackId) => {
        set((state) => ({
          playlists: state.playlists.map((p) => {
            if (p.id !== playlistId) return p;
            const updatedTracks = p.tracks.filter((t) => t.id !== trackId);
            return {
              ...p,
              tracks: updatedTracks,
              coverImage: updatedTracks[0]?.image ?? undefined,
              updatedAt: Date.now(),
            };
          }),
        }));
      },

      isTrackInPlaylist: (playlistId, trackId) => {
        const playlist = get().playlists.find((p) => p.id === playlistId);
        return playlist?.tracks.some((t) => t.id === trackId) ?? false;
      },
    }),

    // ── Persistence config ───────────────────────────────────────────────────
    {
      name: 'vinyl-library',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? localStorage : ({} as Storage)
      ),
      // Only persist library data + volume; never persist transient player state
      partialize: (state) => ({
        history: state.history,
        likedIds: state.likedIds,
        likedTracks: state.likedTracks,
        offlineIds: state.offlineIds,
        offlineTracks: state.offlineTracks,
        playlists: state.playlists,
        volume: state.volume,
        autoplay: state.autoplay,
      }),
    }
  )
);
