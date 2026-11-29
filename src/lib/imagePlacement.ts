import type { PortfolioItem } from '@/src/types/studio';
import { normalizeEventCategory } from '@/src/types/studio';

export type ShowcaseSectionSlot =
  | 'auto'
  | 'weddings'
  | 'outdoor'
  | 'ceremonies'
  | 'packages'
  | 'about'
  | 'contact';

export const SHOWCASE_SLOT_OPTIONS: ReadonlyArray<{
  value: ShowcaseSectionSlot;
  label: string;
}> = [
  { value: 'auto', label: 'Auto (Smart Match)' },
  { value: 'weddings', label: 'Weddings Banner' },
  { value: 'outdoor', label: 'Outdoor & Portraits Banner' },
  { value: 'ceremonies', label: 'Ceremonies Banner' },
  { value: 'packages', label: 'Packages Banner' },
  { value: 'about', label: 'Our Story / About Banner' },
  { value: 'contact', label: 'Contact Banner' },
];

const VALID_SHOWCASE_SLOTS = new Set<string>(
  SHOWCASE_SLOT_OPTIONS.map((option) => option.value)
);

export function normalizeShowcaseSlot(raw: unknown): ShowcaseSectionSlot {
  return typeof raw === 'string' && VALID_SHOWCASE_SLOTS.has(raw)
    ? (raw as ShowcaseSectionSlot)
    : 'auto';
}

export interface ImagePlacementFields {
  isHeroFeatured?: boolean;
  isHeroDesktop?: boolean;
  isHeroMobile?: boolean;
  showInStories?: boolean;
  showInShowcase?: boolean;
  showInFilmstrip?: boolean;
  showInAbout?: boolean;
  showcaseSlot?: ShowcaseSectionSlot | string;
}

export interface ResolvedImagePlacement {
  isHeroDesktop: boolean;
  isHeroMobile: boolean;
  isHeroFeatured: boolean;
  showInStories: boolean;
  showInShowcase: boolean;
  showInFilmstrip: boolean;
  showInAbout: boolean;
  showcaseSlot: ShowcaseSectionSlot;
}

/**
 * Resolves section display, banner slot assignment, and per-device Hero flags
 * with full backward compatibility for legacy gallery records.
 */
export function resolveImagePlacement(item: ImagePlacementFields): ResolvedImagePlacement {
  const legacyHero = item.isHeroFeatured === true;
  const isHeroDesktop =
    typeof item.isHeroDesktop === 'boolean' ? item.isHeroDesktop : legacyHero;
  const isHeroMobile =
    typeof item.isHeroMobile === 'boolean' ? item.isHeroMobile : legacyHero;

  return {
    isHeroDesktop,
    isHeroMobile,
    isHeroFeatured: isHeroDesktop || isHeroMobile,
    showInStories: item.showInStories !== false,
    showInShowcase: item.showInShowcase !== false,
    showInFilmstrip: item.showInFilmstrip !== false,
    showInAbout: item.showInAbout === true,
    showcaseSlot: normalizeShowcaseSlot(item.showcaseSlot),
  };
}

/**
 * Picks the single photograph rendered in StudioAboutSection:
 * 1) Explicit `showInAbout === true` from Gallery Manager
 * 2) Explicit `showcaseSlot === 'about'`
 * 3) Suitable upright/ritual portrait from visible live gallery items (`tall` -> ritual `standard` -> first visible)
 */
export function selectAboutSectionPhoto(items: PortfolioItem[]): PortfolioItem | undefined {
  const visible = items.filter((item) => item.isVisible !== false && Boolean(item.imageUrl));
  if (visible.length === 0) return undefined;

  const explicitAbout = visible.find((item) => resolveImagePlacement(item).showInAbout);
  if (explicitAbout) return explicitAbout;

  const bannerAbout = visible.find(
    (item) => resolveImagePlacement(item).showcaseSlot === 'about'
  );
  if (bannerAbout) return bannerAbout;

  const tallPortrait = visible.find((item) => item.aspect === 'tall');
  if (tallPortrait) return tallPortrait;

  const weddingStandard = visible.find(
    (item) =>
      item.aspect !== 'wide' &&
      normalizeEventCategory(item.category) === 'Weddings'
  );
  if (weddingStandard) return weddingStandard;

  return visible.find((item) => item.aspect !== 'wide') || visible[0];
}
