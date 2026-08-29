import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';
import Player from '@/components/Player';
import SwRegistration from '@/components/SwRegistration';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

// ── SEO + PWA metadata ────────────────────────────────────────────────────────

export const metadata: Metadata = {
  title: {
    default: 'Vinyl — Music for Everyone',
    template: '%s · Vinyl',
  },
  description:
    'High-performance, ad-free music streaming. Discover, search, and listen to millions of tracks — no ads, no interruptions.',
  keywords: ['music', 'streaming', 'ad-free', 'offline', 'songs', 'vinyl'],
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Vinyl',
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/icon-192.png' }],
  },
  openGraph: {
    type: 'website',
    title: 'Vinyl — Music for Everyone',
    description: 'Ad-free music streaming. Millions of tracks.',
    siteName: 'Vinyl',
  },
};

export const viewport: Viewport = {
  themeColor: '#7c3aed',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

// ── Root Layout ───────────────────────────────────────────────────────────────

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">
        {/*
          pb-36: leaves space above the Player bar (72px) + Navbar (64px)
          so page content is never hidden beneath them.
        */}
        <main className="pb-36 min-h-screen">{children}</main>

        {/* Persistent player — always on top of content, below Lyrics overlay */}
        <Player />

        {/* Bottom navigation — lowest z-index of fixed elements */}
        <Navbar />

        {/* PWA service worker registration — client-only, renders null */}
        <SwRegistration />
      </body>
    </html>
  );
}
