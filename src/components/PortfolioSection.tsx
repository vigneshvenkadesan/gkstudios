'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Camera, ChevronLeft, ChevronRight, Expand, MapPin } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useStudio } from '@/src/context/StudioContext';
import {
  EventCategory,
  normalizeEventCategory,
  PortfolioItem,
} from '@/src/types/studio';
import { MandalaDivider } from '@/src/components/MandalaAccents';
import { Button } from '@/src/components/ui/button';
import { usePublicPreferences } from '@/src/context/PublicPreferencesContext';
import {
  formatLocalizedMonthLabel,
  localizePortfolioText,
  translate,
  translateCategory,
  TranslationKey,
} from '@/src/i18n/translations';
import { useEvents } from '@/src/hooks/useEvents';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import {
  SHIMMER_BLUR_DATA_URL,
  preloadImage,
  studioImageLoader,
  usePreloadImagesOnApproach,
} from '@/src/lib/imageBlur';
import { getResponsiveCropStyle } from '@/src/lib/imageCrop';
import { resolveImagePlacement } from '@/src/lib/imagePlacement';
import { MandalaImagePlaceholder } from '@/src/components/MandalaLoader';
import { ComplementaryHighlightText } from '@/src/components/ComplementaryHighlightText';
import { EventTypeIcon } from '@/src/components/common/EventTypeIcon';

interface PortfolioSectionProps {
  onBookCategory: (category: EventCategory) => void;
  externalCategoryFilter?: EventCategory | { category: EventCategory; key: number } | null;
}

export function PortfolioSection({
  onBookCategory,
  externalCategoryFilter,
}: PortfolioSectionProps) {
  const { portfolio } = useStudio();
  const { activeEvents } = useEvents();
  const { locale } = usePublicPreferences();
  const t = (key: TranslationKey, params?: Record<string, string | number>) =>
    translate(locale, key, params);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(15);
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});

  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!externalCategoryFilter) return;
    const category =
      typeof externalCategoryFilter === 'string'
        ? externalCategoryFilter
        : externalCategoryFilter.category;
    setSelectedCategory(`category:${normalizeEventCategory(category)}`);
    setVisibleLimit(15);
  }, [externalCategoryFilter]);

  const visiblePortfolio = useMemo(
    () =>
      portfolio.filter(
        (item) => item.isVisible && resolveImagePlacement(item).showInStories
      ),
    [portfolio]
  );

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'all') return visiblePortfolio;
    const selectedEvent = activeEvents.find((event) => event.id === selectedCategory);
    const category = selectedEvent
      ? normalizeEventCategory(selectedEvent.category)
      : normalizeEventCategory(selectedCategory.replace(/^category:/, ''));
    const categoryItems = visiblePortfolio.filter((item) =>
      selectedCategory.startsWith('category:')
        ? normalizeEventCategory(item.category) === category
        : item.eventId
        ? item.eventId === selectedCategory
        : normalizeEventCategory(item.category) === category
    );
    return Array.from(new Map(categoryItems.map((item) => [item.id, item])).values());
  }, [visiblePortfolio, selectedCategory, activeEvents]);

  const activeLightboxIndex = lightboxItem
    ? filteredItems.findIndex((i) => i.id === lightboxItem.id)
    : -1;

  const navigateLightbox = useCallback(
    (direction: -1 | 1) => {
      if (filteredItems.length <= 1 || activeLightboxIndex === -1) return;
      const nextIdx =
        (activeLightboxIndex + direction + filteredItems.length) % filteredItems.length;
      setLightboxItem(filteredItems[nextIdx]);
    },
    [filteredItems, activeLightboxIndex]
  );

  useEffect(() => {
    if (!lightboxItem) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateLightbox(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateLightbox(1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxItem, navigateLightbox]);

  const getMasonryAspectClass = (item: PortfolioItem): string => {
    if (item.aspect === 'wide') return 'aspect-[3/2]';
    if (item.aspect === 'tall') return 'aspect-[3/4]';
    return 'aspect-[4/3]';
  };

  const preloadUrls = useMemo(
    () => filteredItems.slice(0, 6).map((i) => i.imageUrl),
    [filteredItems]
  );
  usePreloadImagesOnApproach(sectionRef, preloadUrls, '600px 0px', 828);

  useEffect(() => {
    if (!lightboxItem || filteredItems.length <= 1 || activeLightboxIndex === -1) return;
    const nextItem = filteredItems[(activeLightboxIndex + 1) % filteredItems.length];
    const prevItem =
      filteredItems[(activeLightboxIndex - 1 + filteredItems.length) % filteredItems.length];
    const targetWidth = typeof window !== 'undefined' && window.innerWidth < 768 ? 1080 : 1920;
    if (nextItem?.imageUrl) preloadImage(nextItem.imageUrl, targetWidth, 95);
    if (prevItem?.imageUrl) preloadImage(prevItem.imageUrl, targetWidth, 95);
  }, [lightboxItem, filteredItems, activeLightboxIndex]);

  const displayedItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );
  const remainingCount = Math.max(0, filteredItems.length - displayedItems.length);
  const filterOptions = [
    { id: 'all', name: t('portfolio.all'), category: undefined, count: visiblePortfolio.length },
    ...activeEvents.map((event) => ({
      id: event.id,
      name: event.name,
      category: event.category,
      count: visiblePortfolio.filter((item) =>
        item.eventId
          ? item.eventId === event.id
          : normalizeEventCategory(item.category) === normalizeEventCategory(event.category)
      ).length,
    })),
  ];
  const selectedEvent = activeEvents.find((event) => event.id === selectedCategory);
  const eventById = useMemo(
    () => new Map(activeEvents.map((event) => [event.id, event])),
    [activeEvents]
  );
  const selectedCategoryFallback = selectedCategory.startsWith('category:')
    ? normalizeEventCategory(selectedCategory.replace(/^category:/, ''))
    : null;

  return (
    <section
      id="portfolio"
      ref={sectionRef}
      className="gk-content-120 scroll-mt-16 sm:scroll-mt-[72px] bg-[#092E2B] py-16 sm:py-24 border-b border-[#C5B378]/18 content-auto"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Minimal Editorial Header */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-[0.24em] text-[#D8C78E]">
              {t('portfolio.eyebrow')}
            </p>
            <h2 className="font-serif text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-[-0.015em] text-white leading-[1.06]">
              {t('portfolio.heading')}
            </h2>
            <p className="text-sm sm:text-base text-[#E6ECEB]/78">
              {t('portfolio.subtitle')}
            </p>
          </div>

        </motion.div>

        {/* Compact Category Filter Bar */}
        <div
          role="tablist"
          aria-label={t('portfolio.filterLabel')}
          className="mt-10 flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#C5B378]/15"
        >
          {filterOptions.map((option) => {
            const isActive = selectedCategory === option.id;

            return (
              <button
                key={option.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => {
                  setSelectedCategory(option.id);
                  setVisibleLimit(15);
                }}
                className={`whitespace-nowrap shrink-0 rounded-sm px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C78E] ${
                  isActive
                    ? 'gk-filter-tab-active bg-[#C5B378] text-[#061E1C] font-semibold'
                    : 'gk-filter-tab text-[#E6ECEB]/75 hover:bg-[#0E423E] hover:text-white'
                }`}
              >
                {option.id !== 'all' && (
                  <EventTypeIcon
                    name={option.name}
                    category={option.category}
                    className="mr-1.5 inline-block h-3.5 w-3.5 align-[-2px]"
                  />
                )}
                <span>{option.name}</span>
                {option.count > 0 && (
                  <span
                    className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                      isActive ? 'gk-filter-count-active text-[#061E1C]/75' : 'text-[#D8C78E]/70'
                    }`}
                  >
                    {option.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Asymmetrical Editorial Gallery Grid */}
        {filteredItems.length === 0 ? (
          <div className="mt-12 rounded-sm border border-[#C5B378]/20 bg-[#072421] p-12 text-center">
            <Camera className="mx-auto h-8 w-8 text-[#C5B378]/75" />
            <h3 className="mt-4 font-serif text-2xl font-semibold text-white">
              {t('portfolio.empty', {
                category:
                  selectedCategory === 'all'
                    ? t('portfolio.all')
                    : selectedEvent?.name ||
                      translateCategory(locale, selectedCategoryFallback || 'Weddings'),
              })}
            </h3>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedCategory('all')}
              >
                {t('portfolio.viewAll')}
              </Button>
              {selectedCategory !== 'all' && (
                <Button
                  size="sm"
                  onClick={() =>
                    onBookCategory(
                      selectedEvent?.category
                        ? normalizeEventCategory(selectedEvent.category)
                        : selectedCategoryFallback || 'Weddings'
                    )
                  }
                >
                  {t('portfolio.inquire')}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
          <div
            className={
              displayedItems.length === 1
                ? 'mt-10 mx-auto max-w-3xl'
                : displayedItems.length === 2
                  ? 'mt-10 grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 items-start'
                  : 'mt-10 columns-1 gap-4 sm:gap-5 md:columns-2 lg:columns-3'
            }
          >
            {displayedItems.map((item, idx) => {
              const event = item.eventId ? eventById.get(item.eventId) : undefined;
              const isMasonry = displayedItems.length >= 3;
              return (
              <div
                key={item.id}
                className={`content-auto-card ${
                  isMasonry ? 'mb-4 sm:mb-5 break-inside-avoid' : ''
                }`}
              >
              <motion.button
                type="button"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.55,
                  delay: Math.min((idx % 15) * 0.06, 0.36),
                  ease: [0.16, 1, 0.3, 1],
                }}
                onClick={() => setLightboxItem(item)}
                className={`group relative block w-full overflow-hidden rounded-sm border border-[#C5B378]/18 bg-[#072421] text-left transition-colors duration-300 hover:border-[#D8C78E]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C78E] cursor-pointer ${getMasonryAspectClass(
                  item
                )}`}
              >
                {!failedImages[item.id] ? (
                  <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:group-hover:scale-100">
                    {!loadedImages[item.id] && <MandalaImagePlaceholder />}
                    <Image
                      loader={studioImageLoader}
                      src={item.imageUrl}
                      alt={`${localizePortfolioText(locale, item.id, 'title', item.title)} — ${translateCategory(locale, item.category)} · ${localizePortfolioText(locale, item.id, 'location', item.location)}`}
                      fill
                      loading={idx < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      sizes={
                        displayedItems.length === 1
                          ? '(max-width: 768px) 100vw, 768px'
                          : displayedItems.length === 2
                            ? '(max-width: 768px) 100vw, 50vw'
                            : '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'
                      }
                      quality={90}
                      placeholder="blur"
                      blurDataURL={SHIMMER_BLUR_DATA_URL}
                      onLoad={() =>
                        setLoadedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      style={getResponsiveCropStyle(item)}
                      className={`h-full w-full object-cover gk-responsive-crop transition-opacity duration-500 ${
                        loadedImages[item.id] ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </div>
                ) : (
                  <div className="absolute inset-0 flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0E423E] to-[#061E1C] p-6 text-center">
                    <Camera className="h-8 w-8 text-[#C5B378]" />
                    <span className="font-serif text-base text-white">
                      {localizePortfolioText(locale, item.id, 'title', item.title)}
                    </span>
                  </div>
                )}

                {/* Measured Contrast Scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#051B19]/90 via-[#051B19]/20 to-transparent transition-opacity duration-300 group-hover:from-[#051B19]/95" />

                {/* Subtle Expand Affordance */}
                <div className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-sm border border-white/25 bg-[#061E1C]/75 text-white opacity-0 transition-all duration-200 group-hover:opacity-100">
                  <Expand className="h-4 w-4" />
                </div>

                {/* Short Editorial Caption */}
                <div className="absolute inset-x-0 bottom-0 p-5 transition-transform duration-500 ease-out group-hover:-translate-y-1 motion-reduce:group-hover:translate-y-0 sm:p-6">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#D8C78E] truncate">
                    <EventTypeIcon
                      name={event?.name || item.category}
                      category={event?.category || item.category}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span className="truncate">
                      {event?.name || translateCategory(locale, item.category)} · {localizePortfolioText(locale, item.id, 'location', item.location)}
                    </span>
                  </p>
                  <h3 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-white leading-snug">
                    {localizePortfolioText(locale, item.id, 'title', item.title)}
                  </h3>
                </div>
              </motion.button>
              </div>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisibleLimit((prev) => prev + 15)}
                className="border-[#C5B378]/45 text-[#D8C78E] hover:border-[#D8C78E] hover:text-white"
              >
                Load More Stories ({remainingCount} more)
              </Button>
              {remainingCount > 15 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setVisibleLimit(filteredItems.length)}
                  className="text-xs text-[#E6ECEB]/75 hover:text-white"
                >
                  {t('portfolio.viewAll')} ({filteredItems.length})
                </Button>
              )}
            </div>
          )}
          </>
        )}

        <MandalaDivider className="mt-12" />
      </div>

      {/* Fullscreen Editorial Lightbox Modal */}
      <Dialog open={Boolean(lightboxItem)} onOpenChange={(open) => !open && setLightboxItem(null)}>
        <DialogContent
          closeLabel={t('common.close')}
          className="h-[100dvh] max-h-none w-screen max-w-none gap-0 overflow-hidden rounded-none border-0 bg-[#061E1C] p-0"
        >
          {lightboxItem && (
            <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto]">
              <div className="gk-lightbox-stage relative min-h-0 w-full bg-[#041412]">
                {!failedImages[lightboxItem.id] ? (
                  <Image
                    loader={studioImageLoader}
                    src={lightboxItem.imageUrl}
                    alt={lightboxItem.title}
                    fill
                    priority
                    sizes="100vw"
                    quality={95}
                    placeholder="blur"
                    blurDataURL={SHIMMER_BLUR_DATA_URL}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#C5B378]">
                    <Camera className="h-12 w-12" />
                  </div>
                )}

                {filteredItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigateLightbox(-1)}
                      aria-label={t('portfolio.previous')}
                      className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-sm border border-[#C5B378]/40 bg-[#061E1C]/85 text-white hover:border-[#D8C78E] hover:bg-[#0E423E] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateLightbox(1)}
                      aria-label={t('portfolio.next')}
                      className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-sm border border-[#C5B378]/40 bg-[#061E1C]/85 text-white hover:border-[#D8C78E] hover:bg-[#0E423E] transition-colors cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>

                    <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 rounded-sm bg-[#061E1C]/85 border border-[#C5B378]/25 px-2.5 py-1 font-mono text-xs tabular-nums text-[#D8C78E]">
                      {String(activeLightboxIndex + 1).padStart(2, '0')} /{' '}
                      {String(filteredItems.length).padStart(2, '0')}
                    </div>
                  </>
                )}
              </div>

              <div className="max-h-[34dvh] overflow-y-auto px-5 py-4 sm:px-8 sm:py-5">
                <DialogHeader>
                  <p className="text-xs font-medium text-[#D8C78E]">
                    <EventTypeIcon
                      name={
                        (lightboxItem.eventId && eventById.get(lightboxItem.eventId)?.name) ||
                        lightboxItem.category
                      }
                      category={
                        eventById.get(lightboxItem.eventId || '')?.category ||
                        lightboxItem.category
                      }
                      className="mr-1.5 inline-block h-3.5 w-3.5 align-[-2px]"
                    />
                    {(lightboxItem.eventId && eventById.get(lightboxItem.eventId)?.name) ||
                      translateCategory(locale, lightboxItem.category)}
                    {lightboxItem.dateLabel?.trim()
                      ? ` · ${formatLocalizedMonthLabel(lightboxItem.dateLabel, locale)}`
                      : ''}
                  </p>
                  <DialogTitle className="font-serif text-xl font-semibold text-white sm:text-2xl">
                    {localizePortfolioText(locale, lightboxItem.id, 'title', lightboxItem.title)}
                  </DialogTitle>
                  <DialogDescription className="hidden text-sm leading-relaxed text-[#E6ECEB]/82 pt-1 sm:block">
                    <ComplementaryHighlightText
                      text={localizePortfolioText(
                        locale,
                        lightboxItem.id,
                        'notes',
                        lightboxItem.shootNotes
                      )}
                    />
                  </DialogDescription>
                </DialogHeader>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#C5B378]/18 pt-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#E6ECEB]/75">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#D8C78E]" />
                      {localizePortfolioText(locale, lightboxItem.id, 'location', lightboxItem.location)}
                    </span>
                    {lightboxItem.exif?.trim() && (
                      <span className="font-mono tabular-nums text-[#D8C78E]/90">
                        {lightboxItem.exif}
                      </span>
                    )}
                  </div>

                  <Button
                    size="sm"
                    onClick={() => {
                      const cat = normalizeEventCategory(lightboxItem.category);
                      setLightboxItem(null);
                      onBookCategory(cat);
                    }}
                  >
                    {t('portfolio.bookSimilar')}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
