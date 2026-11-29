import { useEffect } from 'react';
import type { ImageLoaderProps } from 'next/image';

/**
 * Image blur placeholder, Cloudinary edge CDN loader, and deduplicated preloading
 * utilities so 50+ high-resolution 4 MB photos render crisply without overloading Next.js.
 */

// Single lightweight static blur placeholder SVG shared across all frames
const shimmerSvg = (w = 64, h = 48) => `
<svg width="${w}" height="${h}" version="1.1" xmlns="http://www.w3.org/2000/svg">
  <rect width="${w}" height="${h}" fill="#072421" />
</svg>`;

const toBase64 = (str: string) =>
  typeof window === 'undefined'
    ? Buffer.from(str).toString('base64')
    : window.btoa(str);

export const SHIMMER_BLUR_DATA_URL = `data:image/svg+xml;base64,${toBase64(shimmerSvg())}`;

const CLOUDINARY_UPLOAD_MARKER = '/image/upload/';

/**
 * Routes `res.cloudinary.com` assets directly through Cloudinary's edge CDN with automatic
 * AVIF/WebP (`f_auto`), crisp requested quality (`q_...`), and DPR/slot width capping (`c_limit,w_...`)
 * so large 4 MB studio masters stream cleanly at exact viewport dimensions without Next proxy overhead.
 */
export function studioImageLoader({ src, width, quality }: ImageLoaderProps): string {
  const safeQuality = Math.min(100, Math.max(75, quality ?? 90));
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) {
    return src;
  }

  if (src.startsWith('https://res.cloudinary.com/') || src.startsWith('http://res.cloudinary.com/')) {
    const markerIndex = src.indexOf(CLOUDINARY_UPLOAD_MARKER);
    if (markerIndex !== -1) {
      const prefix = src.slice(0, markerIndex + CLOUDINARY_UPLOAD_MARKER.length);
      const rest = src.slice(markerIndex + CLOUDINARY_UPLOAD_MARKER.length);
      const firstSegment = rest.split('/')[0] || '';

      // Avoid modifying signed URLs (`/s--...--/`) or paths that already carry explicit transforms
      const isSigned = firstSegment.startsWith('s--');
      const hasExistingTransforms =
        firstSegment.includes(',') ||
        (/^(?:[a-z]{1,3}_)/.test(firstSegment) && !/^v\d+$/.test(firstSegment));

      if (!isSigned && !hasExistingTransforms) {
        const clampedWidth = Math.max(64, Math.min(3840, Math.round(width)));
        return `${prefix}f_auto,q_${safeQuality},c_limit,w_${clampedWidth}/${rest}`;
      }
    }
    return src;
  }

  if (src.startsWith('/_next/image')) {
    return src;
  }

  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${safeQuality}`;
}

export function getOptimizedNextImageUrl(
  src: string,
  width: number = 1080,
  quality: number = 90
): string {
  return studioImageLoader({ src, width, quality });
}

const preloadedImageUrls = new Set<string>();

/**
 * Deduplicated off-thread image cache pre-warm.
 */
export function preloadImage(
  src: string,
  width: number = 1080,
  quality: number = 90
): void {
  if (typeof window === 'undefined' || !src) return;
  const resolved = studioImageLoader({ src, width, quality });
  if (!resolved || preloadedImageUrls.has(resolved)) return;
  preloadedImageUrls.add(resolved);

  try {
    const img = new window.Image();
    img.decoding = 'async';
    img.src = resolved;
  } catch {
    // Ignore preloading errors
  }
}

/**
 * Pre-warms a capped slice of URLs once a container approaches the viewport.
 */
export function usePreloadImagesOnApproach(
  containerRef: React.RefObject<HTMLElement | null>,
  imageUrls: string[],
  rootMargin = '600px 0px',
  targetWidth = 1080
) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el || imageUrls.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          imageUrls.forEach((url) => {
            if (url) preloadImage(url, targetWidth, 90);
          });
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef, imageUrls, rootMargin, targetWidth]);
}
