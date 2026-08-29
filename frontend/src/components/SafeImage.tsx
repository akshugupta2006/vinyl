'use client';

import Image from 'next/image';
import { useState } from 'react';

// Inline SVG data-URI — vinyl record fallback rendered entirely in the browser.
// No external request, no hostname errors, no crashes.
const FALLBACK_SVG = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231a1a2e'/><circle cx='50' cy='50' r='40' fill='%237c3aed' opacity='0.3'/><circle cx='50' cy='50' r='30' fill='%231a1a2e'/><circle cx='50' cy='50' r='15' fill='%237c3aed' opacity='0.5'/><circle cx='50' cy='50' r='5' fill='%23a855f7'/></svg>`;

interface SafeImageProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  /** Bump 150x150 → 500x500 for higher res (default true) */
  upscale?: boolean;
}

/**
 * A crash-safe image component for JioSaavn CDN artwork.
 *
 * Why it exists:
 *  • Next.js <Image> throws if the hostname isn't in next.config.js
 *  • JioSaavn CDN URLs use multiple subdomains and sometimes 404
 *
 * Strategy:
 *  • `unoptimized` bypasses Next.js hostname checks entirely
 *  • `onError` swaps the src to a local SVG fallback — no network request
 */
export default function SafeImage({
  src,
  alt,
  width,
  height,
  className = '',
  upscale = true,
}: SafeImageProps) {
  const processedSrc = upscale
    ? src
        .replace('150x150', '500x500')
        .replace('50x50', '500x500')
        .replace('http://', 'https://')
    : src;

  const [imgSrc, setImgSrc] = useState<string>(processedSrc || FALLBACK_SVG);

  return (
    <Image
      src={imgSrc}
      alt={alt}
      width={width}
      height={height}
      className={className}
      unoptimized
      onError={() => setImgSrc(FALLBACK_SVG)}
    />
  );
}
