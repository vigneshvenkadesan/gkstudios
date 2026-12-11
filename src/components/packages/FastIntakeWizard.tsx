'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Heart,
  Baby,
  Flame,
  Home,
  Users,
  Crown,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { StudioEvent } from '@/src/types/studio';
import { Button } from '@/src/components/ui/button';

export type SessionPlan = 'single-3h' | 'half' | 'full';
export type GuestScale = 'intimate' | 'classic' | 'grand';
export type ShootSetting = 'indoor' | 'outdoor' | 'indoor-outdoor';

export const SHOOT_SETTING_OPTIONS: { id: ShootSetting; label: string }[] = [
  { id: 'indoor', label: 'Indoor' },
  { id: 'outdoor', label: 'Outdoor' },
  { id: 'indoor-outdoor', label: 'Indoor & Outdoor' },
];

export function isOutdoorShootEvent(eventName?: string): boolean {
  const normalizedName = (eventName || '').toLowerCase();
  return normalizedName.includes('outdoor') || normalizedName.includes('shoot');
}

interface FastIntakeWizardProps {
  events: StudioEvent[];
  selectedCategoryId: string;
  onChangeCategory: (catId: string) => void;
  selectedEventId: string;
  onChangeEvent: (eventId: string) => void;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  wedding: <Heart className="h-4 w-4" />,
  'baby-kids': <Baby className="h-4 w-4" />,
  outdoor: <Sparkles className="h-4 w-4" />,
  'family-milestones': <Flame className="h-4 w-4" />,
};

export const GUEST_SCALES = [
  {
    id: 'intimate' as GuestScale,
    title: 'Intimate Gathering',
    label: '<200 Guests',
    badge: '<200',
    description: 'Small gathering with discreet, non-intrusive camera presence.',
    icon: <Home className="h-5 w-5" />,
  },
  {
    id: 'classic' as GuestScale,
    title: 'Classic Celebration',
    label: '200-600 Guests',
    badge: '200-600',
    description: 'Medium celebration with balanced coverage and natural candid reactions.',
    icon: <Users className="h-5 w-5" />,
  },
  {
    id: 'grand' as GuestScale,
    title: 'Grand Event',
    label: '>600 Guests',
    badge: '>600',
    description: 'Large celebration with multi-camera crew and broad event coverage.',
    icon: <Crown className="h-5 w-5" />,
  },
];

export function FastIntakeWizard({
  events,
  selectedCategoryId,
  onChangeCategory,
  selectedEventId,
  onChangeEvent,
}: FastIntakeWizardProps) {
  const router = useRouter();
  const [isBuildingProposal, setIsBuildingProposal] = useState(false);

  // Filter active events for current category
  const activeEvents = useMemo(() => {
    return events.filter((e) => (e.status ?? 'active') === 'active');
  }, [events]);

  const filteredEvents = useMemo(() => {
    return activeEvents
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [activeEvents]);

  const currentEvent = useMemo(() => {
    return (
      activeEvents.find((e) => e.id === selectedEventId) ||
      filteredEvents[0] ||
      activeEvents[0]
    );
  }, [activeEvents, selectedEventId, filteredEvents]);
  const handleBuildCustomPlan = () => {
    setIsBuildingProposal(true);
    const eventId = selectedEventId || currentEvent?.id || 'wedding';
    const params = new URLSearchParams({
      event: eventId,
      custom: '1',
    });
    router.push(`/packages/proposal?${params.toString()}`);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-6">
        <div className="space-y-2">
          <span className="text-xs font-semibold tracking-wider text-[#D8C78E] uppercase">
            Custom Package
          </span>
          <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-white">
            What are you celebrating?
          </h3>
          <p className="text-sm text-[#E6ECEB]/75 leading-relaxed max-w-2xl">
            Choose your event, then select only the services you need.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
          {filteredEvents.map((ev) => {
            const isSelected = selectedEventId === ev.id;
            const catIcon =
              CATEGORY_ICONS[ev.category] ||
              CATEGORY_ICONS[selectedCategoryId] ||
              <Sparkles className="h-4 w-4" />;

            return (
              <motion.button
                key={ev.id}
                type="button"
                onClick={() => {
                  onChangeCategory(ev.category);
                  onChangeEvent(ev.id);
                }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                className={`gk-wizard-card flex items-center justify-between text-left p-2.5 sm:p-3.5 rounded-sm border transition-all ${
                  isSelected
                    ? 'gk-wizard-card--active border-[#D8C78E] bg-[#114A45] shadow-[0_4px_16px_rgba(4,20,18,0.4)] ring-1 ring-[#D8C78E]'
                    : 'border-[#C5B378]/20 bg-[#092E2B] hover:border-[#C5B378]/50 hover:bg-[#0C3935]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`shrink-0 ${isSelected ? 'gk-wizard-active-icon text-[#F4E8C1]' : 'text-[#D8C78E]'}`}>
                    {catIcon}
                  </span>
                  <div className="min-w-0">
                    <h4 className="font-serif text-xs sm:text-sm font-semibold text-white leading-tight truncate">
                      {ev.name}
                    </h4>
                  </div>
                </div>
                {isSelected && <CheckCircle2 className="h-4 w-4 text-[#D8C78E] shrink-0 ml-1" />}
              </motion.button>
            );
          })}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#C5B378]/20">
          <span className="text-xs text-[#E6ECEB]/70">
            Selected: <strong className="text-white font-medium">{currentEvent?.name}</strong>
          </span>

          <Button
            type="button"
            disabled={isBuildingProposal}
            aria-busy={isBuildingProposal}
            onClick={handleBuildCustomPlan}
            className="w-full gap-2 bg-gradient-to-r from-[#C5B378] to-[#D8C78E] text-[#061E1C] font-semibold hover:brightness-105 shadow px-6 sm:w-auto"
          >
            {isBuildingProposal && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{isBuildingProposal ? 'Building your plan...' : 'Build a Custom Plan'}</span>
            {!isBuildingProposal && <ArrowRight className="h-4 w-4" />}
          </Button>
        </div>
      </div>

    </div>
  );
}
