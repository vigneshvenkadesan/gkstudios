'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'motion/react';
import { useStudio } from '@/src/context/StudioContext';
import { PortfolioItem } from '@/src/types/studio';
import { SHIMMER_BLUR_DATA_URL, studioImageLoader, usePreloadImagesOnApproach } from '@/src/lib/imageBlur';
import { getResponsiveCropStyle } from '@/src/lib/imageCrop';
import { resolveImagePlacement } from '@/src/lib/imagePlacement';
import { MandalaImagePlaceholder } from '@/src/components/MandalaLoader';

interface RibbonSplit {
  topTrack: PortfolioItem[];
  bottomTrack: PortfolioItem[];
  uniqueUrls: string[];
}

const MAX_ITEMS_PER_TRACK = 8;

/**
 * Splits visible MongoDB `images` enabled for Cinema Filmstrip into two balanced tracks
 * capped at 8 frames per ribbon (max 16 unique frames) so 50+ gallery items animate smoothly at 60fps.
 */
function buildCinemaRibbons(items: PortfolioItem[]): RibbonSplit {
  const seen = new Set<string>();
  const valid: PortfolioItem[] = [];

  for (const item of items) {
    if (
      item.isVisible === false ||
      !resolveImagePlacement(item).showInFilmstrip ||
      !item.imageUrl ||
      seen.has(item.id)
    ) {
      continue;
    }
    seen.add(item.id);
    valid.push(item);
  }

  if (valid.length === 0) {
    return { topTrack: [], bottomTrack: [], uniqueUrls: [] };
  }

  const nonHero = valid.filter((item) => !item.isHeroFeatured);
  const hero = valid.filter((item) => item.isHeroFeatured);
  const ordered = [...nonHero, ...hero];

  const topTrackRaw: PortfolioItem[] = [];
  const bottomTrackRaw: PortfolioItem[] = [];

  ordered.forEach((item, idx) => {
    if (topTrackRaw.length >= MAX_ITEMS_PER_TRACK && bottomTrackRaw.length >= MAX_ITEMS_PER_TRACK) {
      return;
    }
    if (item.aspect === 'tall' && bottomTrackRaw.length < MAX_ITEMS_PER_TRACK) {
      bottomTrackRaw.push(item);
    } else if (
      topTrackRaw.length < MAX_ITEMS_PER_TRACK &&
      (topTrackRaw.length <= bottomTrackRaw.length || idx % 2 === 0 || bottomTrackRaw.length >= MAX_ITEMS_PER_TRACK)
    ) {
      topTrackRaw.push(item);
    } else if (bottomTrackRaw.length < MAX_ITEMS_PER_TRACK) {
      bottomTrackRaw.push(item);
    }
  });

  const ensureMinItems = (track: PortfolioItem[], fallbackPool: PortfolioItem[]): PortfolioItem[] => {
    const source = track.length > 0 ? track : fallbackPool.slice(0, MAX_ITEMS_PER_TRACK);
    if (source.length === 0) return [];
    const filled = [...source];
    while (filled.length < 4) {
      filled.push(source[filled.length % source.length]);
    }
    return filled;
  };

  const finalTop = ensureMinItems(topTrackRaw, ordered);
  const finalBottom = ensureMinItems(bottomTrackRaw, ordered);
  const activeUrls = Array.from(
    new Set([...finalTop, ...finalBottom].map((item) => item.imageUrl))
  );

  return {
    topTrack: finalTop,
    bottomTrack: finalBottom,
    uniqueUrls: activeUrls,
  };
}

function getRibbonTileWidthClass(item: PortfolioItem, track: 'top' | 'bottom'): string {
  if (item.aspect === 'wide') {
    return track === 'top'
      ? 'w-[84vw] sm:w-[58vw] lg:w-[44vw]'
      : 'w-[80vw] sm:w-[54vw] lg:w-[40vw]';
  }
  if (item.aspect === 'tall') {
    return 'w-[64vw] sm:w-[36vw] lg:w-[24vw]';
  }
  return track === 'top'
    ? 'w-[74vw] sm:w-[44vw] lg:w-[32vw]'
    : 'w-[72vw] sm:w-[42vw] lg:w-[31vw]';
}

function getRibbonSizes(item: PortfolioItem): string {
  if (item.aspect === 'wide') return '(max-width: 640px) 85vw, (max-width: 1024px) 58vw, 45vw';
  if (item.aspect === 'tall') return '(max-width: 640px) 65vw, (max-width: 1024px) 36vw, 25vw';
  return '(max-width: 640px) 75vw, (max-width: 1024px) 44vw, 33vw';
}

interface RibbonTileProps {
  item: PortfolioItem;
  track: 'top' | 'bottom';
  heightClass: string;
  shouldLoadEager: boolean;
  isLoaded: boolean;
  hasFailed: boolean;
  onLoaded: (id: string) => void;
  onFailed: (id: string) => void;
}

function RibbonTile({
  item,
  track,
  heightClass,
  shouldLoadEager,
  isLoaded,
  hasFailed,
  onLoaded,
  onFailed,
}: RibbonTileProps) {
  if (hasFailed) return null;

  return (
    <div
      className={`group/tile relative shrink-0 overflow-hidden bg-[#061E1C] ${getRibbonTileWidthClass(
        item,
        track
      )} ${heightClass}`}
    >
      <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover/tile:scale-[1.035] motion-reduce:group-hover/tile:scale-100">
        {!isLoaded && <MandalaImagePlaceholder />}
        <Image
          loader={studioImageLoader}
          src={item.imageUrl}
          alt={item.title || 'GK Studios frame'}
          fill
          loading={shouldLoadEager ? 'eager' : 'lazy'}
          fetchPriority="low"
          decoding="async"
          sizes={getRibbonSizes(item)}
          quality={90}
          placeholder="blur"
          blurDataURL={SHIMMER_BLUR_DATA_URL}
          onLoad={() => onLoaded(item.id)}
          onError={() => onFailed(item.id)}
          style={getResponsiveCropStyle(item)}
          className={`h-full w-full object-cover gk-responsive-crop transition-opacity duration-700 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#041412]/22 via-transparent to-[#041412]/8"
      />
    </div>
  );
}

/**
 * Dual opposite-direction kinetic photography filmstrip sourced from MongoDB `images` (`showInFilmstrip`).
 * Renders alongside the 3D Stack Showcase to give continuous visual movement with zero text.
 */
export function CinemaFilmstripSection() {
  const { portfolio } = useStudio();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement>(null);
  const [hasApproached, setHasApproached] = useState(false);
  const [isTouchPaused, setIsTouchPaused] = useState(false);
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});

  const { topTrack, bottomTrack, uniqueUrls } = useMemo(
    () => buildCinemaRibbons(portfolio),
    [portfolio]
  );

  const initialApproachUrls = useMemo(() => uniqueUrls.slice(0, 6), [uniqueUrls]);
  usePreloadImagesOnApproach(sectionRef, initialApproachUrls, '700px 0px', 828);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || hasApproached || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasApproached(true);
          observer.disconnect();
        }
      },
      { rootMargin: '800px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasApproached]);

  if (uniqueUrls.length === 0) {
    return null;
  }

  const markLoaded = (id: string) =>
    setLoadedMap((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  const markFailed = (id: string) =>
    setFailedMap((prev) => (prev[id] ? prev : { ...prev, [id]: true }));

  const renderTrack = (
    items: PortfolioItem[],
    trackName: 'top' | 'bottom',
    heightClass: string
  ) => {
    if (items.length === 0) return null;

    if (prefersReducedMotion) {
      return (
        <div className="flex gap-2 overflow-x-auto px-2 pb-1 snap-x sm:gap-3 sm:px-3">
          {items.map((item, idx) => (
            <div key={`${trackName}-static-${item.id}-${idx}`} className="snap-start">
              <RibbonTile
                item={item}
                track={trackName}
                heightClass={heightClass}
                shouldLoadEager={hasApproached}
                isLoaded={Boolean(loadedMap[item.id])}
                hasFailed={Boolean(failedMap[item.id])}
                onLoaded={markLoaded}
                onFailed={markFailed}
              />
            </div>
          ))}
        </div>
      );
    }

    const animationClass =
      trackName === 'top' ? 'gk-ribbon-track-left' : 'gk-ribbon-track-right';

    return (
      <div
        className="gk-ribbon-viewport w-full overflow-hidden"
        onTouchStart={() => setIsTouchPaused(true)}
        onTouchEnd={() => setIsTouchPaused(false)}
        onTouchCancel={() => setIsTouchPaused(false)}
      >
        <div className={`flex ${animationClass} ${isTouchPaused ? 'gk-ribbon-paused' : ''}`}>
          {[0, 1].map((copyIdx) => (
            <div
              key={`${trackName}-copy-${copyIdx}`}
              aria-hidden={copyIdx === 1}
              className="flex shrink-0 gap-2 pr-2 sm:gap-3 sm:pr-3"
            >
              {items.map((item, idx) => (
                <RibbonTile
                  key={`${trackName}-${copyIdx}-${item.id}-${idx}`}
                  item={item}
                  track={trackName}
                  heightClass={heightClass}
                  shouldLoadEager={hasApproached}
                  isLoaded={Boolean(loadedMap[item.id])}
                  hasFailed={Boolean(failedMap[item.id])}
                  onLoaded={markLoaded}
                  onFailed={markFailed}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <section
      id="cinema-filmstrip"
      ref={sectionRef}
      aria-label="GK Studios cinema filmstrip"
      className="w-full overflow-hidden border-b border-[#C5B378]/18 bg-[#051C1A] py-2 sm:py-3 content-auto"
    >
      <div className="flex flex-col gap-2 sm:gap-3">
        {renderTrack(
          topTrack,
          'top',
          'h-[250px] sm:h-[360px] lg:h-[420px] xl:h-[460px]'
        )}
        {renderTrack(
          bottomTrack,
          'bottom',
          'h-[270px] sm:h-[390px] lg:h-[450px] xl:h-[490px]'
        )}
      </div>
    </section>
  );
}
