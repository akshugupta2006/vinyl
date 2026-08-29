'use client';

import { useEffect } from 'react';

/**
 * Registers the Vinyl service worker for offline support and PWA capabilities.
 * Must be a Client Component — rendered inside the root layout.
 * Renders nothing to the DOM.
 */
export default function SwRegistration() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        console.log('[Vinyl] Service worker registered — scope:', reg.scope);
      })
      .catch((err) => {
        console.warn('[Vinyl] Service worker registration failed:', err);
      });
  }, []);

  return null;
}
