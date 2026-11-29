'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useStudio } from '@/src/context/StudioContext';
import { PortfolioItem } from '@/src/types/studio';
import {
  SHIMMER_BLUR_DATA_URL,
  preloadImage,
  studioImageLoader,
  usePreloadImagesOnApproach,
} from '@/src/lib/imageBlur';
import { getResponsiveCropStyle } from '@/src/lib/imageCrop';
import { resolveImagePlacement } from '@/src/lib/imagePlacement';
import { MandalaImagePlaceholder } from '@/src/components/MandalaLoader';
import { usePublicPreferences } from '@/src/context/PublicPreferencesContext';
import { localizePortfolioText, translateCategory } from '@/src/i18n/translations';

const VISIBLE_OFFSETS = [-2, -1, 0, 1, 2] as const;

function buildStackItems(items: PortfolioItem[]): PortfolioItem[] {
  const seen = new Set<string>();
  const valid: PortfolioItem[] = [];

  for (const item of items) {
    if (
      item.isVisible === false ||
      !resolveImagePlacement(item).showInShowcase ||
      !item.imageUrl ||
      seen.has(item.id)
    ) {
      continue;
    }
    seen.add(item.id);
    valid.push(item);
  }

  return valid;
}

function getCircularOffset(index: number, activeIndex: number, total: number): number {
  let diff = index - activeIndex;
  const half = total / 2;
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
}

/**
 * Mobile-first 3D vertical perspective card drum inspired by editorial stack layouts:
 * keeps surrounding text minimal so oversized photographs and emotion take center stage.
 */
export function VisualShowcaseSection() {
  const { portfolio } = useStudio();
  const { locale } = usePublicPreferences();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const items = useMemo(() => buildStackItems(portfolio), [portfolio]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(true);
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeIndex >= items.length && items.length > 0) {
      setActiveIndex(0);
    }
  }, [items.length, activeIndex]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsCompactViewport(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setIsInView(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const preloadUrls = useMemo(() => {
    if (items.length <= 7) return items.map((item) => item.imageUrl);
    const urls: string[] = [];
    for (let offset = -3; offset <= 3; offset += 1) {
      const idx = ((activeIndex + offset) % items.length + items.length) % items.length;
      urls.push(items[idx].imageUrl);
    }
    return urls;
  }, [items, activeIndex]);

  usePreloadImagesOnApproach(sectionRef, preloadUrls.slice(0, 5), '650px 0px', 828);

  useEffect(() => {
    if (!isInView || items.length <= 5) return;
    preloadUrls.forEach((url) => preloadImage(url, 828, 90));
  }, [isInView, items.length, preloadUrls]);

  const stepBy = useCallback(
    (delta: number) => {
      if (items.length <= 1) return;
      setActiveIndex((prev) => (prev + delta + items.length) % items.length);
    },
    [items.length]
  );

  useEffect(() => {
    if (prefersReducedMotion || isPaused || !isInView || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, isPaused, isInView, items.length]);

  if (items.length === 0) {
    return null;
  }

  const activeItem = items[activeIndex] ?? items[0];
  const activeTitle = localizePortfolioText(
    locale,
    activeItem.id,
    'title',
    activeItem.title
  );
  const activeCategory = translateCategory(locale, activeItem.category);
  const indexText = String(activeIndex + 1).padStart(2, '0');
  const totalText = String(items.length).padStart(2, '0');

  // Build visible stacked cards with stable slots around center `0`
  const visibleLayers: Array<{
    item: PortfolioItem;
    idx: number;
    offset: number;
    layerKey: string;
  }> =
    items.length >= 5
      ? items
          .map((item, idx) => ({
            item,
            idx,
            offset: getCircularOffset(idx, activeIndex, items.length),
            layerKey: item.id,
          }))
          .filter((entry) => Math.abs(entry.offset) <= 2)
      : VISIBLE_OFFSETS.filter((offset) => Math.abs(offset) < Math.max(2, items.length)).map(
          (offset) => {
            const idx = ((activeIndex + offset) % items.length + items.length) % items.length;
            return {
              item: items[idx],
              idx,
              offset,
              layerKey: `${items[idx].id}-${offset}`,
            };
          }
        );

  const getLayerTransform = (offset: number) => {
    const abs = Math.abs(offset);
    const yStep1 = isCompactViewport ? 114 : 148;
    const yStep2 = isCompactViewport ? 186 : 240;
    const y =
      offset === 0
        ? 0
        : offset > 0
          ? abs === 1
            ? yStep1
            : yStep2
          : abs === 1
            ? -yStep1
            : -yStep2;

    const scale = abs === 0 ? 1 : abs === 1 ? 0.85 : 0.71;
    const rotateX = offset === 0 ? 0 : offset < 0 ? (abs === 1 ? 24 : 38) : abs === 1 ? -24 : -38;
    const opacity = abs === 0 ? 1 : abs === 1 ? 0.82 : 0.48;
    const zIndex = abs === 0 ? 30 : abs === 1 ? 20 : 10;

    return { y, scale, rotateX, opacity, zIndex };
  };

  return (
    <section
      id="visual-showcase"
      ref={sectionRef}
      aria-label="GK Studios visual moments stack"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative overflow-hidden border-b border-[#C5B378]/18 bg-[#072421] py-12 sm:py-16 lg:py-20 content-auto"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Whisper-quiet top corner markers matching editorial lookbook framing */}
        <div className="mb-6 flex items-start justify-between text-[10px] font-mono tracking-[0.26em] uppercase text-[#E6ECEB]/50 sm:mb-8">
          <div className="space-y-0.5 leading-relaxed">
            <span className="block h-px w-5 bg-[#C5B378]/45 mb-2" />
            <span className="block">RITUALS</span>
            <span className="block">EMOTIONS</span>
            <span className="block">FOREVER</span>
          </div>
          <div className="text-right space-y-0.5 leading-relaxed">
            <span className="block">GK STUDIOS</span>
            <span className="block text-[#D8C78E]/75">{indexText} / {totalText}</span>
            <span className="ml-auto block h-px w-5 bg-[#C5B378]/45 mt-2" />
          </div>
        </div>

        {/* Desktop 3-column editorial rail + center 3D drum; mobile puts stack front & full-width */}
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[220px_minmax(0,1fr)_220px] xl:grid-cols-[260px_minmax(0,1fr)_260px]">
          {/* Left Index & Emotion Label (Clean compact header on mobile above stack, side column on desktop) */}
          <div className="flex items-end justify-between gap-4 lg:block lg:space-y-4">
            <p className="font-sans text-4xl font-light tracking-tight text-[#D8C78E]/85 tabular-nums sm:text-5xl lg:text-6xl leading-none">
              {indexText}
            </p>
            <div className="hidden lg:block h-px w-6 bg-[#C5B378]/45" />
            <div className="min-w-0 text-right lg:text-left">
              <h2 className="font-serif text-lg sm:text-2xl lg:text-[1.7rem] font-semibold uppercase tracking-[0.06em] text-white leading-tight line-clamp-2">
                {activeTitle}
              </h2>
              <p className="mt-1 font-mono text-[10px] tracking-[0.22em] uppercase text-[#E6ECEB]/55 truncate">
                {activeCategory}
              </p>
            </div>
          </div>

          {/* Center 3D Perspective Card Stack — Sized primarily for mobile screens */}
          <div
            className="relative mx-auto flex h-[500px] sm:h-[600px] lg:h-[640px] w-full max-w-[540px] items-center justify-center select-none"
            style={{ perspective: '1150px' }}
            onPointerDown={(e) => {
              swipeStartRef.current = { x: e.clientX, y: e.clientY };
              setIsPaused(true);
            }}
            onPointerUp={(e) => {
              const start = swipeStartRef.current;
              swipeStartRef.current = null;
              if (!start) return;
              const dx = e.clientX - start.x;
              if (Math.abs(dx) > 42) {
                stepBy(dx < 0 ? 1 : -1);
              }
            }}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {visibleLayers.map((entry) => {
                const { item, offset, layerKey } = entry;
                const isCenter = offset === 0;
                const abs = Math.abs(offset);
                const { y, scale, rotateX, opacity, zIndex } = getLayerTransform(offset);
                const isLoaded = Boolean(loadedMap[item.id]);
                const hasFailed = Boolean(failedMap[item.id]);

                return (
                  <motion.button
                    key={layerKey}
                    type="button"
                    aria-label={
                      isCenter
                        ? `${activeTitle} — tap for next photograph`
                        : `View ${item.title}`
                    }
                    initial={{ opacity: 0, y: offset > 0 ? y + 60 : y - 60, scale: scale * 0.9, rotateX }}
                    animate={{ opacity, y, scale, rotateX }}
                    exit={{ opacity: 0, scale: 0.65 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.15 }
                        : { type: 'spring', stiffness: 220, damping: 26, mass: 0.85 }
                    }
                    style={{
                      zIndex,
                      transformOrigin: offset < 0 ? 'bottom center' : offset > 0 ? 'top center' : 'center center',
                      filter:
                        abs === 0
                          ? 'none'
                          : abs === 1
                            ? 'brightness(0.76)'
                            : 'brightness(0.52) blur(0.6px)',
                    }}
                    onClick={() => {
                      if (offset !== 0) {
                        stepBy(offset);
                      } else {
                        stepBy(1);
                      }
                    }}
                    className={`gk-drum-card absolute h-[250px] sm:h-[320px] lg:h-[360px] w-[88vw] max-w-[390px] sm:max-w-[470px] lg:max-w-[500px] overflow-hidden rounded-2xl border bg-[#061E1C] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C78E] ${
                      isCenter
                        ? 'border-[#D8C78E]/45 shadow-[0_28px_70px_rgba(4,16,14,0.75)]'
                        : 'border-[#C5B378]/20 shadow-[0_14px_34px_rgba(4,16,14,0.45)]'
                    }`}
                  >
                    {!hasFailed ? (
                      <>
                        {!isLoaded && <MandalaImagePlaceholder />}
                        <Image
                          loader={studioImageLoader}
                          src={item.imageUrl}
                          alt={item.title || 'GK Studios frame'}
                          fill
                          loading={abs <= 1 ? 'eager' : 'lazy'}
                          decoding="async"
                          sizes="(max-width: 640px) 90vw, 520px"
                          quality={90}
                          placeholder="blur"
                          blurDataURL={SHIMMER_BLUR_DATA_URL}
                          onLoad={() =>
                            setLoadedMap((prev) =>
                              prev[item.id] ? prev : { ...prev, [item.id]: true }
                            )
                          }
                          onError={() =>
                            setFailedMap((prev) =>
                              prev[item.id] ? prev : { ...prev, [item.id]: true }
                            )
                          }
                          style={getResponsiveCropStyle(item)}
                          className={`h-full w-full object-cover gk-responsive-crop transition-opacity duration-500 ${
                            isLoaded ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                      </>
                    ) : (
                      <div className="h-full w-full bg-[#092E2B]" />
                    )}
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>

          {/* Right Vertical Emotion Note + Tactile Thumb Controls */}
          <div className="flex items-center justify-between gap-4 lg:flex-col lg:items-end lg:justify-center lg:gap-8">
            <div className="flex items-center gap-3 lg:border-l lg:border-[#C5B378]/35 lg:pl-4">
              <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-[#E6ECEB]/65 leading-loose">
                <span className="lg:block">MORE </span>
                <span className="lg:block">THAN </span>
                <span className="lg:block">A LOOK</span>
              </p>
            </div>

            {items.length > 1 && (
              <div className="flex items-center gap-2 lg:flex-col">
                <button
                  type="button"
                  onClick={() => {
                    setIsPaused(true);
                    stepBy(-1);
                  }}
                  aria-label="Previous frame in 3D stack"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#C5B378]/35 bg-[#092E2B]/90 text-[#D8C78E] transition-colors hover:border-[#D8C78E] hover:bg-[#134E49] hover:text-white cursor-pointer"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPaused(true);
                    stepBy(1);
                  }}
                  aria-label="Next frame in 3D stack"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#C5B378]/35 bg-[#092E2B]/90 text-[#D8C78E] transition-colors hover:border-[#D8C78E] hover:bg-[#134E49] hover:text-white cursor-pointer"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
