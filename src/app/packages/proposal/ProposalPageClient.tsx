'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Share2,
  Check,
  Plus,
  Minus,
  Sparkles,
  Camera,
  BookOpen,
  Film,
  Calendar,
  MapPin,
  User,
  Phone,
  MessageCircle,
  Send,
  Loader2,
  CheckCircle2,
  Star,
  ShieldCheck,
  Crown,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  HelpCircle,
  Eye,
  X,
  Clock,
  HardDriveDownload,
  Zap,
  RotateCcw,
  Sliders,
  SunMedium,
  CalendarDays,
  Home,
  Users,
  Heart,
  Baby,
  Flame,
  Monitor,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { useStudio } from '@/src/context/StudioContext';
import { useEvents } from '@/src/hooks/useEvents';
import {
  BookingServiceOption,
  BookingProposalUpdate,
  CUSTOM_PACKAGE_ID,
  DurationTier,
  EventCategory,
  OptedServiceSnapshot,
  PackageDeliverables,
  PackageIncludedFeatures,
  PackageSnapshot,
  ProposalBookingView,
  StudioPackage,
  StudioService,
} from '@/src/types/studio';
import {
  calculateCustomizedEventPrice,
  calculatePackageBasePrice,
  DEFAULT_STUDIO_SERVICES,
  formatServiceLineItem,
  getPackageFeatureServiceSlugs,
  getPackageIncludedFeatures,
  getDynamicPackageDisplaySections,
  resolveServicePrice,
  sanitizePackageDeliverables,
} from '@/src/lib/pricing';
import { CAMERA_TEAM_GUIDES, CameraTeamMemberGuide } from '@/src/config/cameraGuide';
import { CameraDemoShowcaseSection } from '@/src/components/packages/CameraDemoShowcaseSection';
import {
  buildWhatsAppUrl,
  formatINR,
  removeAlbumPhotoSelectionNote,
  toISODate,
} from '@/src/lib/utils';
import { STUDIO_INFO } from '@/src/data/initialStudioData';
import { Button } from '@/src/components/ui/button';
import { PackageCardSkeleton } from '@/src/components/ui/skeleton';
import { TermsAndConditionsModal } from '@/src/components/TermsAndConditionsModal';
import {
  GUEST_SCALES,
  isOutdoorShootEvent,
  SHOOT_SETTING_OPTIONS,
  SessionPlan,
  GuestScale,
  ShootSetting,
} from '@/src/components/packages/FastIntakeWizard';

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  wedding: <Heart className="h-4 w-4" />,
  'baby-kids': <Baby className="h-4 w-4" />,
  outdoor: <Sparkles className="h-4 w-4" />,
  'family-milestones': <Flame className="h-4 w-4" />,
};

function matchesCategory(eventCategory?: string, groupId?: string): boolean {
  if (!eventCategory || !groupId) return false;
  const evCat = eventCategory.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  const grp = groupId.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  if (evCat === grp) return true;
  if (grp.includes('wedding') && evCat.includes('wedding')) return true;
  if ((grp.includes('baby') || grp.includes('maternity')) && (evCat.includes('baby') || evCat.includes('maternity'))) return true;
  if ((grp.includes('birthday') || grp.includes('kid')) && (evCat.includes('birthday') || evCat.includes('kid'))) return true;
  if ((grp.includes('family') || grp.includes('traditional')) && (evCat.includes('family') || evCat.includes('traditional'))) return true;
  if ((grp.includes('corporate') || grp.includes('business')) && (evCat.includes('corporate') || evCat.includes('business'))) return true;
  return false;
}

function parseTimeInput(value?: string): string {
  const time = value?.trim() || '';
  const twentyFourHour = time.match(/^([01]\d|2[0-3]):([0-5]\d)/);
  if (twentyFourHour) return `${twentyFourHour[1]}:${twentyFourHour[2]}`;

  const twelveHour = time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!twelveHour) return '';
  let hour = Number(twelveHour[1]);
  if (twelveHour[3].toUpperCase() === 'PM' && hour < 12) hour += 12;
  if (twelveHour[3].toUpperCase() === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${twelveHour[2]}`;
}

interface FeatureMeta {
  key: keyof PackageIncludedFeatures;
  label: string;
  defaultDeduction: number;
  description: string;
  downgradeLabel: string;
}

const BASE_FEATURE_DEFINITIONS: Record<string, FeatureMeta> = {
  traditionalPhoto: {
    key: 'traditionalPhoto',
    label: 'Traditional Photography',
    defaultDeduction: -5000,
    description: 'Stage group photos, sacred rituals & complete attendance archive.',
    downgradeLabel: 'Opt-out of Traditional Photo',
  },
  traditionalVideo: {
    key: 'traditionalVideo',
    label: 'Traditional Video (Full Ceremony)',
    defaultDeduction: -6000,
    description: 'Full-length Full HD recording of all rituals, mantras & speeches.',
    downgradeLabel: 'Opt-out of Traditional Video',
  },
  candidPhoto: {
    key: 'candidPhoto',
    label: 'Candid Photography',
    defaultDeduction: -8000,
    description: 'Unposed emotions, magazine portraits & soft background blur.',
    downgradeLabel: 'Opt-out of Candid Photo',
  },
  candidVideo: {
    key: 'candidVideo',
    label: 'Candid Cinematography & Reels',
    defaultDeduction: -10000,
    description: '3–5 min emotional highlight movie on gimbal + 60s Instagram reels.',
    downgradeLabel: 'Opt-out of Candid Cinema',
  },
  printedAlbum: {
    key: 'printedAlbum',
    label: 'Photo Album',
    defaultDeduction: -4000,
    description: '',
    downgradeLabel: 'Digital-Only (Remove Printed Album)',
  },
  drone: {
    key: 'drone',
    label: 'Drone Aerial Coverage',
    defaultDeduction: -8000,
    description: '4K aerial flyovers of venue, grand entries & crowd scale.',
    downgradeLabel: 'Opt-out of Drone Aerial',
  },
  ledWall: {
    key: 'ledWall',
    label: 'Live LED Wall Screen',
    defaultDeduction: -10000,
    description: 'Live stage broadcast across the hall for all guests.',
    downgradeLabel: 'Opt-out of Live LED Wall',
  },
  outdoorShoot: {
    key: 'outdoorShoot',
    label: 'Outdoor Couple Shoot',
    defaultDeduction: -5000,
    description: 'Pre/post celebration couple portrait session.',
    downgradeLabel: 'Opt-out of Outdoor Shoot',
  },
};

const FEATURE_SERVICE_SLUGS: Record<keyof PackageIncludedFeatures, string[]> = {
  traditionalPhoto: ['traditional-camera'],
  traditionalVideo: ['traditional-video'],
  candidPhoto: ['candid-photography', 'candid-photography-standard'],
  candidVideo: ['candid-cinematography'],
  printedAlbum: [
    'photo-album',
    'photo-album-8x12',
    'photo-album-10x30',
    'photo-album-16x24',
    'photo-album-12x36',
    'photo-album-18x24',
    'photo-album-18x24-combo-box',
  ],
  drone: ['drone-aerial-coverage'],
  ledWall: ['led-wall', 'led-tv'],
  outdoorShoot: ['outdoor-shoot'],
};

function resolveProposalServiceSlug(
  serviceSlug: string,
  services: StudioService[]
): string {
  if (
    serviceSlug === 'candid-photography-standard' &&
    services.some((service) => service.slug === 'candid-photography')
  ) {
    return 'candid-photography';
  }
  return serviceSlug;
}

function parseDeliverables(
  deliverables: PackageDeliverables | string[] | undefined | null
): { category: string; text: string }[] {
  if (!deliverables) return [];

  if (Array.isArray(deliverables)) {
    return deliverables.map((item) => {
      if (item.includes(':')) {
        const [cat, ...rest] = item.split(':');
        return { category: cat.trim(), text: rest.join(':').trim() };
      }
      return { category: 'Inclusions', text: item };
    });
  }

  if (typeof deliverables === 'object') {
    return Object.entries(deliverables)
      .filter(([_, val]) => Boolean(val && typeof val === 'string' && val.trim()))
      .map(([cat, val]) => ({ category: cat, text: String(val).trim() }));
  }

  return [];
}

export function ProposalPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    packages,
    services: catalogServices,
    submitBooking,
    refreshStudio,
    isLoading,
  } = useStudio();
  const services = useMemo(() => {
    const proposalFallbackSlugs = new Set(['candid-photography', 'led-wall']);
    const missingProposalServices = DEFAULT_STUDIO_SERVICES.filter(
      (service) =>
        proposalFallbackSlugs.has(service.slug) &&
        !catalogServices.some((catalogService) => catalogService.slug === service.slug)
    );
    return missingProposalServices.length > 0
      ? [...catalogServices, ...missingProposalServices]
      : catalogServices;
  }, [catalogServices]);
  const { activeEvents } = useEvents();

  // URL Query Params detection for Fallback / Standalone mode
  const rawEventParam = searchParams.get('event');
  const rawPlanParam = searchParams.get('plan');
  const rawGuestsParam = searchParams.get('guests');
  const rawTierParam = searchParams.get('tier');
  const rawPackageParam = searchParams.get('package');
  const rawInquiryParam = searchParams.get('inquiry');
  const rawProposalToken = searchParams.get('proposal');
  const isAdminProposalMode = searchParams.get('admin') === '1';
  const rawCustomPlanParam = searchParams.get('custom');
  const rawShootSettingParam = searchParams.get('shootSetting');
  const initialShootSetting =
    rawCustomPlanParam === '1'
      ? null
      : (SHOOT_SETTING_OPTIONS.find((option) => option.id === rawShootSettingParam)?.id ?? null);
  const hasQueryParams = Boolean(
    rawEventParam || rawPlanParam || rawPackageParam || rawProposalToken || rawCustomPlanParam === '1'
  );

  const parsePlanParam = (param: string | null): SessionPlan => {
    if (param === 'single-3h' || param === 'single-4h' || param === 'single') return 'half';
    if (param === 'full') return 'full';
    return 'half';
  };

  // Active intake states
  const [activeEventId, setActiveEventId] = useState<string>(rawEventParam || 'wedding');
  const [activePlan, setActivePlan] = useState<SessionPlan>(parsePlanParam(rawPlanParam));
  const [activeGuests, setActiveGuests] = useState<GuestScale>(
    (rawGuestsParam as GuestScale) || 'classic'
  );
  const [isCustomPlan, setIsCustomPlan] = useState(
    rawCustomPlanParam === '1' || rawPackageParam === CUSTOM_PACKAGE_ID
  );
  const [preferredPackageId, setPreferredPackageId] = useState<string | null>(rawPackageParam);
  const [isEditingIntake, setIsEditingIntake] = useState(!hasQueryParams);
  const [shootSetting, setShootSetting] = useState<ShootSetting | null>(initialShootSetting);

  // Sync state if query params change
  useEffect(() => {
    if (rawEventParam) setActiveEventId(rawEventParam);
    if (rawPlanParam) setActivePlan(parsePlanParam(rawPlanParam));
    if (rawGuestsParam) setActiveGuests(rawGuestsParam as GuestScale);
    if (rawPackageParam) setPreferredPackageId(rawPackageParam);
  }, [rawEventParam, rawPlanParam, rawGuestsParam, rawPackageParam]);

  // Recommended tier based on intake plan and guests scale
  const intakeRecommendedTier = useMemo(() => {
    if (activePlan === 'full' || activeGuests === 'grand') return 3;
    return 2;
  }, [activePlan, activeGuests]);

  // Selected tier order (1 = Essential, 2 = Signature, 3 = Premium)
  const [selectedTierOrder, setSelectedTierOrder] = useState<number>(() => {
    if (rawTierParam) return parseInt(rawTierParam, 10);
    return activePlan === 'full' || activeGuests === 'grand' ? 3 : 2;
  });

  // Sync state if query params change
  useEffect(() => {
    if (rawEventParam) setActiveEventId(rawEventParam);
    if (rawPlanParam) setActivePlan(parsePlanParam(rawPlanParam));
    if (rawGuestsParam) setActiveGuests(rawGuestsParam as GuestScale);
    if (rawTierParam) setSelectedTierOrder(parseInt(rawTierParam, 10));
    if (rawPackageParam) setPreferredPackageId(rawPackageParam);
    setIsCustomPlan(
      rawCustomPlanParam === '1' || rawPackageParam === CUSTOM_PACKAGE_ID
    );
  }, [rawEventParam, rawPlanParam, rawGuestsParam, rawTierParam, rawPackageParam, rawCustomPlanParam]);

  // Helper to sync URL state smoothly
  const updateUrlParams = (
    eventId: string,
    plan: string,
    guests: string,
    tier: number,
    removedKeys: string[],
    addonIds: string[]
  ) => {
    const url = new URL(window.location.href);
    url.searchParams.set('event', eventId);
    url.searchParams.set('plan', plan);
    if (isCustomPlan) {
      url.searchParams.delete('guests');
      url.searchParams.delete('tier');
    } else {
      url.searchParams.set('guests', guests);
      url.searchParams.set('tier', String(tier));
    }
    if (removedKeys.length > 0) {
      url.searchParams.set('removed', removedKeys.join(','));
    } else {
      url.searchParams.delete('removed');
    }
    if (addonIds.length > 0) {
      url.searchParams.set('addons', addonIds.join(','));
    } else {
      url.searchParams.delete('addons');
    }
    window.history.replaceState({}, '', url.toString());
  };

  // Customizer checkbox states
  const initialRemoved = searchParams.get('removed')
    ? searchParams.get('removed')!.split(',').filter(Boolean)
    : [];
  const initialAddons = searchParams.get('addons')
    ? searchParams.get('addons')!.split(',').filter(Boolean)
    : [];

  const [unselectedIncludedIds, setUnselectedIncludedIds] = useState<string[]>(
    initialRemoved.map((k) => `inc-${k}`)
  );
  const [selectedUpgradeIds, setSelectedUpgradeIds] = useState<string[]>(initialAddons);
  const [serviceDurationOverrides, setServiceDurationOverrides] = useState<Record<string, DurationTier>>({});
  const [serviceQuantityOverrides, setServiceQuantityOverrides] = useState<Record<string, number>>({});

  // Album sheet customization state (synced with the selected package's catalog quantity)
  const [customAlbumSheets, setCustomAlbumSheets] = useState<number>(
    selectedTierOrder === 3 ? 40 : selectedTierOrder === 1 ? 30 : 35
  );

  // Accordion open states
  const [expandedCameraIds, setExpandedCameraIds] = useState<string[]>([]);
  const [isDeliverablesOpen, setIsDeliverablesOpen] = useState(false);

  // Active modal for single camera preview
  const [activePillModal, setActivePillModal] = useState<CameraTeamMemberGuide | null>(null);

  // Tooltip helper state for add-on info
  const [activeTooltipId, setActiveTooltipId] = useState<string | null>(null);

  // Order / Booking Drawer state
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isReturningToStudio, setIsReturningToStudio] = useState(false);
  const hasAutoOpenedInquiry = useRef(false);

  useEffect(() => {
    if (
      rawInquiryParam === '1' &&
      !isLoading &&
      !hasAutoOpenedInquiry.current
    ) {
      hasAutoOpenedInquiry.current = true;
      setIsOrderModalOpen(true);
    }
  }, [rawInquiryParam, isLoading]);

  // Booking Form State
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [eventDate, setEventDate] = useState(() => {
    const today = toISODate(new Date());
    return today > '2026-11-28' ? today : '2026-11-28';
  });
  const [endDate, setEndDate] = useState('');
  const [eventStartTime, setEventStartTime] = useState('');
  const [eventEndTime, setEventEndTime] = useState('');
  const [venue, setVenue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [proposalInquiry, setProposalInquiry] = useState<ProposalBookingView | null>(null);
  const [isProposalLoading, setIsProposalLoading] = useState(Boolean(rawProposalToken));
  const [proposalLoadError, setProposalLoadError] = useState('');
  const [proposalHydrated, setProposalHydrated] = useState(!rawProposalToken);
  const skipNextAlbumDefault = useRef(false);

  const closeOrderModal = () => {
    if (isSubmitting) return;
    setIsOrderModalOpen(false);
    if (rawInquiryParam === '1') {
      setIsReturningToStudio(true);
      router.push('/#packages');
    }
  };
  const orderModalCloseButton = (
    <button
      type="button"
      disabled={isSubmitting}
      onClick={closeOrderModal}
      className="mt-5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#C5B378]/40 bg-[#0E423E] text-white shadow-md transition-colors hover:border-[#D8C78E] hover:bg-[#134E49] disabled:opacity-40 cursor-pointer"
      aria-label="Close"
    >
      <X className="h-5 w-5" />
    </button>
  );

  useEffect(() => {
    if (!rawProposalToken) return;
    let cancelled = false;
    setIsProposalLoading(true);
    setProposalLoadError('');
    setProposalHydrated(false);

    fetch(`/api/proposals/${encodeURIComponent(rawProposalToken)}`, { cache: 'no-store' })
      .then(async (response) => {
        const result = (await response.json()) as {
          booking?: ProposalBookingView;
          error?: string;
        };
        if (!response.ok || !result.booking) {
          throw new Error(result.error || 'This proposal link is unavailable.');
        }
        if (!cancelled) setProposalInquiry(result.booking);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setProposalLoadError(
            error instanceof Error ? error.message : 'Could not load this proposal.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsProposalLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rawProposalToken]);

  useEffect(() => {
    if (!rawProposalToken || !proposalInquiry || isLoading || proposalHydrated) return;

    const proposalData = proposalInquiry.proposalDraft || proposalInquiry;
    const savedState = proposalData.packageSnapshot?.customizerState;
    const targetPackageId =
      (isAdminProposalMode && rawPackageParam) ||
      proposalData.packageSnapshot?.id ||
      proposalData.packageId;
    const savedCustomPlan =
      rawCustomPlanParam === '1' ||
      targetPackageId === CUSTOM_PACKAGE_ID ||
      proposalData.packageId === CUSTOM_PACKAGE_ID;
    const isSavedPackage =
      targetPackageId === proposalData.packageSnapshot?.id ||
      targetPackageId === proposalData.packageId;
    const targetPackage = packages.find((pkg) => pkg.id === targetPackageId);
    const optedServices = proposalData.optedServices || [];
    const includedSlugs = new Set(
      targetPackage?.includedServices?.map((item) =>
        resolveProposalServiceSlug(item.serviceSlug, services)
      ) || []
    );
    const savedOverrides = savedState?.serviceDurationOverrides;
    const inferredOverrides = Object.fromEntries(
      optedServices
        .filter((item) => item.durationTier)
        .map((item) => [
          resolveProposalServiceSlug(item.serviceSlug, services),
          item.durationTier as DurationTier,
        ])
    );
    const restoredDurationOverrides = Object.fromEntries(
      Object.entries(savedOverrides || inferredOverrides).map(([serviceSlug, tier]) => [
        resolveProposalServiceSlug(serviceSlug, services),
        tier,
      ])
    );
    const inferredExcludedIds = isSavedPackage && targetPackage
      ? [
          ...(Object.keys(FEATURE_SERVICE_SLUGS) as Array<keyof PackageIncludedFeatures>)
            .filter((feature) => {
              const featureSlugs = getPackageFeatureServiceSlugs(targetPackage, services, feature);
              return (
                featureSlugs.length > 0 &&
                !featureSlugs.some((slug) =>
                  optedServices.some(
                    (opted) =>
                      resolveProposalServiceSlug(opted.serviceSlug, services) ===
                      resolveProposalServiceSlug(slug, services)
                  )
                )
              );
            })
            .map((feature) => `inc-${feature}`),
          ...(targetPackage.includedServices || [])
            .filter((item) => item.quantity > 0)
            .filter((item) => {
              const isFeatureService = (
                Object.keys(FEATURE_SERVICE_SLUGS) as Array<keyof PackageIncludedFeatures>
              ).some((feature) =>
                getPackageFeatureServiceSlugs(targetPackage, services, feature).includes(
                  item.serviceSlug
                )
              );
              return (
                !isFeatureService &&
                !optedServices.some(
                  (opted) =>
                    resolveProposalServiceSlug(opted.serviceSlug, services) ===
                    resolveProposalServiceSlug(item.serviceSlug, services)
                )
              );
            })
            .map((item) => `inc-service-${item.serviceSlug}`),
        ]
      : [];
    const inferredUpgradeIds = isSavedPackage
      ? optedServices
          .filter(
            (item) =>
              !includedSlugs.has(resolveProposalServiceSlug(item.serviceSlug, services))
          )
          .map((item) => resolveProposalServiceSlug(item.serviceSlug, services))
      : [];
    const restoredUpgradeIds =
      savedState?.selectedUpgradeIds?.length
        ? savedState.selectedUpgradeIds
        : inferredUpgradeIds;
    const savedAlbumSheets = isSavedPackage
      ? optedServices.find((item) => item.serviceSlug.startsWith('photo-album'))?.quantity
      : undefined;
    const matchedEvent = activeEvents.find(
      (event) => event.name.toLowerCase() === proposalData.eventType.toLowerCase()
    );
    const matchedCategoryEvent = activeEvents.find((event) =>
      matchesCategory(event.category, proposalData.eventType)
    );
    const resolvedEventId =
      (isAdminProposalMode && rawEventParam) ||
      savedState?.eventId ||
      matchedEvent?.id ||
      matchedCategoryEvent?.id ||
      'wedding';
    const savedPlan =
      (isAdminProposalMode && rawPlanParam ? parsePlanParam(rawPlanParam) : undefined) ||
      savedState?.plan ||
      (proposalData.durationTier === 'fullDay' ? 'full' : 'half');
    const savedGuestScale =
      savedState?.guests && GUEST_SCALES.some((scale) => scale.id === savedState.guests)
        ? (savedState.guests as GuestScale)
        : 'classic';
    const savedShootSetting =
      (savedState?.shootSetting as ShootSetting | undefined) ||
      SHOOT_SETTING_OPTIONS.find((option) =>
        proposalData.notes.toLowerCase().includes(option.label.toLowerCase())
      )?.id ||
      null;
    skipNextAlbumDefault.current = true;
    setActiveEventId(resolvedEventId);
    setActivePlan(savedPlan);
    setActiveGuests(savedGuestScale);
    setIsCustomPlan(savedCustomPlan);
    setPreferredPackageId(targetPackageId);
    setSelectedTierOrder(
      isAdminProposalMode && rawTierParam
        ? Number(rawTierParam)
        : isSavedPackage
          ? proposalData.packageSnapshot?.selectedTier ?? targetPackage?.sortOrder ?? 2
          : targetPackage?.sortOrder ?? 2
    );
    setShootSetting(savedShootSetting);
    setUnselectedIncludedIds(
      isSavedPackage ? savedState?.excludedIncludedIds || inferredExcludedIds : []
    );
    setSelectedUpgradeIds(isSavedPackage ? restoredUpgradeIds : []);
    setServiceDurationOverrides(
      isSavedPackage ? restoredDurationOverrides : {}
    );
    setServiceQuantityOverrides(
      isSavedPackage
        ? Object.fromEntries(
            optedServices.map((item) => [
              resolveProposalServiceSlug(item.serviceSlug, services),
              item.quantity,
            ])
          )
        : {}
    );
    setCustomAlbumSheets(
      (isSavedPackage ? savedState?.albumSheets : undefined) ??
        savedAlbumSheets ??
        (targetPackage?.sortOrder === 1 ? 30 : targetPackage?.sortOrder === 3 ? 40 : 35)
    );
    setClientName(proposalData.clientName);
    setPhone(proposalData.phone);
    setEventDate(proposalData.preferredDate);
    setEndDate(proposalData.endDate || '');
    setEventStartTime(parseTimeInput(proposalData.eventTime));
    setEventEndTime(parseTimeInput(proposalData.eventEndTime));
    setVenue(proposalData.venue);
    setProposalHydrated(true);
  }, [
    activeEvents,
    isAdminProposalMode,
    isLoading,
    packages,
    proposalHydrated,
    proposalInquiry,
    rawEventParam,
    rawPackageParam,
    rawPlanParam,
    rawProposalToken,
    rawCustomPlanParam,
    rawTierParam,
    services,
  ]);

  const effectiveEventTime = eventStartTime || 'To be confirmed';

  // Current active event object
  const currentEvent = useMemo(() => {
    return (
      activeEvents.find((e) => e.id === activeEventId) ||
      activeEvents.find((e) => e.name.toLowerCase() === activeEventId.toLowerCase()) ||
      activeEvents.find((e) => matchesCategory(e.category, activeEventId)) ||
      activeEvents.find((e) => e.id === 'wedding') ||
      activeEvents[0]
    );
  }, [activeEvents, activeEventId]);
  const asksForShootSetting = isOutdoorShootEvent(currentEvent?.name);
  const requiresShootSetting = asksForShootSetting && !isCustomPlan;
  const selectedShootSetting = SHOOT_SETTING_OPTIONS.find(
    (option) => option.id === shootSetting
  )?.label;

  // Packages for this event
  const eventPackages = useMemo(() => {
    return packages
      .filter((p) => (p.status ?? 'active') === 'active' && p.displayOnPortfolio !== false)
      .filter((p) => p.eventId === currentEvent?.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [packages, currentEvent]);

  // Active duration tier mapped from intake plan
  const durationTier: DurationTier = useMemo(() => {
    if (activePlan === 'full') return 'fullDay';
    return 'halfDay';
  }, [activePlan]);

  const getServiceCost = useCallback(
    (slug: string, qty: number = 1, itemTier: DurationTier = durationTier): number => {
      const svc = services.find((s) => s.slug === slug);
      if (!svc) return 0;
      return resolveServicePrice(svc, itemTier, qty).total;
    },
    [services, durationTier]
  );
  const getServiceMinimum = useCallback(
    (serviceSlug: string): number => {
      const service = services.find((item) => item.slug === serviceSlug);
      return service?.pricingType === 'per_unit'
        ? Math.max(1, Math.round(Number(service.minQuantity) || 1))
        : 1;
    },
    [services]
  );
  const getServiceQuantity = useCallback(
    (serviceSlug: string, defaultQuantity: number): number => {
      const hasOverride = Object.prototype.hasOwnProperty.call(
        serviceQuantityOverrides,
        serviceSlug
      );
      const requestedQuantity = Number(
        serviceQuantityOverrides[serviceSlug] ?? defaultQuantity
      );
      return Math.max(
        hasOverride ? getServiceMinimum(serviceSlug) : 0,
        Math.min(
          1000,
          Math.round(Number.isFinite(requestedQuantity) ? requestedQuantity : defaultQuantity)
        )
      );
    },
    [serviceQuantityOverrides, getServiceMinimum]
  );

  // Base package matching selectedTierOrder (1 = Essential, 2 = Signature, 3 = Premium)
  const basePackage = useMemo(() => {
    if (isCustomPlan) {
      return {
        id: CUSTOM_PACKAGE_ID,
        eventId: activeEventId,
        name: 'Custom Plan',
        audience: 'Choose only the services you need',
        price: 0,
        currency: 'INR',
        priceLabel: formatINR(0),
        duration: 'Custom',
        durationTier,
        includedServices: [],
        deliverables: {},
        sortOrder: 2,
      } satisfies StudioPackage;
    }

    if (eventPackages.length === 0) return null;

    let match = preferredPackageId
      ? eventPackages.find((p) => p.id === preferredPackageId)
      : undefined;
    if (!match) {
      match = eventPackages.find((p) => (p.sortOrder ?? 2) === selectedTierOrder);
    }

    if (!match) {
      if (selectedTierOrder === 3) {
        match = eventPackages[eventPackages.length - 1];
      } else if (selectedTierOrder === 1) {
        match = eventPackages[0];
      } else {
        match = eventPackages.find((p) => p.highlighted) || eventPackages[0];
      }
    }
    const resolvedPkg = match || eventPackages[0];
    if (!resolvedPkg) return null;

    // Dynamically resolve base price from services
    const packageItems = resolvedPkg.includedServices?.map((item) => {
      const serviceSlug = resolveProposalServiceSlug(item.serviceSlug, services);
      return {
        ...item,
        serviceSlug,
        durationTier:
          serviceDurationOverrides[serviceSlug] ??
          serviceDurationOverrides[item.serviceSlug] ??
          item.durationTier ??
          resolvedPkg.durationTier ??
          durationTier,
      };
    });
    const pricedPackage = { ...resolvedPkg, includedServices: packageItems };
    const dynamicPrice = calculatePackageBasePrice(pricedPackage, services, durationTier);
    return {
      ...pricedPackage,
      price: dynamicPrice,
      priceLabel: formatINR(dynamicPrice),
    };
  }, [
    isCustomPlan,
    activeEventId,
    eventPackages,
    selectedTierOrder,
    services,
    durationTier,
    serviceDurationOverrides,
    preferredPackageId,
  ]);

  const defaultSheetsForTier = useMemo(() => {
    const includedAlbum = basePackage?.includedServices?.find(
      (item) => item.serviceSlug.startsWith('photo-album')
    );
    return includedAlbum?.quantity || (
      selectedTierOrder === 3 ? 40 : selectedTierOrder === 1 ? 30 : 35
    );
  }, [basePackage, selectedTierOrder]);
  const albumServiceSlug =
    basePackage?.includedServices?.find((item) => item.serviceSlug.startsWith('photo-album'))
      ?.serviceSlug ||
    services.find((service) => service.isActive && service.slug.startsWith('photo-album'))?.slug ||
    'photo-album';
  const traditionalPhotoSlugs = basePackage
    ? getPackageFeatureServiceSlugs(basePackage, services, 'traditionalPhoto')
    : ['traditional-camera'];
  const traditionalCameraItem = basePackage?.includedServices?.find((item) =>
    traditionalPhotoSlugs.includes(item.serviceSlug)
  );
  const traditionalCameraSlug =
    traditionalCameraItem?.serviceSlug ||
    traditionalPhotoSlugs.find((slug) => services.some((service) => service.slug === slug)) ||
    'traditional-camera';
  const traditionalCameraService = services.find(
    (service) => service.slug === traditionalCameraSlug
  );
  const traditionalCameraMinimum =
    traditionalCameraService?.pricingType === 'per_unit'
      ? Math.max(1, Number(traditionalCameraService.minQuantity) || 1)
      : 1;
  const defaultTraditionalCameraQuantity = Math.max(
    1,
    Math.round(Number(traditionalCameraItem?.quantity) || 1)
  );
  const traditionalCameraQuantity = Math.max(
    traditionalCameraMinimum,
    Math.round(
      Number(serviceQuantityOverrides[traditionalCameraSlug]) ||
        defaultTraditionalCameraQuantity
    )
  );

  useEffect(() => {
    if (skipNextAlbumDefault.current) {
      skipNextAlbumDefault.current = false;
      return;
    }
    setCustomAlbumSheets(defaultSheetsForTier);
  }, [defaultSheetsForTier, proposalHydrated]);

  // ─── 1. Base Included Elements (Default Checked) ───
  const baseIncludedElements = useMemo(() => {
    if (!basePackage) return [];

    const includedFeatures = getPackageIncludedFeatures(basePackage, services);
    const keys: (keyof PackageIncludedFeatures)[] = [
      'traditionalPhoto',
      'traditionalVideo',
      'candidPhoto',
      'candidVideo',
      'printedAlbum',
      'drone',
      'ledWall',
      'outdoorShoot',
    ];

    const results: {
      id: string;
      featureKey: string;
      label: string;
      description: string;
      isBaseIncluded: boolean;
      priceDelta: number;
      downgradeLabel: string;
    }[] = [];

    keys.forEach((k) => {
      const isIncluded = includedFeatures[k];

      if (isIncluded) {
        const meta = BASE_FEATURE_DEFINITIONS[k];
        const albumSheets = basePackage.sortOrder === 3 ? 40 : basePackage.sortOrder === 1 ? 30 : 35;
        const featureServiceSlugs = getPackageFeatureServiceSlugs(basePackage, services, k);
        const includedItems = basePackage.includedServices?.filter((item) =>
          featureServiceSlugs.includes(item.serviceSlug)
        ) || [];
        const includedItem = includedItems[0];
        const qty =
          includedItem?.quantity || (k === 'printedAlbum' ? albumSheets : 1);
        const slug =
          includedItem?.serviceSlug ||
          FEATURE_SERVICE_SLUGS[k].find((serviceSlug) =>
            services.some((service) => service.slug === serviceSlug)
          ) ||
          '';
        const effectiveTier =
          serviceDurationOverrides[slug] ??
          includedItem?.durationTier ??
          basePackage.durationTier ??
          durationTier;
        const dynamicCost = includedItems.length
          ? includedItems.reduce((sum, item) => {
              const itemTier =
                serviceDurationOverrides[item.serviceSlug] ??
                item.durationTier ??
                basePackage.durationTier ??
                durationTier;
              return sum + getServiceCost(item.serviceSlug, item.quantity, itemTier);
            }, 0)
          : slug
            ? getServiceCost(slug, qty, effectiveTier)
            : 0;
        let deduction = dynamicCost > 0 ? -dynamicCost : meta.defaultDeduction;

        if (k === 'printedAlbum' && basePackage.customizer?.addons) {
          const removeAddon = basePackage.customizer.addons.find(
            (a) => a.id === 'remove-album' || a.type === 'downgrade' || a.priceDelta < 0
          );
          if (removeAddon && dynamicCost <= 0) {
            deduction = -Math.abs(removeAddon.priceDelta);
          }
        }

        results.push({
          id: `inc-${k}`,
          featureKey: k,
          label:
            k === 'printedAlbum'
              ? services.find((service) => service.slug === slug)?.name || meta.label
              : meta.label,
          description: k === 'printedAlbum' ? '' : meta.description,
          isBaseIncluded: true,
          priceDelta: deduction,
          downgradeLabel: meta.downgradeLabel,
        });
      }
    });

    return results;
  }, [basePackage, getServiceCost, services, serviceDurationOverrides, durationTier]);

  const baseAdditionalServices = useMemo(() => {
    if (!basePackage?.includedServices?.length) return [];

    const featureServiceSlugs = new Set(
      (Object.keys(FEATURE_SERVICE_SLUGS) as Array<keyof PackageIncludedFeatures>).flatMap(
        (feature) => getPackageFeatureServiceSlugs(basePackage, services, feature)
      )
    );

    return basePackage.includedServices
      .filter((item) => item.quantity > 0 && !featureServiceSlugs.has(item.serviceSlug))
      .map((item) => {
        const service = services.find((candidate) => candidate.slug === item.serviceSlug);
        const itemTier =
          serviceDurationOverrides[item.serviceSlug] ??
          item.durationTier ??
          basePackage.durationTier ??
          durationTier;
        return {
          id: `inc-service-${item.serviceSlug}`,
          serviceSlug: item.serviceSlug,
          label: service?.name || item.serviceSlug,
          description: service?.description || '',
          quantity: getServiceQuantity(item.serviceSlug, item.quantity),
          baseQuantity: item.quantity,
          unitLabel: service?.unitLabel || '',
          pricingType: service?.pricingType,
          durationTier: itemTier,
          price: service
            ? resolveServicePrice(
                service,
                itemTier,
                getServiceQuantity(item.serviceSlug, item.quantity)
              ).total
            : null,
          basePrice: service
            ? resolveServicePrice(service, itemTier, item.quantity).total
            : null,
        };
      });
  }, [basePackage, services, serviceDurationOverrides, durationTier, getServiceQuantity]);

  // ─── 2. Available catalog services not already in the base package ───
  const availableUpgrades = useMemo(() => {
    if (!basePackage) return [];

    const includedSlugs = new Set(
      basePackage.includedServices?.length
        ? basePackage.includedServices.map((item) => item.serviceSlug)
        : baseIncludedElements.flatMap((item) =>
            FEATURE_SERVICE_SLUGS[item.featureKey as keyof PackageIncludedFeatures]
          )
    );
    const visibleServiceExclusions = new Set(includedSlugs);
    const hasCanonicalCandidPhoto = services.some(
      (service) => service.slug === 'candid-photography-standard' && service.isActive
    );
    if (hasCanonicalCandidPhoto) {
      visibleServiceExclusions.add('candid-photography');
      if (
        includedSlugs.has('candid-photography') ||
        includedSlugs.has('candid-photography-standard')
      ) {
        visibleServiceExclusions.add('candid-photography-standard');
      }
    }

    return services
      .filter(
        (service) => service.isActive && !visibleServiceExclusions.has(service.slug)
      )
      .map((service) => {
        const isAlbumService = service.slug.startsWith('photo-album');
        const defaultQuantity =
          service.pricingType === 'per_unit'
            ? Math.max(
                service.minQuantity || 1,
                isAlbumService ? defaultSheetsForTier : 1
              )
            : 1;
        const quantity = getServiceQuantity(service.slug, defaultQuantity);
        const itemTier =
          serviceDurationOverrides[service.slug] ??
          basePackage.durationTier ??
          durationTier;
        const priceDelta = resolveServicePrice(service, itemTier, quantity).total;
        return {
          id: service.slug,
          serviceSlug: service.slug,
          quantity,
          baseQuantity: defaultQuantity,
          minimumQuantity:
            service.pricingType === 'per_unit'
              ? Math.max(1, Number(service.minQuantity) || 1)
              : 1,
          unitLabel: service.unitLabel,
          durationTier: itemTier,
          label: service.name,
          description: service.description || `Add ${service.name} to your package.`,
          isBaseIncluded: false,
          priceDelta,
          badge: `+${formatINR(priceDelta)}`,
        };
      });
  }, [
    basePackage,
    baseIncludedElements,
    services,
    durationTier,
    defaultSheetsForTier,
    serviceDurationOverrides,
    getServiceQuantity,
  ]);

  // ─── 3. Custom Plan Detection & Pricing Calculation ───
  const albumSheetDelta = useMemo(() => {
    const albumIncluded = baseIncludedElements.some(
      (item) => item.featureKey === 'printedAlbum'
    );
    if (
      !albumIncluded ||
      unselectedIncludedIds.includes('inc-printedAlbum') ||
      customAlbumSheets === defaultSheetsForTier
    ) {
      return 0;
    }
    return (
      getServiceCost(albumServiceSlug, customAlbumSheets) -
      getServiceCost(albumServiceSlug, defaultSheetsForTier)
    );
  }, [
    baseIncludedElements,
    unselectedIncludedIds,
    customAlbumSheets,
    defaultSheetsForTier,
    getServiceCost,
    albumServiceSlug,
  ]);

  const traditionalCameraQuantityDelta = useMemo(() => {
    const traditionalPhotoIncluded = baseIncludedElements.some(
      (item) => item.featureKey === 'traditionalPhoto'
    );
    if (
      !traditionalPhotoIncluded ||
      unselectedIncludedIds.includes('inc-traditionalPhoto') ||
      traditionalCameraQuantity === defaultTraditionalCameraQuantity
    ) {
      return 0;
    }

    const itemTier =
      serviceDurationOverrides[traditionalCameraSlug] ??
      traditionalCameraItem?.durationTier ??
      basePackage?.durationTier ??
      durationTier;
    return (
      getServiceCost(traditionalCameraSlug, traditionalCameraQuantity, itemTier) -
      getServiceCost(traditionalCameraSlug, defaultTraditionalCameraQuantity, itemTier)
    );
  }, [
    baseIncludedElements,
    unselectedIncludedIds,
    traditionalCameraQuantity,
    defaultTraditionalCameraQuantity,
    serviceDurationOverrides,
    traditionalCameraSlug,
    traditionalCameraItem,
    basePackage?.durationTier,
    durationTier,
    getServiceCost,
  ]);

  const serviceQuantityAdjustments = useMemo(() => {
    if (!basePackage) return { total: 0, modifications: [] };

    let total = 0;
    const modifications: {
      id: string;
      label: string;
      badge: string;
      isDeduction: boolean;
      amount: number;
    }[] = [];
    const adjustedSlugs = new Set<string>();

    const addQuantityAdjustment = (
      serviceSlug: string,
      baseQuantity: number,
      itemTier: DurationTier | undefined,
      exclusionId: string
    ) => {
      if (
        adjustedSlugs.has(serviceSlug) ||
        serviceSlug === albumServiceSlug ||
        serviceSlug === traditionalCameraSlug ||
        unselectedIncludedIds.includes(exclusionId)
      ) {
        return;
      }

      const service = services.find((item) => item.slug === serviceSlug);
      if (!service) return;

      const quantity = getServiceQuantity(serviceSlug, baseQuantity);
      if (quantity === baseQuantity) return;

      const effectiveTier =
        serviceDurationOverrides[serviceSlug] ??
        itemTier ??
        basePackage.durationTier ??
        durationTier;
      const delta =
        resolveServicePrice(service, effectiveTier, quantity).total -
        resolveServicePrice(service, effectiveTier, baseQuantity).total;
      const difference = quantity - baseQuantity;
      const unitLabel = service.unitLabel || 'units';
      const displayUnit =
        quantity > 1 && !unitLabel.endsWith('s') ? `${unitLabel}s` : unitLabel;

      total += delta;
      modifications.push({
        id: `mod-service-quantity-${serviceSlug}`,
        label: `${service.name} (${quantity} ${displayUnit}; ${difference > 0 ? '+' : ''}${difference})`,
        badge: delta > 0 ? `+${formatINR(delta)}` : formatINR(delta),
        isDeduction: delta < 0,
        amount: delta,
      });
      adjustedSlugs.add(serviceSlug);
    };

    baseIncludedElements.forEach((element) => {
      if (unselectedIncludedIds.includes(element.id)) return;
      const feature = element.featureKey as keyof PackageIncludedFeatures;
      const featureSlugs = getPackageFeatureServiceSlugs(basePackage, services, feature);
      const featureItems =
        basePackage.includedServices?.filter(
          (item) => item.quantity > 0 && featureSlugs.includes(item.serviceSlug)
        ) || [];

      if (featureItems.length > 0) {
        featureItems.forEach((item) =>
          addQuantityAdjustment(
            item.serviceSlug,
            item.quantity,
            item.durationTier,
            element.id
          )
        );
      } else if (!basePackage.includedServices?.length) {
        const serviceSlug = FEATURE_SERVICE_SLUGS[feature].find((slug) =>
          services.some((service) => service.slug === slug)
        );
        if (serviceSlug) {
          addQuantityAdjustment(serviceSlug, 1, undefined, element.id);
        }
      }
    });

    baseAdditionalServices.forEach((service) =>
      addQuantityAdjustment(
        service.serviceSlug,
        service.baseQuantity,
        service.durationTier,
        service.id
      )
    );

    return { total, modifications };
  }, [
    basePackage,
    baseIncludedElements,
    baseAdditionalServices,
    services,
    unselectedIncludedIds,
    serviceDurationOverrides,
    durationTier,
    getServiceQuantity,
    albumServiceSlug,
    traditionalCameraSlug,
  ]);

  const hasCustomChanges =
    unselectedIncludedIds.length > 0 ||
    selectedUpgradeIds.length > 0 ||
    customAlbumSheets !== defaultSheetsForTier ||
    traditionalCameraQuantity !== defaultTraditionalCameraQuantity ||
    serviceQuantityAdjustments.modifications.length > 0;
  const isCustomModified = isCustomPlan || hasCustomChanges;

  const { finalPrice, totalDelta, customizedModifications } = useMemo(() => {
    const base = basePackage?.price || 0;
    const mods: { id: string; label: string; badge: string; isDeduction: boolean; amount: number }[] = [];

    let deductionSum = 0;
    baseIncludedElements.forEach((el) => {
      if (unselectedIncludedIds.includes(el.id)) {
        deductionSum += el.priceDelta; // negative number
        mods.push({
          id: el.id,
          label: el.downgradeLabel,
          badge: formatINR(el.priceDelta),
          isDeduction: true,
          amount: el.priceDelta,
        });
      }
    });

    baseAdditionalServices.forEach((service) => {
      if (!unselectedIncludedIds.includes(service.id) || service.basePrice === null) return;
      const deduction = -service.basePrice;
      deductionSum += deduction;
      mods.push({
        id: service.id,
        label: `Remove ${service.label}`,
        badge: formatINR(deduction),
        isDeduction: true,
        amount: deduction,
      });
    });

    mods.push(...serviceQuantityAdjustments.modifications);

    let additionSum = 0;
    availableUpgrades.forEach((el) => {
      if (selectedUpgradeIds.includes(el.id)) {
        additionSum += el.priceDelta; // positive number
        mods.push({
          id: el.id,
          label: el.label,
          badge: `+${formatINR(el.priceDelta)}`,
          isDeduction: false,
          amount: el.priceDelta,
        });
      }
    });

    if (albumSheetDelta !== 0) {
      const sheetDiff = customAlbumSheets - defaultSheetsForTier;
      const albumName =
        services.find((service) => service.slug === albumServiceSlug)?.name || 'Photo Album';
      mods.push({
        id: 'mod-album-sheets',
        label: `${albumName} (${sheetDiff > 0 ? '+' : ''}${sheetDiff} sheets)`,
        badge: sheetDiff > 0 ? `+${formatINR(albumSheetDelta)}` : formatINR(albumSheetDelta),
        isDeduction: sheetDiff < 0,
        amount: albumSheetDelta,
      });
    }

    if (traditionalCameraQuantityDelta !== 0) {
      const cameraDifference =
        traditionalCameraQuantity - defaultTraditionalCameraQuantity;
      const cameraName = traditionalCameraService?.name || 'Traditional Camera';
      mods.push({
        id: 'mod-traditional-camera-quantity',
        label: `${cameraName} (${traditionalCameraQuantity} ${traditionalCameraService?.unitLabel || 'cameras'}; ${cameraDifference > 0 ? '+' : ''}${cameraDifference})`,
        badge:
          traditionalCameraQuantityDelta > 0
            ? `+${formatINR(traditionalCameraQuantityDelta)}`
            : formatINR(traditionalCameraQuantityDelta),
        isDeduction: traditionalCameraQuantityDelta < 0,
        amount: traditionalCameraQuantityDelta,
      });
    }

    const delta =
      deductionSum +
      additionSum +
      albumSheetDelta +
      traditionalCameraQuantityDelta +
      serviceQuantityAdjustments.total;
    return {
      finalPrice: Math.max(0, base + delta),
      totalDelta: delta,
      customizedModifications: mods,
    };
  }, [
    basePackage?.price,
    baseIncludedElements,
    baseAdditionalServices,
    serviceQuantityAdjustments,
    unselectedIncludedIds,
    availableUpgrades,
    selectedUpgradeIds,
    customAlbumSheets,
    defaultSheetsForTier,
    albumSheetDelta,
    traditionalCameraQuantityDelta,
    traditionalCameraQuantity,
    defaultTraditionalCameraQuantity,
    traditionalCameraService,
    services,
  ]);

  // ─── 4. Derive Active Features & At-a-Glance Chips Dynamically (Zero Hardcoded Chips) ───
  const { baseFeatures, activeFeatures, activeChips } = useMemo(() => {
    if (isCustomPlan) {
      return {
        baseFeatures: {} as Record<string, boolean>,
        activeFeatures: {} as Record<string, boolean>,
        activeChips: [] as { id: string; label: string; icon: React.ReactNode; isAdded?: boolean }[],
      };
    }

    if (!basePackage) {
      return {
        baseFeatures: {} as Record<string, boolean>,
        activeFeatures: {} as Record<string, boolean>,
        activeChips: [] as { id: string; label: string; icon: React.ReactNode; isAdded?: boolean }[],
      };
    }

    const baseFlags = getPackageIncludedFeatures(basePackage, services);

    const currentFeatures = {
      traditionalPhoto:
        baseFlags.traditionalPhoto && !unselectedIncludedIds.includes('inc-traditionalPhoto'),
      traditionalVideo:
        baseFlags.traditionalVideo && !unselectedIncludedIds.includes('inc-traditionalVideo'),
      candidPhoto: baseFlags.candidPhoto && !unselectedIncludedIds.includes('inc-candidPhoto'),
      candidVideo: baseFlags.candidVideo && !unselectedIncludedIds.includes('inc-candidVideo'),
      printedAlbum:
        baseFlags.printedAlbum && !unselectedIncludedIds.includes('inc-printedAlbum'),
      drone: baseFlags.drone && !unselectedIncludedIds.includes('inc-drone'),
      ledWall: baseFlags.ledWall && !unselectedIncludedIds.includes('inc-ledWall'),
      outdoorShoot:
        baseFlags.outdoorShoot && !unselectedIncludedIds.includes('inc-outdoorShoot'),
    };
    const {
      traditionalPhoto,
      traditionalVideo,
      candidPhoto,
      candidVideo,
      printedAlbum,
      drone,
      ledWall,
      outdoorShoot,
    } = currentFeatures;

    // Build Accurate, Dynamic At-a-Glance Chips
    interface ChipItem {
      id: string;
      label: string;
      icon: React.ReactNode;
      isAdded?: boolean;
    }

    const chips: ChipItem[] = [];

    // Photo Coverage Chip
    if (traditionalPhoto && candidPhoto) {
      chips.push({
        id: 'photo',
        label: 'Trad + Candid Photo',
        icon: <Camera className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.candidPhoto && candidPhoto,
      });
    } else if (candidPhoto) {
      chips.push({
        id: 'photo',
        label: 'Candid Photo Only',
        icon: <Camera className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.candidPhoto,
      });
    } else if (traditionalPhoto) {
      chips.push({
        id: 'photo',
        label: 'Traditional Photo',
        icon: <Camera className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
      });
    }

    // Video Coverage Chip
    if (traditionalVideo && candidVideo) {
      chips.push({
        id: 'video',
        label: 'Full HD + Cinema Film',
        icon: <Film className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.candidVideo && candidVideo,
      });
    } else if (candidVideo) {
      chips.push({
        id: 'video',
        label: 'Cinematic Highlight Film',
        icon: <Film className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.candidVideo,
      });
    } else if (traditionalVideo) {
      chips.push({
        id: 'video',
        label: 'Full HD Traditional Video',
        icon: <Film className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
      });
    }

    // Album Chip
    if (printedAlbum) {
      const albumSlug = basePackage?.includedServices?.find((item) =>
        item.serviceSlug.startsWith('photo-album')
      )?.serviceSlug;
      const albumName =
        services.find((service) => service.slug === albumSlug)?.name || 'Photo Album';
      chips.push({
        id: 'album',
        label: `${albumName} Included`,
        icon: <BookOpen className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
      });
    } else {
      chips.push({
        id: 'album',
        label: 'Digital-Only Delivery',
        icon: <HardDriveDownload className="h-3.5 w-3.5 text-[#D8C78E]/70 shrink-0" />,
      });
    }

    // Special Add-On Chips (Show ONLY when true)
    if (drone) {
      chips.push({
        id: 'drone',
        label: 'Drone Aerial Included',
        icon: <Sparkles className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.drone,
      });
    }

    if (ledWall) {
      chips.push({
        id: 'led',
        label: 'Live LED Wall Included',
        icon: <Monitor className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.ledWall,
      });
    }

    if (outdoorShoot) {
      chips.push({
        id: 'outdoor',
        label: 'Outdoor Shoot Included',
        icon: <SunMedium className="h-3.5 w-3.5 text-[#D8C78E] shrink-0" />,
        isAdded: !baseFlags.outdoorShoot,
      });
    }

    return {
      baseFeatures: baseFlags,
      activeFeatures: currentFeatures,
      activeChips: chips,
    };
  }, [basePackage, isCustomPlan, services, unselectedIncludedIds]);

  const customizedActiveServiceItems = useMemo(() => {
    if (!basePackage) return [];
    const excludedSlugs = new Set(
      unselectedIncludedIds.flatMap((id) => {
        if (id.startsWith('inc-service-')) {
          return [id.slice('inc-service-'.length)];
        }
        const feature = id.replace('inc-', '') as keyof PackageIncludedFeatures;
        if (!Object.prototype.hasOwnProperty.call(FEATURE_SERVICE_SLUGS, feature)) return [];
        return [
          ...(FEATURE_SERVICE_SLUGS[feature] || []),
          ...getPackageFeatureServiceSlugs(basePackage, services, feature),
        ];
      })
    );
    const activeItems = new Map<string, { serviceSlug: string; quantity: number; durationTier?: DurationTier }>();

    if (basePackage.includedServices?.length) {
      basePackage.includedServices
        .filter((item) => !excludedSlugs.has(item.serviceSlug))
        .forEach((item) => {
          activeItems.set(item.serviceSlug, {
            ...item,
            durationTier:
              serviceDurationOverrides[item.serviceSlug] ??
              item.durationTier ??
              basePackage.durationTier ??
              durationTier,
            quantity:
              item.serviceSlug === albumServiceSlug && activeFeatures.printedAlbum
                ? customAlbumSheets
                : item.serviceSlug === traditionalCameraSlug
                  ? traditionalCameraQuantity
                  : getServiceQuantity(item.serviceSlug, item.quantity),
          });
        });

    } else {
      (Object.keys(FEATURE_SERVICE_SLUGS) as Array<keyof PackageIncludedFeatures>).forEach(
        (feature) => {
          if (!activeFeatures[feature]) return;
          const serviceSlug =
            FEATURE_SERVICE_SLUGS[feature].find((slug) =>
              services.some((service) => service.slug === slug)
            ) || FEATURE_SERVICE_SLUGS[feature][0];
          activeItems.set(serviceSlug, {
            serviceSlug,
            quantity:
              feature === 'printedAlbum'
                ? customAlbumSheets
                : feature === 'traditionalPhoto'
                  ? traditionalCameraQuantity
                  : getServiceQuantity(serviceSlug, 1),
            durationTier: serviceDurationOverrides[serviceSlug] ?? basePackage.durationTier ?? durationTier,
          });
        }
      );
    }

    availableUpgrades.forEach((upgrade) => {
      if (selectedUpgradeIds.includes(upgrade.id) && !activeItems.has(upgrade.serviceSlug)) {
        activeItems.set(upgrade.serviceSlug, {
          serviceSlug: upgrade.serviceSlug,
          quantity: upgrade.quantity,
          durationTier: serviceDurationOverrides[upgrade.serviceSlug] ?? upgrade.durationTier,
        });
      }
    });

    return [...activeItems.values()];
  }, [
    basePackage,
    albumServiceSlug,
    traditionalCameraSlug,
    traditionalCameraQuantity,
    activeFeatures,
    customAlbumSheets,
    getServiceQuantity,
    services,
    unselectedIncludedIds,
    availableUpgrades,
    selectedUpgradeIds,
    serviceDurationOverrides,
    durationTier,
  ]);

  const proposalDeliverables = useMemo(() => {
    if (!basePackage) return [];
    const dynamicSections = getDynamicPackageDisplaySections(
      customizedActiveServiceItems,
      services,
      basePackage.durationTier,
      basePackage.deliverables
    );
    const packageDeliverables = parseDeliverables(
      sanitizePackageDeliverables(basePackage.deliverables)
    )
      .map((item) => ({
        ...item,
        text: removeAlbumPhotoSelectionNote(item.text),
      }))
      .filter((item) => item.text);
    const traditionalVideoSlugs = new Set(
      getPackageFeatureServiceSlugs(
        { includedServices: customizedActiveServiceItems },
        services,
        'traditionalVideo'
      )
    );
    const traditionalVideoQuantity = customizedActiveServiceItems.reduce(
      (quantity, item) =>
        traditionalVideoSlugs.has(item.serviceSlug) ? quantity + item.quantity : quantity,
      0
    );
    const traditionalVideoDeliverable =
      traditionalVideoQuantity > 0
        ? `${traditionalVideoQuantity} Edited Traditional Video${traditionalVideoQuantity === 1 ? '' : 's'}`
        : null;
    const standardDeliverables = [
      dynamicSections.deliverables,
      traditionalVideoDeliverable,
      ...packageDeliverables
        .filter((item) => item.category.toLowerCase() === 'deliverables')
        .map((item) => item.text),
    ]
      .filter(Boolean)
      .join(', ');
    return [
      ...(dynamicSections.coverage
        ? [{ category: 'Event Coverage & Crew', text: dynamicSections.coverage }]
        : []),
      ...(dynamicSections.albums
        ? [{ category: 'Albums', text: dynamicSections.albums }]
        : []),
      ...(standardDeliverables
        ? [{ category: 'Deliverables', text: standardDeliverables }]
        : []),
      ...packageDeliverables.filter(
        (item) => item.category.toLowerCase() !== 'deliverables'
      ),
    ];
  }, [basePackage, customizedActiveServiceItems, services]);

  // Handlers for tier switching and toggles
  const handleSwitchTier = (tierOrder: number) => {
    setIsCustomPlan(false);
    setSelectedTierOrder(tierOrder);
    setPreferredPackageId(null);
    setUnselectedIncludedIds([]);
    setSelectedUpgradeIds([]);
    setServiceDurationOverrides({});
    setServiceQuantityOverrides({});
    updateUrlParams(
      activeEventId,
      activePlan,
      activeGuests,
      tierOrder,
      [],
      []
    );
    const url = new URL(window.location.href);
    url.searchParams.delete('package');
    url.searchParams.delete('custom');
    window.history.replaceState({}, '', url.toString());
    const tierName = tierOrder === 1 ? 'Essential' : tierOrder === 3 ? 'Premium' : 'Signature';
    toast.success(`Switched to ${tierName} tier preset.`);
  };

  const handleSwitchToCustomPlan = () => {
    setIsCustomPlan(true);
    setPreferredPackageId(null);
    setUnselectedIncludedIds([]);
    setSelectedUpgradeIds([]);
    setServiceDurationOverrides({});
    setServiceQuantityOverrides({});
    setCustomAlbumSheets(defaultSheetsForTier);
    setShootSetting(null);
    setIsEditingIntake(false);
    setIsOrderModalOpen(false);

    const url = new URL(window.location.href);
    url.searchParams.set('custom', '1');
    ['package', 'tier', 'guests', 'removed', 'addons', 'shootSetting'].forEach((key) =>
      url.searchParams.delete(key)
    );
    window.history.replaceState({}, '', url.toString());
    toast.success('Custom Plan selected. Choose the services you need.');
  };

  const handleToggleBaseIncluded = (id: string) => {
    const next = unselectedIncludedIds.includes(id)
      ? unselectedIncludedIds.filter((item) => item !== id)
      : [...unselectedIncludedIds, id];
    setUnselectedIncludedIds(next);
    const removedKeys = next.map((i) => i.replace('inc-', ''));
    updateUrlParams(
      activeEventId,
      activePlan,
      activeGuests,
      selectedTierOrder,
      removedKeys,
      selectedUpgradeIds
    );
  };

  const handleToggleUpgrade = (id: string) => {
    const removingUpgrade = selectedUpgradeIds.includes(id);
    const next = removingUpgrade
      ? selectedUpgradeIds.filter((item) => item !== id)
      : [...selectedUpgradeIds, id];
    setSelectedUpgradeIds(next);
    if (removingUpgrade) {
      setServiceQuantityOverrides((current) => {
        const nextOverrides = { ...current };
        delete nextOverrides[id];
        return nextOverrides;
      });
    }
    const removedKeys = unselectedIncludedIds.map((i) => i.replace('inc-', ''));
    updateUrlParams(
      activeEventId,
      activePlan,
      activeGuests,
      selectedTierOrder,
      removedKeys,
      next
    );
  };

  const handleResetToDefault = () => {
    setUnselectedIncludedIds([]);
    setSelectedUpgradeIds([]);
    setCustomAlbumSheets(defaultSheetsForTier);
    setServiceQuantityOverrides({});
    updateUrlParams(
      activeEventId,
      activePlan,
      activeGuests,
      selectedTierOrder,
      [],
      []
    );
    toast.success(isCustomPlan ? 'Cleared custom plan selections.' : 'Reset package to standard preset.');
  };

  const renderServiceQuantityControl = (
    serviceSlug: string,
    serviceName: string,
    quantity: number,
    unitLabel: string
  ) => {
    const minimum = getServiceMinimum(serviceSlug);
    const displayUnit =
      quantity > 1 && unitLabel && !unitLabel.endsWith('s')
        ? `${unitLabel}s`
        : unitLabel || 'units';

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C5B378]/15 pt-2">
        <span className="text-[10px] text-[#D8C78E]">{serviceName} quantity</span>
        <div
          className="flex items-center rounded border border-[#C5B378]/40 bg-[#072421]"
          aria-label={`${serviceName} quantity`}
        >
          <button
            type="button"
            disabled={quantity <= minimum}
            onClick={() =>
              setServiceQuantityOverrides((current) => ({
                ...current,
                [serviceSlug]: Math.max(minimum, quantity - 1),
              }))
            }
            className="px-2.5 py-0.5 text-[#D8C78E] hover:bg-[#114A45] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed text-xs font-bold"
            aria-label={`Decrease ${serviceName} quantity`}
          >
            −
          </button>
          <span
            className="min-w-[72px] border-x border-[#C5B378]/30 px-2.5 py-0.5 text-center font-mono text-xs font-bold text-white"
            aria-live="polite"
          >
            {quantity} {displayUnit}
          </span>
          <button
            type="button"
            disabled={quantity >= 1000}
            onClick={() =>
              setServiceQuantityOverrides((current) => ({
                ...current,
                [serviceSlug]: Math.min(1000, quantity + 1),
              }))
            }
            className="px-2.5 py-0.5 text-[#D8C78E] hover:bg-[#114A45] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed text-xs font-bold"
            aria-label={`Increase ${serviceName} quantity`}
          >
            +
          </button>
        </div>
      </div>
    );
  };

  const toggleCameraExpanded = (id: string) => {
    setExpandedCameraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleShareLink = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      toast.success('Custom proposal link copied! Ready to share with family.');
    } else {
      toast.info('Share URL: ' + url);
    }
  };

  // Human-readable labels
  const planShortLabel = activePlan === 'full' ? 'Full-Day (1.5–2d)' : 'Half-Day (6h)';

  const guestsShortLabel =
    activeGuests === 'intimate'
      ? '<200 Guests'
      : activeGuests === 'grand'
      ? '>600 Guests'
      : '200-600 Guests';

  // Build WhatsApp payload
  const buildWhatsAppMessage = () => {
    const lines = [
      `Vanakkam GK Studios! 📸`,
      `Here is our tailored proposal for our celebration:`,
      ``,
      `✨ Event: ${currentEvent?.name || 'Celebration'}`,
      `📦 Base Plan: ${basePackage?.name || 'Custom Plan'} (${formatINR(basePackage?.price || 0)})`,
    ];
    if (requiresShootSetting) {
      lines.splice(4, 0, `📋 Shoot setting: ${selectedShootSetting || 'To be confirmed'}`);
    } else if (!isCustomPlan) {
      lines.splice(4, 0, `📋 Guest count: ${guestsShortLabel}`);
    }

    if (customizedModifications.length > 0) {
      lines.push(``);
      lines.push(`🛠️ Custom Adjustments:`);
      customizedModifications.forEach((m) => {
        lines.push(`  • ${m.label} (${m.badge})`);
      });
    }

    lines.push(``);
    lines.push(`💰 Total Investment: ${formatINR(finalPrice)}`);

    if (clientName.trim()) lines.push(`👤 Client: ${clientName.trim()}`);
    if (phone.trim()) lines.push(`📞 Phone: ${phone.trim()}`);

    if (eventDate) {
      lines.push(`📅 Event start: ${eventDate}${eventStartTime ? ` at ${eventStartTime}` : ''}`);
      if (endDate || eventEndTime) {
        lines.push(
          `📅 Event end: ${endDate || eventDate}${eventEndTime ? ` at ${eventEndTime}` : ''}`
        );
      }
    } else {
      lines.push(`📅 Event start: To be finalized`);
    }

    if (venue.trim()) lines.push(`📍 Venue: ${venue.trim()}`);

    lines.push(``);
    lines.push(`Please confirm our date availability and next steps.`);
    return lines.join('\n');
  };

  const handleWhatsAppSend = () => {
    if (requiresShootSetting && !shootSetting) {
      toast.error('Please select Indoor, Outdoor, or Indoor & Outdoor.');
      return;
    }
    const message = buildWhatsAppMessage();
    const url = buildWhatsAppUrl(STUDIO_INFO.phone, message);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleWhatsAppInquiry = async () => {
    if (!validateProposalDetails()) return;

    const message = buildWhatsAppMessage();
    const url = buildWhatsAppUrl(STUDIO_INFO.phone, message);
    window.open(url, '_blank', 'noopener,noreferrer');

    setIsSubmitting(true);
    try {
      if (rawProposalToken) {
        await saveProposalToInquiry('client');
        toast.success('Your updated proposal has been sent to the studio.');
      } else {
        await submitBooking({
          ...buildProposalUpdate(true),
          status: 'Pending',
        });
        toast.success('Inquiry sent. We will check date availability shortly.');
      }
      setIsSubmitted(true);
    } catch (error) {
      console.error('Failed to store WhatsApp inquiry:', error);
      toast.error(error instanceof Error ? error.message : 'Could not save your inquiry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildProposalUpdate = (acceptedTerms = false): BookingProposalUpdate => {
    const customNotes = customizedModifications.map((mod) => `${mod.label} (${mod.badge})`).join(', ');
    const startNote = `Start: ${eventDate}${eventStartTime ? ` ${eventStartTime}` : ''}`;
    const endNote =
      endDate || eventEndTime
        ? `End: ${endDate || eventDate}${eventEndTime ? ` ${eventEndTime}` : ''}`
        : '';
    const combinedNotes = [
      `Proposal for ${currentEvent?.name || 'Event'} (${planShortLabel}${
        requiresShootSetting || isCustomPlan ? '' : `, ${guestsShortLabel}`
      })`,
      requiresShootSetting ? `Shoot setting: ${selectedShootSetting}` : '',
      startNote,
      endNote,
      `Base Package: ${basePackage?.name} (${formatINR(basePackage?.price || 0)})`,
      customNotes ? `Customizations: ${customNotes}` : '',
      `Estimated Total: ${formatINR(finalPrice)}`,
    ]
      .filter(Boolean)
      .join(' | ');

    const requestedServiceBySlug: Record<string, BookingServiceOption> = {
      'traditional-camera': 'Traditional Camera',
      'traditional-video': 'Traditional Video',
      'candid-photography': 'Candid Camera',
      'candid-photography-standard': 'Candid Camera',
      'candid-cinematography': 'Candid Video',
      'drone-aerial-coverage': 'Drone',
      'led-wall': 'LED Wall',
      'led-tv': 'TV',
    };
    const requestedServices = [
      ...new Set(
        customizedActiveServiceItems
          .map((item) => requestedServiceBySlug[item.serviceSlug])
          .filter((service): service is BookingServiceOption => Boolean(service))
      ),
    ];
    const { snapshots: optedServicesSnapshot } = calculateCustomizedEventPrice(
      customizedActiveServiceItems,
      services,
      durationTier
    );
    const snapshot: PackageSnapshot = {
      id: basePackage?.id || 'pkg-custom',
      name: basePackage?.name || 'Custom Proposal',
      price: finalPrice,
      duration: basePackage?.duration,
      deliverables: basePackage?.deliverables,
      snapshotAt: new Date().toISOString(),
      basePackageName: basePackage?.name,
      basePrice: basePackage?.price,
      selectedTier: basePackage?.sortOrder ?? 2,
      customizerState: {
        additions: customizedModifications.filter((mod) => !mod.isDeduction).map((mod) => mod.label),
        exclusions: customizedModifications.filter((mod) => mod.isDeduction).map((mod) => mod.label),
        netAdjustment: totalDelta,
        liveTotal: finalPrice,
        excludedIncludedIds: unselectedIncludedIds,
        selectedUpgradeIds,
        serviceDurationOverrides,
        albumSheets: customAlbumSheets,
        eventId: currentEvent?.id,
        plan: activePlan === 'full' ? 'full' : 'half',
        ...(isCustomPlan ? {} : { guests: activeGuests }),
        shootSetting: requiresShootSetting ? shootSetting || undefined : undefined,
      },
    };

    return {
      clientName: clientName.trim(),
      phone: phone.trim(),
      eventType: (currentEvent?.name || 'Weddings') as EventCategory,
      preferredDate: eventDate,
      ...(endDate ? { endDate } : {}),
      ...(eventStartTime ? { eventTime: eventStartTime } : {}),
      ...(eventEndTime ? { eventEndTime } : {}),
      venue: venue.trim(),
      packageId: basePackage?.id || 'pkg-custom',
      packageName: `${basePackage?.name || 'Custom Proposal'} (Total: ${formatINR(finalPrice)})`,
      quotedAmount: finalPrice,
      requestedServices,
      durationTier,
      optedServices: optedServicesSnapshot,
      totalAmount: finalPrice,
      notes: combinedNotes,
      ...(acceptedTerms
        ? {
            termsAccepted: true,
            termsAcceptedAt: new Date().toISOString(),
            termsVersion: '1.0',
          }
        : {}),
      packageSnapshot: snapshot,
    };
  };

  const saveProposalToInquiry = async (
    actor: 'admin' | 'client',
    acceptedTerms = actor === 'client'
  ): Promise<ProposalBookingView> => {
    if (!rawProposalToken) throw new Error('Proposal link is missing.');
    const response = await fetch(`/api/proposals/${encodeURIComponent(rawProposalToken)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actor,
        proposal: buildProposalUpdate(acceptedTerms),
      }),
    });
    const result = (await response.json()) as { booking?: ProposalBookingView; error?: string };
    if (!response.ok || !result.booking) {
      throw new Error(result.error || 'Could not save this proposal.');
    }
    setProposalInquiry(result.booking);
    await refreshStudio();
    return result.booking;
  };

  const validateProposalDetails = () => {
    if (requiresShootSetting && !shootSetting) {
      toast.error('Please select Indoor, Outdoor, or Indoor & Outdoor.');
      return false;
    }
    if (!clientName.trim() || !phone.trim() || !eventDate || !venue.trim()) {
      toast.error('Please fill in your name, phone, date, and venue.');
      return false;
    }
    if (endDate && endDate < eventDate) {
      toast.error('Event end date cannot be before the start date.');
      return false;
    }
    if (
      (!endDate || endDate === eventDate) &&
      eventStartTime &&
      eventEndTime &&
      eventEndTime <= eventStartTime
    ) {
      toast.error('Event end time must be after the start time.');
      return false;
    }
    return true;
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateProposalDetails()) return;

    setIsTermsModalOpen(true);
  };

  const handleAcceptAndSubmitProposal = async () => {
    setIsSubmitting(true);
    try {
      if (rawProposalToken) {
        await saveProposalToInquiry('client');
        setIsSubmitted(true);
        toast.success('Your updated proposal has been sent to the studio for review.');
      } else {
        await submitBooking({
          ...buildProposalUpdate(true),
          status: 'Pending',
        });
        setIsSubmitted(true);
        toast.success('Inquiry submitted! We will check date availability shortly.');
      }
      setIsTermsModalOpen(false);
    } catch (err) {
      console.error('Failed to submit proposal:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to submit online. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminProposalSave = async () => {
    if (!rawProposalToken) return;
    if (!validateProposalDetails()) return;
    setIsSubmitting(true);
    try {
      const savedBooking = await saveProposalToInquiry('admin');
      toast.success('Proposal saved to this inquiry. You can now share the client link.');
      router.replace(`/admin?manageInquiry=${encodeURIComponent(savedBooking.id)}`);
    } catch (error) {
      console.error('Failed to save admin proposal:', error);
      toast.error(error instanceof Error ? error.message : 'Could not save the proposal.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const proposalIsClosed =
    proposalInquiry?.status === 'Declined' ||
    (proposalInquiry?.status === 'Confirmed' && !isAdminProposalMode);

  if (rawProposalToken && !proposalLoadError && (isProposalLoading || !proposalHydrated)) {
    return (
      <div className="min-h-screen bg-[#072421] flex flex-col items-center justify-center gap-3 text-[#D8C78E]">
        <Loader2 className="h-8 w-8 animate-spin" />
        <p className="text-xs uppercase tracking-widest font-semibold text-[#E6ECEB]/70">
          Loading your proposal...
        </p>
      </div>
    );
  }

  if (rawProposalToken && proposalLoadError) {
    return (
      <div className="min-h-screen bg-[#072421] flex flex-col items-center justify-center gap-4 px-6 text-center text-[#E6ECEB]">
        <h1 className="font-serif text-2xl font-bold text-white">Proposal unavailable</h1>
        <p className="max-w-md text-sm text-[#E6ECEB]/70">{proposalLoadError}</p>
        <Button type="button" onClick={() => router.push('/')} className="bg-[#C5B378] text-[#072421]">
          Return to home
        </Button>
      </div>
    );
  }

  return (
    <div className="proposal-page-scale min-h-screen bg-[#072421] text-[#E6ECEB] selection:bg-[#C5B378]/30 selection:text-white pb-24 lg:pb-12">
      {/* ─── Top Minimal Bar ─── */}
      <header className="sticky top-0 z-40 bg-[#072421]/95 backdrop-blur-md border-b border-[#C5B378]/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <Link
            href="/#packages"
            onClick={() => setIsReturningToStudio(true)}
            aria-busy={isReturningToStudio}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D8C78E] hover:text-white transition-colors"
          >
            {isReturningToStudio ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowLeft className="h-4 w-4" />
            )}
            <span>{isReturningToStudio ? 'Returning to studio...' : 'Studio Home'}</span>
          </Link>

          <div className="flex items-center gap-2">
            {isAdminProposalMode ? (
              <>
                <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wide text-[#D8C78E]">
                  Admin proposal editor
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAdminProposalSave}
                  disabled={isSubmitting || proposalIsClosed}
                  className="h-8 bg-[#C5B378] px-3 text-xs font-bold text-[#061E1C]"
                >
                  {isSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                  Save Proposal
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleShareLink}
                className="gap-1.5 border-[#C5B378]/40 text-[#D8C78E] hover:bg-[#C5B378]/15 text-xs h-8 px-3"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share Quote</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {rawProposalToken && proposalInquiry && (
          <div className="rounded-sm border border-[#C5B378]/35 bg-[#0E423E] px-4 py-3 text-xs text-[#E6ECEB]/85">
            {isAdminProposalMode
              ? `Editing proposal for ${proposalInquiry.clientName}. Save changes here to update the booking plan and services.`
              : `Proposal for ${proposalInquiry.clientName}. Update the plan and send it back to GK STUDIOS for review.`}
            {proposalIsClosed && (
              <span className="ml-1 font-semibold text-amber-200">
                This inquiry is {proposalInquiry.status.toLowerCase()} and can no longer be changed.
              </span>
            )}
          </div>
        )}
        {/* ─── 3. Fallback / Direct Intake Mode (Rendered when no query params or when editing) ─── */}
        <AnimatePresence>
          {isEditingIntake && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="rounded-sm border-2 border-[#D8C78E]/60 bg-[#0E423E] p-4 sm:p-6 space-y-5 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-[#C5B378]/20 pb-3">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#D8C78E] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    Interactive Proposal Selector
                  </span>
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-white">
                    Choose Your Event Details
                  </h3>
                </div>

                {hasQueryParams && (
                  <button
                    type="button"
                    onClick={() => setIsEditingIntake(false)}
                    className="text-xs text-[#E6ECEB]/70 hover:text-white flex items-center gap-1 bg-[#061E1C] px-2.5 py-1 rounded border border-[#C5B378]/30"
                  >
                    <span>Close</span>
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Question 1: Milestone Event */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-[#D8C78E]">
                  1. Choose your event
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-1">
                  {activeEvents.map((ev) => {
                      const isSelected = activeEventId === ev.id;
                      const icon = CATEGORY_ICONS[ev.category] || <Sparkles className="h-3.5 w-3.5" />;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setActiveEventId(ev.id)}
                          className={`flex items-center justify-between text-left p-2.5 rounded border text-xs transition-all ${
                            isSelected
                              ? 'border-[#D8C78E] bg-[#114A45] text-white font-semibold shadow ring-1 ring-[#D8C78E]'
                              : 'border-[#C5B378]/20 bg-[#092E2B]/80 text-[#E6ECEB]/80 hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            {icon}
                            <span className="truncate">{ev.name}</span>
                          </span>
                          {isSelected && <Check className="h-3.5 w-3.5 text-[#D8C78E] shrink-0 ml-1" />}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Question 2: Shoot setting when relevant; guest count is not needed for a custom plan */}
              {requiresShootSetting ? (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#D8C78E]">
                    2. Where will the shoot take place?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {SHOOT_SETTING_OPTIONS.map((option) => {
                      const isSelected = shootSetting === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setShootSetting(option.id)}
                          className={`p-3 rounded border text-xs text-left transition-all ${
                            isSelected
                              ? 'border-[#D8C78E] bg-[#114A45] text-white font-semibold ring-1 ring-[#D8C78E]'
                              : 'border-[#C5B378]/20 bg-[#092E2B]/80 text-[#E6ECEB]/80 hover:text-white'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : !isCustomPlan ? (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#D8C78E]">
                    2. Expected Guest Count
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {GUEST_SCALES.map((scale) => {
                      const isSelected = activeGuests === scale.id;
                      return (
                        <button
                          key={scale.id}
                          type="button"
                          onClick={() => setActiveGuests(scale.id)}
                          className={`flex items-center justify-between p-3 rounded border text-xs transition-all ${
                            isSelected
                              ? 'border-[#D8C78E] bg-[#114A45] text-white font-semibold ring-1 ring-[#D8C78E]'
                              : 'border-[#C5B378]/20 bg-[#092E2B]/80 text-[#E6ECEB]/80 hover:text-white'
                          }`}
                        >
                          <span>{scale.label}</span>
                          <span className="text-[10px] text-[#D8C78E] font-bold">{scale.badge}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  onClick={() => {
                    if (requiresShootSetting && !shootSetting) {
                      toast.error('Please select Indoor, Outdoor, or Indoor & Outdoor.');
                      return;
                    }
                    setIsEditingIntake(false);
                    if (isCustomPlan) {
                      const url = new URL(window.location.href);
                      url.searchParams.set('event', activeEventId);
                      if (requiresShootSetting && shootSetting) {
                        url.searchParams.set('shootSetting', shootSetting);
                      }
                      window.history.replaceState({}, '', url.toString());
                      toast.success('Updated custom plan details.');
                      return;
                    }
                    const targetTier = activePlan === 'full' || activeGuests === 'grand' ? 3 : 2;
                    setSelectedTierOrder(targetTier);
                    setUnselectedIncludedIds([]);
                    setSelectedUpgradeIds([]);
                    updateUrlParams(
                      activeEventId,
                      activePlan,
                      activeGuests,
                      targetTier,
                      [],
                      []
                    );
                    toast.success('Updated proposal parameters!');
                  }}
                  className="bg-gradient-to-r from-[#C5B378] to-[#D8C78E] text-[#061E1C] font-bold px-6 py-2 text-xs"
                >
                  <span>
                    {isCustomPlan ? 'Save Custom Plan Details →' : 'View Customized Proposal →'}
                  </span>
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Top Header Bar ─── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#C5B378]/15">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {currentEvent?.name || 'Milestone'} Proposal
            </h1>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E423E] border border-[#C5B378]/30 px-3 py-1 text-xs text-[#E6ECEB]/90 font-medium">
              <span>
                {requiresShootSetting
                  ? selectedShootSetting || 'Select Shoot Setting'
                  : isCustomPlan
                    ? 'Custom Plan'
                    : guestsShortLabel}
              </span>
            </span>

            <button
              type="button"
              onClick={() => setIsEditingIntake((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#D8C78E] hover:text-white underline underline-offset-4 ml-1 transition-colors"
            >
              <Sliders className="h-3 w-3" />
              <span>
                {isEditingIntake
                  ? 'Hide Questions'
                  : isCustomPlan
                    ? 'Edit Event Details ▾'
                    : 'Edit Intake ▾'}
              </span>
            </button>
          </div>
        </div>

        {/* ─── Split Screen Layout: Left 65% / Right 35% Sticky ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* ══════════ LEFT COLUMN (65% on Desktop) ══════════ */}
          <div className="lg:col-span-8 space-y-6">
            {/* ─── 2. Interactive Bilingual Camera Styles, Crew & Albums Showcase ─── */}
            <CameraDemoShowcaseSection />

            {/* ─── Instant Tier Switcher Bar (Essential / Signature / Premium) ─── */}
            {isLoading && eventPackages.length === 0 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="h-24 rounded border border-[#C5B378]/20 bg-[#092E2B]/80 animate-pulse" />
                  <div className="h-24 rounded border border-[#C5B378]/20 bg-[#092E2B]/80 animate-pulse" />
                  <div className="h-24 rounded border border-[#C5B378]/20 bg-[#092E2B]/80 animate-pulse" />
                </div>
                <PackageCardSkeleton />
              </div>
            )}

            {eventPackages.length > 0 && !isCustomPlan && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#D8C78E] flex items-center gap-1.5">
                    <Crown className="h-3.5 w-3.5 text-[#D8C78E]" />
                    Choose Base Package Tier
                  </span>
                  <span className="text-[11px] text-[#E6ECEB]/60">
                    Switch preset instantly • Customize deliverables below
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {eventPackages.map((pkg) => {
                    const order = pkg.sortOrder ?? 2;
                    const isSelected = order === selectedTierOrder;
                    const isRecommended = order === intakeRecommendedTier;
                    const tierName = order === 1 ? 'Essential' : order === 3 ? 'Premium' : 'Signature';
                    const fallbackTagline =
                      order === 1
                        ? 'Traditional Only'
                        : order === 3
                        ? 'All-Inclusive Cinema & Drone'
                        : 'Traditional + Candid';

                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => handleSwitchTier(order)}
                        className={`relative flex flex-col justify-between p-3.5 sm:p-4 rounded-sm border text-left transition-all ${
                          isSelected
                            ? 'border-[#D8C78E] bg-[#114A45] shadow-[0_4px_20px_rgba(216,199,142,0.25)] ring-2 ring-[#D8C78E]'
                            : 'border-[#C5B378]/25 bg-[#092E2B]/80 hover:border-[#D8C78E]/60 hover:bg-[#0E423E]'
                        }`}
                      >
                        {isRecommended && (
                          <div className="absolute -top-2.5 right-3">
                            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#C5B378] to-[#D8C78E] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#061E1C] shadow-sm">
                              <Sparkles className="h-2.5 w-2.5" />
                              Recommended for You
                            </span>
                          </div>
                        )}

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`text-xs font-bold uppercase tracking-wider ${
                                isSelected ? 'text-[#F4E8C1]' : 'text-[#D8C78E]'
                              }`}
                            >
                              {tierName}
                            </span>
                            {isSelected && <Check className="h-3.5 w-3.5 text-[#D8C78E]" />}
                          </div>

                          <p className="font-serif text-lg sm:text-xl font-bold text-white tracking-tight">
                            {formatINR(pkg.price)}
                          </p>

                          <p className="text-[11px] text-[#E6ECEB]/70 truncate">
                            {pkg.audience ? pkg.audience.split('—')[0].trim() : fallbackTagline}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleSwitchToCustomPlan}
                    className="relative flex flex-col justify-between rounded-sm border border-[#C5B378]/25 bg-[#092E2B]/80 p-3.5 text-left transition-all hover:border-[#D8C78E]/60 hover:bg-[#0E423E] sm:p-4"
                  >
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#D8C78E]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Custom Plan
                      </span>
                      <p className="font-serif text-lg font-bold text-white">Choose services</p>
                      <p className="text-[11px] text-[#E6ECEB]/70">
                        Start with everything unchecked.
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* ─── 1. Unified "Included + Add-ons" Checkable Configurator ─── */}
            {basePackage && (
              <div className="rounded-sm border-2 border-[#D8C78E] bg-[#0E423E] p-5 sm:p-6 space-y-5 shadow-[0_12px_36px_rgba(216,199,142,0.15)]">
                {/* Header with Custom Plan Detection */}
                <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#C5B378]/20 pb-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#D8C78E]">
                        {isCustomPlan
                          ? 'Custom Plan'
                          : basePackage.sortOrder === intakeRecommendedTier
                            ? 'Recommended Plan'
                            : 'Active Plan'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#072421] border border-[#D8C78E]/40 px-2 py-0.5 text-[10px] font-bold text-[#D8C78E]">
                        {isCustomPlan
                          ? 'Select Services'
                          : basePackage.sortOrder === 3
                            ? '👑 Royal Tier'
                            : basePackage.sortOrder === 1
                              ? '✨ Essential Tier'
                              : '⭐ Signature Tier'}
                      </span>
                      {isCustomModified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C5B378]/20 border border-[#D8C78E]/50 px-2 py-0.5 text-[10px] font-bold text-[#D8C78E]">
                          {isCustomPlan ? 'Custom Plan' : 'Custom Plan Modified'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#072421]/60 border border-[#C5B378]/30 px-2 py-0.5 text-[10px] text-[#E6ECEB]/70">
                          Package Preset
                        </span>
                      )}
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white">
                      {basePackage.name}
                    </h2>
                  </div>

                  <div className="text-right flex flex-col items-end">
                    <span className="text-[10px] uppercase font-bold text-[#D8C78E]">
                      Estimated Plan Total
                    </span>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-tight">
                      {formatINR(finalPrice)}
                    </p>
                    {hasCustomChanges ? (
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-[#E6ECEB]/70 font-mono">
                          Base: {formatINR(basePackage.price)}
                        </span>
                        <span className="text-[#C5B378]/40">•</span>
                        <button
                          type="button"
                          onClick={handleResetToDefault}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D8C78E] hover:text-white transition-colors"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          <span>Reset</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-[#E6ECEB]/50 mt-0.5">
                        {isCustomPlan ? 'No services selected yet' : 'Base standard package'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Scannable At-a-Glance Icon Chips (Reflects live active coverage dynamically) */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {activeChips.map((chip) => (
                    <div
                      key={chip.id}
                      className="flex items-center gap-1.5 rounded-sm bg-[#061E1C]/70 border border-[#C5B378]/25 px-2.5 py-1.5 text-xs transition-colors"
                    >
                      {chip.icon}
                      <span className="font-medium text-white">{chip.label}</span>
                      {chip.isAdded && (
                        <span className="ml-1 text-[9px] font-extrabold uppercase tracking-wider bg-[#D8C78E] text-[#061E1C] px-1.5 py-0.5 rounded-full shadow-sm">
                          Added
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Deliverables Breakdown Collapsible */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setIsDeliverablesOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D8C78E] hover:text-white transition-colors"
                  >
                    <span>
                      {isDeliverablesOpen
                        ? 'Hide full deliverable breakdown'
                        : 'View full deliverable breakdown ▾'}
                    </span>
                    {isDeliverablesOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>

                  <AnimatePresence>
                    {isDeliverablesOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden pt-3 space-y-2.5 text-xs"
                      >
                        {/* Live Custom Modifications Summary */}
                        {customizedModifications.length > 0 && (
                          <div className="rounded-sm border border-[#D8C78E]/40 bg-[#114A45]/80 p-3 space-y-2 shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#D8C78E] flex items-center gap-1.5">
                                <Sparkles className="h-3 w-3" />
                                Your Custom Modifications
                              </span>
                              <span className="text-[10px] text-[#F4E8C1] font-mono font-bold">
                                Net:{' '}
                                {totalDelta > 0
                                  ? `+${formatINR(totalDelta)}`
                                  : formatINR(totalDelta)}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {customizedModifications.map((mod) => (
                                <div
                                  key={mod.id}
                                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-[11px] border ${
                                    mod.isDeduction
                                      ? 'border-amber-400/30 bg-[#061E1C]/60 text-amber-200'
                                      : 'border-[#D8C78E]/30 bg-[#061E1C]/60 text-[#D8C78E]'
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5 font-medium truncate">
                                    {mod.isDeduction ? (
                                      <Minus className="h-3 w-3 text-amber-400 shrink-0" />
                                    ) : (
                                      <Plus className="h-3 w-3 text-[#D8C78E] shrink-0" />
                                    )}
                                    <span className="truncate">{mod.label}</span>
                                  </span>
                                  <span className="font-mono font-bold shrink-0 ml-2">
                                    {mod.badge}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Standard Base Deliverables */}
                        {proposalDeliverables.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 rounded-sm bg-[#061E1C]/40 border border-[#C5B378]/15 px-3 py-2"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#D8C78E] shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold text-[#D8C78E] uppercase text-[10px] mr-1.5">
                                {item.category}:
                              </span>
                              <span className="text-white">{item.text}</span>
                            </div>
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* ─── Unified Interactive Checklist: Base Inclusions + Upgrades ─── */}
                <div className="pt-2 border-t border-[#C5B378]/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#D8C78E] block">
                        Interactive Plan Configurator
                      </span>
                      <p className="text-[11px] text-[#E6ECEB]/70">
                        {isCustomPlan
                          ? 'All services start unchecked. Select each service you want included.'
                          : 'Default included features are checked. Uncheck any item to apply deductions, or check upgrades below.'}
                      </p>
                    </div>

                    {hasCustomChanges && (
                      <button
                        type="button"
                        onClick={handleResetToDefault}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D8C78E] hover:text-white transition-colors bg-[#061E1C] border border-[#C5B378]/30 px-2.5 py-1 rounded"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {/* A. Base Included Features (Default Checked) */}
                    {baseIncludedElements.map((el) => {
                      const isChecked = !unselectedIncludedIds.includes(el.id);
                      const featureKey = el.featureKey as keyof PackageIncludedFeatures;
                      const featureServiceSlugs = getPackageFeatureServiceSlugs(
                        basePackage,
                        services,
                        featureKey
                      );
                      const featureServiceSlug =
                        featureServiceSlugs[0] ||
                        FEATURE_SERVICE_SLUGS[featureKey].find((slug) =>
                          services.some((service) => service.slug === slug)
                        );
                      const featureService = services.find(
                        (service) => service.slug === featureServiceSlug
                      );
                      const featureItems =
                        basePackage?.includedServices?.filter((item) =>
                          featureServiceSlugs.includes(item.serviceSlug)
                        ) || [];
                      const getFeatureServiceQuantity = (
                        serviceSlug: string,
                        packageQuantity: number
                      ) =>
                        serviceSlug === albumServiceSlug
                          ? customAlbumSheets
                          : serviceSlug === traditionalCameraSlug
                            ? traditionalCameraQuantity
                            : getServiceQuantity(serviceSlug, packageQuantity);
                      const featureItem = featureItems[0];
                      const featureServiceNames = Array.from(
                        new Set(
                          featureItems
                            .filter((item) => item.quantity > 0)
                            .map((item) => {
                              const service = services.find(
                                (candidate) => candidate.slug === item.serviceSlug
                              );
                              return service
                                ? `${service.name} × ${getFeatureServiceQuantity(item.serviceSlug, item.quantity)}`
                                : undefined;
                            })
                            .filter((name): name is string => Boolean(name))
                        )
                      );
                      const featureDisplayName =
                        featureServiceNames.join(' + ') || featureService?.name || el.label;
                      const featureDurationTier =
                        serviceDurationOverrides[featureServiceSlug || ''] ??
                        featureItem?.durationTier ??
                        basePackage?.durationTier ??
                        durationTier;
                      const featureLivePrice = featureItems.length
                        ? featureItems.reduce((total, item) => {
                            const itemTier =
                              serviceDurationOverrides[item.serviceSlug] ??
                              item.durationTier ??
                              basePackage?.durationTier ??
                              durationTier;
                            const quantity = isChecked
                              ? getFeatureServiceQuantity(item.serviceSlug, item.quantity)
                              : item.quantity;
                            return total + getServiceCost(item.serviceSlug, quantity, itemTier);
                          }, 0)
                        : featureServiceSlug
                          ? getServiceCost(
                              featureServiceSlug,
                              isChecked
                                ? getFeatureServiceQuantity(featureServiceSlug, 1)
                                : 1,
                              featureDurationTier
                            )
                          : null;
                      const quantityItems =
                        featureItems.length > 0
                          ? featureItems.filter((item) => item.quantity > 0)
                          : featureServiceSlug
                            ? [
                                {
                                  serviceSlug: featureServiceSlug,
                                  quantity:
                                    featureKey === 'printedAlbum'
                                      ? customAlbumSheets
                                      : featureKey === 'traditionalPhoto'
                                        ? traditionalCameraQuantity
                                        : 1,
                                },
                              ]
                            : [];
                      return (
                        <div
                          key={el.id}
                          className={`group flex flex-col gap-2 px-3.5 py-2.5 rounded-sm border transition-all duration-200 ${
                            isChecked
                              ? 'border-[#C5B378]/40 bg-[#061E1C]/90 hover:border-[#D8C78E]'
                              : 'border-rose-500/40 bg-rose-950/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleBaseIncluded(el.id)}
                              className="flex-1 flex items-center gap-2.5 text-left"
                            >
                              <div
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                                  isChecked
                                    ? 'border-[#D8C78E] bg-[#D8C78E] text-[#061E1C]'
                                    : 'border-rose-400 bg-transparent text-rose-300'
                                }`}
                              >
                                {isChecked ? (
                                  <Check className="h-3 w-3 stroke-[3]" />
                                ) : (
                                  <Minus className="h-3 w-3 stroke-[3]" />
                                )}
                              </div>

                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`text-xs font-semibold ${
                                      isChecked
                                        ? 'text-white'
                                        : 'text-rose-200 line-through decoration-rose-400/60'
                                    }`}
                                  >
                                    {featureDisplayName}
                                  </span>
                                </div>
                                {el.description && (
                                  <p className="text-[10px] text-[#E6ECEB]/60 leading-tight">
                                    {el.description}
                                  </p>
                                )}
                              </div>
                            </button>

                            {!(featureKey === 'printedAlbum' && isChecked) && (
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                  isChecked
                                    ? 'bg-[#0E423E] text-[#D8C78E] border border-[#C5B378]/40'
                                    : 'bg-rose-950/60 text-rose-300 border border-rose-500/40'
                                }`}
                              >
                                {isChecked
                                  ? `Included · ${featureLivePrice === null ? 'Rate unavailable' : formatINR(featureLivePrice)}`
                                  : `Deducted: ${featureLivePrice === null ? 'Rate unavailable' : formatINR(featureLivePrice)}`}
                              </span>
                            )}
                          </div>

                          {isChecked && featureService?.pricingType === 'tiered' && featureServiceSlug && (
                            <div className="flex items-center justify-between gap-2 border-t border-[#C5B378]/15 pt-2">
                              <label
                                htmlFor={`proposal-tier-${featureServiceSlug}`}
                                className="text-[10px] text-[#D8C78E]"
                              >
                                {featureService.name} duration
                              </label>
                              <select
                                id={`proposal-tier-${featureServiceSlug}`}
                                value={featureDurationTier === 'threeHours' ? 'halfDay' : featureDurationTier}
                                onChange={(event) =>
                                  setServiceDurationOverrides((current) => ({
                                    ...current,
                                    [featureServiceSlug]: event.target.value as DurationTier,
                                  }))
                                }
                                className="h-7 rounded border border-[#C5B378]/35 bg-[#072421] px-2 text-[10px] text-white"
                              >
                                <option value="halfDay">Half Day</option>
                                <option value="fullDay">Full Day</option>
                              </select>
                            </div>
                          )}

                          {isChecked &&
                            quantityItems
                              .filter((item) => item.serviceSlug !== albumServiceSlug)
                              .map((item) => {
                                const service = services.find(
                                  (candidate) => candidate.slug === item.serviceSlug
                                );
                                if (!service) return null;
                                const quantity =
                                  item.serviceSlug === traditionalCameraSlug
                                    ? traditionalCameraQuantity
                                    : getServiceQuantity(item.serviceSlug, item.quantity);
                                return (
                                  <div key={item.serviceSlug}>
                                    {renderServiceQuantityControl(
                                      item.serviceSlug,
                                      service.name,
                                      quantity,
                                      service.unitLabel
                                    )}
                                  </div>
                                );
                              })}

                          {/* Interactive Album Sheet Stepper (when Album is included) */}
                          {el.featureKey === 'printedAlbum' && isChecked && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C5B378]/15 mt-0.5">
                              <span className="text-[11px] text-[#D8C78E] font-medium flex items-center gap-1.5">
                                <BookOpen className="h-3.5 w-3.5" />
                                Quantity:
                              </span>
                              <div className="flex items-center gap-2">
                                <div className="flex items-center rounded border border-[#C5B378]/40 bg-[#072421]">
                                  <button
                                    type="button"
                                    disabled={customAlbumSheets <= 1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCustomAlbumSheets((s) => Math.max(1, s - 1));
                                    }}
                                    className="px-2.5 py-0.5 text-[#D8C78E] hover:bg-[#114A45] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-xs font-bold"
                                    title="Decrease album sheets"
                                  >
                                    −
                                  </button>
                                  <span className="px-2.5 py-0.5 font-bold text-white text-xs font-mono border-x border-[#C5B378]/30">
                                    {customAlbumSheets} {featureService?.unitLabel || 'sheets'}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={customAlbumSheets >= 1000}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCustomAlbumSheets((s) => Math.min(1000, s + 1));
                                    }}
                                    className="px-2.5 py-0.5 text-[#D8C78E] hover:bg-[#114A45] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-xs font-bold"
                                    title="Increase album sheets"
                                  >
                                    +
                                  </button>
                                </div>
                                <span className="text-[10px] text-[#E6ECEB]/70 font-mono">
                                  {customAlbumSheets !== defaultSheetsForTier ? (
                                    <span className={customAlbumSheets > defaultSheetsForTier ? 'text-[#D8C78E] font-bold' : 'text-amber-300 font-bold'}>
                                      {albumSheetDelta > 0
                                        ? `+${formatINR(albumSheetDelta)}`
                                        : formatINR(albumSheetDelta)}
                                    </span>
                                  ) : (
                                    'Package quantity'
                                  )}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {baseAdditionalServices.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#D8C78E]/80 block">
                            Other Included Base Services
                          </span>
                          <span className="text-[10px] text-[#E6ECEB]/55">
                            Services included in this package, in addition to the coverage options above.
                          </span>
                        </div>
                        {baseAdditionalServices.map((service) => {
                          const isChecked = !unselectedIncludedIds.includes(service.id);
                          const displayedPrice = isChecked ? service.price : service.basePrice;
                          const priceLabel =
                            displayedPrice === null
                              ? 'Rate unavailable'
                              : formatINR(displayedPrice);

                          return (
                            <div
                              key={service.id}
                              className={`group flex flex-col gap-2 px-3.5 py-2.5 rounded-sm border transition-all duration-200 ${
                                isChecked
                                  ? 'border-[#C5B378]/40 bg-[#061E1C]/90 hover:border-[#D8C78E]'
                                  : 'border-rose-500/40 bg-rose-950/30'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  disabled={service.price === null}
                                  onClick={() => handleToggleBaseIncluded(service.id)}
                                  className="flex-1 flex items-center gap-2.5 text-left disabled:cursor-not-allowed"
                                  aria-label={`${isChecked ? 'Remove' : 'Include'} ${service.label}`}
                                >
                                  <div
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                                      isChecked
                                        ? 'border-[#D8C78E] bg-[#D8C78E] text-[#061E1C]'
                                        : 'border-rose-400 bg-transparent text-rose-300'
                                    }`}
                                  >
                                    {isChecked ? (
                                      <Check className="h-3 w-3 stroke-[3]" />
                                    ) : (
                                      <Minus className="h-3 w-3 stroke-[3]" />
                                    )}
                                  </div>
                                  <div>
                                    <span
                                      className={`text-xs font-semibold ${
                                        isChecked
                                          ? 'text-white'
                                          : 'text-rose-200 line-through decoration-rose-400/60'
                                      }`}
                                    >
                                      {service.label}
                                    </span>
                                    <p className="text-[10px] text-[#E6ECEB]/60 leading-tight">
                                      {service.quantity}
                                      {service.unitLabel ? ` ${service.unitLabel}` : ''}
                                      {service.quantity !== 1 && service.unitLabel && !service.unitLabel.endsWith('s')
                                        ? 's'
                                        : ''}
                                      {service.description ? ` · ${service.description}` : ''}
                                    </p>
                                  </div>
                                </button>
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                    isChecked
                                      ? 'bg-[#0E423E] text-[#D8C78E] border border-[#C5B378]/40'
                                      : 'bg-rose-950/60 text-rose-300 border border-rose-500/40'
                                  }`}
                                >
                                  {isChecked
                                    ? `Included · ${priceLabel}`
                                    : `Deducted: ${priceLabel}`}
                                </span>
                              </div>

                              {isChecked && service.pricingType === 'tiered' && (
                                <div className="flex items-center justify-between gap-2 border-t border-[#C5B378]/15 pt-2">
                                  <label
                                    htmlFor={`proposal-tier-${service.serviceSlug}`}
                                    className="text-[10px] text-[#D8C78E]"
                                  >
                                    {service.label} duration
                                  </label>
                                  <select
                                    id={`proposal-tier-${service.serviceSlug}`}
                                    value={
                                      service.durationTier === 'threeHours'
                                        ? 'halfDay'
                                        : service.durationTier
                                    }
                                    onChange={(event) =>
                                      setServiceDurationOverrides((current) => ({
                                        ...current,
                                        [service.serviceSlug]: event.target.value as DurationTier,
                                      }))
                                    }
                                    className="h-7 rounded border border-[#C5B378]/35 bg-[#072421] px-2 text-[10px] text-white"
                                  >
                                    <option value="halfDay">Half Day</option>
                                    <option value="fullDay">Full Day</option>
                                  </select>
                                </div>
                              )}

                              {isChecked && (
                                <div>
                                  {renderServiceQuantityControl(
                                    service.serviceSlug,
                                    service.label,
                                    service.quantity,
                                    service.unitLabel
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Subtitle for Upgrades */}
                    {availableUpgrades.length > 0 && (
                      <div className="pt-2 pb-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#D8C78E]/80 block">
                          {isCustomPlan
                            ? 'Available Services (select to include)'
                            : 'Available Upgrades & Add-ons (Tap to Add)'}
                        </span>
                        <span className="text-[10px] text-[#E6ECEB]/55">
                          {isCustomPlan
                            ? 'Choose the services you need. Prices update with the selected duration.'
                            : 'Catalog services not included in this package. Prices update with the selected duration.'}
                        </span>
                      </div>
                    )}

                    {/* B. Available Upgrades (Default Unchecked) */}
                    {availableUpgrades.map((el) => {
                      const isChecked = selectedUpgradeIds.includes(el.id);
                      return (
                        <div
                          key={el.id}
                          className={`group flex flex-col gap-2 px-3.5 py-2.5 rounded-sm border transition-all duration-200 ${
                            isChecked
                              ? 'border-[#D8C78E] bg-[#114A45] shadow-[0_2px_12px_rgba(216,199,142,0.15)] ring-1 ring-[#D8C78E]'
                              : 'border-[#C5B378]/20 bg-[#061E1C]/60 hover:border-[#C5B378]/50 hover:bg-[#0E423E]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleUpgrade(el.id)}
                              className="flex-1 flex items-center gap-2.5 text-left"
                            >
                              <div
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                                  isChecked
                                    ? 'border-[#D8C78E] bg-[#D8C78E] text-[#061E1C]'
                                    : 'border-[#C5B378]/40 bg-transparent'
                                }`}
                              >
                                {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                              </div>

                              <div>
                                <span
                                  className={`text-xs font-semibold ${
                                    isChecked ? 'text-white' : 'text-[#E6ECEB]/90 group-hover:text-white'
                                  }`}
                                >
                                  {el.label}
                                </span>
                                <p className="text-[10px] text-[#E6ECEB]/60 leading-tight">
                                  {el.description}
                                </p>
                              </div>
                            </button>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                  isChecked
                                    ? 'bg-[#D8C78E] text-[#061E1C]'
                                    : 'text-[#D8C78E] bg-[#072421] border border-[#C5B378]/30'
                                }`}
                              >
                                +{formatINR(el.priceDelta)}
                              </span>
                              {services.find((service) => service.slug === el.serviceSlug)?.pricingType === 'tiered' && (
                                <select
                                  aria-label={`${el.label} upgrade duration tier`}
                                  value={
                                    (serviceDurationOverrides[el.serviceSlug] ?? el.durationTier) === 'threeHours'
                                      ? 'halfDay'
                                      : serviceDurationOverrides[el.serviceSlug] ?? el.durationTier
                                  }
                                  onChange={(event) =>
                                    setServiceDurationOverrides((current) => ({
                                      ...current,
                                      [el.serviceSlug]: event.target.value as DurationTier,
                                    }))
                                  }
                                  onClick={(event) => event.stopPropagation()}
                                  className="h-7 rounded border border-[#C5B378]/35 bg-[#072421] px-1.5 text-[10px] text-white"
                                >
                                  <option value="halfDay">Half Day</option>
                                  <option value="fullDay">Full Day</option>
                                </select>
                              )}
                            </div>
                          </div>

                          {isChecked && (
                            <div>
                              {renderServiceQuantityControl(
                                el.serviceSlug,
                                el.label,
                                el.quantity,
                                el.unitLabel
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

          </div>

          {/* ══════════ RIGHT COLUMN (35% Sticky Summary Card) ══════════ */}
          <div className="lg:col-span-4 hidden lg:block sticky top-20 space-y-4">
            <div className="rounded-sm border-2 border-[#D8C78E]/60 bg-[#0E423E] p-6 space-y-5 shadow-[0_16px_45px_rgba(4,20,18,0.5)]">
              {/* Total Price */}
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#D8C78E]">
                  Estimated Investment
                </span>
                <div className="flex items-baseline justify-between">
                  <motion.div
                    key={finalPrice}
                    initial={{ scale: 0.96 }}
                    animate={{ scale: 1 }}
                    className="font-serif text-4xl font-bold text-white tracking-tight"
                  >
                    {formatINR(finalPrice)}
                  </motion.div>
                </div>
              </div>

              {/* Compact Breakdown Chip */}
              <div className="rounded-sm bg-[#061E1C]/80 border border-[#C5B378]/20 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between font-medium">
                  <span className="text-white">{basePackage?.name || 'Base Plan'}</span>
                  <span className="text-[#D8C78E]">{formatINR(basePackage?.price || 0)}</span>
                </div>

                {customizedModifications.length > 0 && (
                  <div className="pt-1.5 border-t border-[#C5B378]/15 space-y-1">
                    {customizedModifications.map((m) => (
                      <div key={m.id} className="flex justify-between text-[11px] text-[#E6ECEB]/80">
                        <span className={m.isDeduction ? 'text-rose-200' : 'text-white'}>
                          {m.isDeduction ? '− ' : '+ '}{m.label}
                        </span>
                        <span className={`font-semibold ${m.isDeduction ? 'text-rose-300' : 'text-[#D8C78E]'}`}>
                          {m.badge}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 1-Line SLA Trust Badge */}
              <div className="flex items-center gap-1.5 text-[11px] text-[#D8C78E]">
                <Zap className="h-3.5 w-3.5 shrink-0" />
                <span>48h Sneak Peeks & Dual-Card Safety Included</span>
              </div>

              {/* Primary & Secondary Action CTAs */}
              <div className="space-y-2.5 pt-1">
                <Button
                  type="button"
                  disabled={proposalIsClosed}
                  onClick={isAdminProposalMode ? handleAdminProposalSave : () => setIsOrderModalOpen(true)}
                  className="w-full gap-2 bg-gradient-to-r from-[#C5B378] to-[#D8C78E] text-[#061E1C] font-bold hover:brightness-105 shadow-[0_4px_16px_rgba(216,199,142,0.35)] py-3 text-sm"
                >
                  <span>{isAdminProposalMode ? 'Save Proposal' : rawProposalToken ? 'Send Updated Proposal' : 'Send via WhatsApp'}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ─── F. Sticky Mobile Bottom Bar ─── */}
      <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#061E1C]/95 backdrop-blur-md border-t border-[#C5B378]/30 p-3 shadow-[0_-8px_24px_rgba(0,0,0,0.6)]">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase font-bold text-[#D8C78E] truncate max-w-[130px]">
              {basePackage?.name || currentEvent?.name}
            </p>
            <p className="font-serif text-xl font-bold text-white tracking-tight">
              {formatINR(finalPrice)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              disabled={proposalIsClosed}
              onClick={isAdminProposalMode ? handleAdminProposalSave : () => setIsOrderModalOpen(true)}
              className="gap-1.5 bg-[#25D366] text-[#061E1C] font-bold shadow px-4 py-2 text-xs"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{isAdminProposalMode ? 'Save Proposal' : rawProposalToken ? 'Send Updated Proposal' : 'Send via WhatsApp'}</span>
            </Button>
          </div>
        </div>
      </div>


      {/* ─── Inquiry Drawer / Dialog ─── */}
      <AnimatePresence>
        {isOrderModalOpen && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeOrderModal();
              }
            }}
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/85 p-3 backdrop-blur-sm sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              className="relative flex max-h-[calc(100svh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-sm border border-[#C5B378]/35 bg-[#072421] text-[#E6ECEB] shadow-2xl sm:max-h-[calc(100svh-2rem)]"
            >
              <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#C5B378] to-[#D8C78E]" />

              <div className="min-h-0 flex-1 overflow-y-auto p-6">
              {!isSubmitted ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1 pt-1">
                      <h3 className="font-serif text-2xl font-bold text-white">
                        Package & Date Inquiry
                      </h3>
                      <p className="whitespace-nowrap text-xs text-[#E6ECEB]/80">
                        {currentEvent?.name} · {basePackage?.name} · {formatINR(finalPrice)}
                      </p>
                    </div>
                    {orderModalCloseButton}
                  </div>

                  {!isCustomPlan && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleSwitchToCustomPlan}
                      className="mt-4 w-full gap-2 border-[#C5B378]/40 text-[#F4E8C1] hover:bg-[#114A45]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Choose Custom Plan</span>
                    </Button>
                  )}

                  {/* Form */}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleWhatsAppInquiry();
                    }}
                    className="space-y-3.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-white/90">Name *</label>
                        <input
                          type="text"
                          required
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Your name"
                          className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white placeholder-[#E6ECEB]/40 focus:border-[#D8C78E] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-white/90">Number *</label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="WhatsApp number"
                          className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white placeholder-[#E6ECEB]/40 focus:border-[#D8C78E] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-white/90">Event start date *</label>
                        <input
                          type="date"
                          required
                          value={eventDate}
                          onChange={(e) => setEventDate(e.target.value)}
                          className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white focus:border-[#D8C78E] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-white/90">Event start time</label>
                        <input
                          type="time"
                          value={eventStartTime}
                          onChange={(e) => setEventStartTime(e.target.value)}
                          className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white focus:border-[#D8C78E] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-white/90">Event end date</label>
                        <input
                          type="date"
                          min={eventDate}
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white focus:border-[#D8C78E] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-white/90">Event end time</label>
                        <input
                          type="time"
                          value={eventEndTime}
                          onChange={(e) => setEventEndTime(e.target.value)}
                          className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white focus:border-[#D8C78E] focus:outline-none"
                        />
                      </div>
                    </div>

                    {requiresShootSetting && (
                      <fieldset className="space-y-1.5">
                        <legend className="text-xs font-semibold text-white/90">
                          Where will the shoot take place? *
                        </legend>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {SHOOT_SETTING_OPTIONS.map((option) => {
                            const isSelected = shootSetting === option.id;
                            return (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setShootSetting(option.id)}
                                className={`rounded-sm border px-3 py-2 text-xs text-left transition-colors ${
                                  isSelected
                                    ? 'border-[#D8C78E] bg-[#114A45] text-white'
                                    : 'border-[#C5B378]/25 bg-[#061E1C] text-[#E6ECEB]/80 hover:border-[#D8C78E]/60'
                                }`}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}

                    {/* Venue / City */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-white/90">Venue / City *</label>
                      <input
                        type="text"
                        required
                        value={venue}
                        onChange={(e) => setVenue(e.target.value)}
                        placeholder="Venue or city"
                        className="w-full rounded-sm border border-[#C5B378]/30 bg-[#061E1C] px-3 py-2 text-xs text-white placeholder-[#E6ECEB]/40 focus:border-[#D8C78E] focus:outline-none"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full gap-2 border-[#25D366]/60 bg-[#25D366] text-[#061E1C] hover:bg-[#34E779] text-sm font-bold py-3 disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <MessageCircle className="h-4 w-4" />
                      )}
                      <span>{isSubmitting ? 'Sending...' : 'Send via WhatsApp'}</span>
                    </Button>
                  </form>
                </>
              ) : (
                <div className="py-6 text-center space-y-4">
                  <div className="flex justify-end">
                    {orderModalCloseButton}
                  </div>
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#D8C78E]/20 border border-[#D8C78E]">
                    <Check className="h-6 w-6 text-[#D8C78E]" />
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-serif text-2xl font-bold text-white">
                      {rawProposalToken ? 'Proposal Sent for Review' : 'Inquiry Received!'}
                    </h3>
                    <p className="text-xs text-[#E6ECEB]/80 max-w-sm mx-auto">
                      {rawProposalToken
                        ? `Vanakkam ${clientName}! Your updated proposal for ${currentEvent?.name} on ${eventDate} has been sent to GK STUDIOS for review. We will contact you on WhatsApp at ${phone}.`
                        : `Vanakkam ${clientName}! We have received your inquiry for ${currentEvent?.name} on ${eventDate}${effectiveEventTime ? ` (${effectiveEventTime})` : ''}. We will review date availability and contact you on WhatsApp at ${phone}.`}
                    </p>
                  </div>

                  <div className="pt-2 flex justify-center gap-2">
                    <Button
                      type="button"
                      onClick={handleWhatsAppSend}
                      className="gap-2 bg-[#25D366] text-[#061E1C] font-bold text-xs"
                    >
                      <MessageCircle className="h-4 w-4 fill-[#061E1C]" />
                      <span>Also Open in WhatsApp</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => router.push('/')}
                      className="border-[#C5B378]/30 text-white text-xs"
                    >
                      Done
                    </Button>
                  </div>
                </div>
              )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <TermsAndConditionsModal
        isOpen={isTermsModalOpen}
        onClose={() => setIsTermsModalOpen(false)}
        isBookingFlow
        bookingSummary={{
          clientName: clientName.trim(),
          phone: phone.trim(),
          preferredDate: eventDate,
          packageName: `${basePackage?.name || 'Custom Proposal'} · ${formatINR(finalPrice)}`,
          venue: venue.trim(),
        }}
        onAcceptAndContinue={handleAcceptAndSubmitProposal}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
