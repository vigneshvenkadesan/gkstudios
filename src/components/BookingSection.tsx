'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  Send,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { useStudio } from '@/src/context/StudioContext';
import { STUDIO_INFO } from '@/src/data/initialStudioData';
import {
  calculateCustomizedEventPrice,
  calculatePackageBasePrice,
  buildOptedServicesForPackage,
} from '@/src/lib/pricing';
import {
  BOOKING_SERVICE_OPTIONS,
  BookingRequest,
  BookingServiceOption,
  CalendarDayEntry,
  CUSTOM_PACKAGE_ID,
  CUSTOM_PACKAGE_NAME,
  EVENT_CATEGORIES,
  EventCategory,
  normalizeEventCategory,
} from '@/src/types/studio';
import { buildWhatsAppUrl, formatDateDisplay, formatINR, toISODate } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { SubmitButton } from '@/src/components/ui/SubmitButton';
import { TermsAndConditionsModal } from '@/src/components/TermsAndConditionsModal';
import { usePublicPreferences } from '@/src/context/PublicPreferencesContext';
import {
  getPackageCopy,
  formatLocalizedDate,
  translate,
  translateCategory,
} from '@/src/i18n/translations';

import { EventSelector } from '@/src/components/common/EventSelector';
import { useEvents } from '@/src/hooks/useEvents';

interface BookingSectionProps {
  preselectedPackageId: string;
  preselectedEventId?: string;
  preselectedCategory: EventCategory | null;
}

const BOOKING_SERVICE_LABEL_KEYS: Record<BookingServiceOption, Parameters<typeof translate>[1]> = {
  'Traditional Camera': 'booking.service.traditionalCamera',
  'Candid Camera': 'booking.service.candidCamera',
  'Candid Video': 'booking.service.candidVideo',
  'Traditional Video': 'booking.service.traditionalVideo',
  Drone: 'booking.service.drone',
  TV: 'booking.service.tv',
  'LED Wall': 'booking.service.ledWall',
};

export function BookingSection({
  preselectedPackageId,
  preselectedEventId,
  preselectedCategory,
}: BookingSectionProps) {
  const { packages, services, calendarEntries, submitBooking } = useStudio();
  const { events: dynamicEvents, activeEvents } = useEvents();
  const { locale } = usePublicPreferences();
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(locale, key, params);
  const displayDate = (isoDate: string) =>
    locale === 'ta' ? formatLocalizedDate(isoDate, locale) : formatDateDisplay(isoDate);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const todayIso = toISODate(new Date());
    return todayIso > '2026-11-28' ? todayIso : '2026-11-28';
  });

  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [eventId, setEventId] = useState<string>(preselectedEventId || 'wedding');
  const [endDate, setEndDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [venue, setVenue] = useState('');
  const activePackages = React.useMemo(() => {
    return packages
      .filter((pkg) => (pkg.status ?? 'active') === 'active' && pkg.displayOnPortfolio !== false)
      .sort(
        (a, b) =>
          (a.eventSortOrder ?? Number.MAX_SAFE_INTEGER) - (b.eventSortOrder ?? Number.MAX_SAFE_INTEGER) ||
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      );
  }, [packages]);

  const [packageId, setPackageId] = useState(
    preselectedPackageId || activePackages[0]?.id || CUSTOM_PACKAGE_ID
  );
  const [requestedServices, setRequestedServices] = useState<BookingServiceOption[]>([]);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<BookingRequest | null>(null);

  useEffect(() => {
    if (preselectedPackageId) {
      setPackageId(preselectedPackageId);
      const pkg = packages.find((p) => p.id === preselectedPackageId);
      if (pkg?.eventId) {
        setEventId(pkg.eventId);
      }
    }
  }, [preselectedPackageId, packages]);

  useEffect(() => {
    if (preselectedEventId) {
      setEventId(preselectedEventId);
    }
  }, [preselectedEventId]);

  useEffect(() => {
    if (
      preselectedEventId ||
      !activeEvents.length ||
      activeEvents.some((event) => event.id === eventId)
    ) {
      return;
    }
    setEventId(activeEvents[0].id);
  }, [activeEvents, eventId, preselectedEventId]);

  useEffect(() => {
    setRequestedServices([]);
  }, [packageId]);

  useEffect(() => {
    if (preselectedCategory) {
      const normalized = normalizeEventCategory(preselectedCategory);
      // Try to find matching event in dynamic events
      const match = dynamicEvents.find(
        (e) =>
          e.name.toLowerCase().includes(normalized.toLowerCase()) ||
          (e.category && normalized.toLowerCase().includes(e.category.toLowerCase()))
      );
      if (match) {
        setEventId(match.id);
      }
    }
  }, [preselectedCategory, dynamicEvents]);

  const calendarEntryMap = useMemo(() => {
    const map = new Map<string, CalendarDayEntry>();
    calendarEntries.forEach((e) => map.set(e.date, e));
    return map;
  }, [calendarEntries]);

  const isCustomPackage = packageId === CUSTOM_PACKAGE_ID;
  const selectedPackage = isCustomPackage
    ? undefined
    : packages.find((p) => p.id === packageId);
  const submittedPackage = lastSubmitted
    ? packages.find((pkg) => pkg.id === lastSubmitted.packageId)
    : undefined;
  const submittedPackageName = submittedPackage
    ? getPackageCopy(submittedPackage).name
    : lastSubmitted?.packageName;
  const submittedRequestDetails = lastSubmitted
    ? [
        lastSubmitted.eventTime
          ? t('booking.whatsappEventTime', { time: lastSubmitted.eventTime })
          : '',
        lastSubmitted.requestedServices?.length
          ? t('booking.whatsappServices', {
              services: lastSubmitted.requestedServices.join(', '),
            })
          : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const handleDateInputChange = (isoDate: string) => {
    setSelectedDate(isoDate);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!clientName.trim() || !phone.trim() || !selectedDate || !venue.trim()) {
      const msg = t('booking.validationRequired');
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      const msg = t('booking.validationPhone');
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      const msg = locale === 'ta' ? 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.' : 'Enter a valid email address.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const dayEntry = calendarEntryMap.get(selectedDate);
    if (dayEntry?.eventType === 'Studio Maintenance') {
      const msg = t('booking.dateBooked', { date: displayDate(selectedDate) });
      setFormError(msg);
      toast.error(msg);
      return;
    }

    // Validation succeeded — show Terms & Conditions acceptance modal before final submission
    setIsTermsModalOpen(true);
  };

  const selectedEvent = dynamicEvents.find((e) => e.id === eventId);
  const eventDisplayName = selectedEvent?.name || eventId;

  const handleAcceptAndConfirmBooking = async () => {
    setIsSubmitting(true);
    try {
      // Dynamically resolve opted services & amount
      let optedServices: any[] = [];
      let totalAmount = 0;

      if (selectedPackage) {
        const resolved = buildOptedServicesForPackage(selectedPackage, services);
        optedServices = resolved.optedServices;
        totalAmount = resolved.totalAmount;
      } else if (requestedServices.length > 0) {
        const items = requestedServices.map((svcName) => {
          let slug = 'traditional-camera';
          if (svcName === 'Traditional Video') slug = 'traditional-video';
          else if (svcName === 'Candid Camera') slug = 'candid-photography';
          else if (svcName === 'Candid Video') slug = 'candid-cinematography';
          else if (svcName === 'Drone') slug = 'drone-aerial-coverage';
          else if (svcName === 'LED Wall') slug = 'led-wall';
          else if (svcName === 'TV') slug = 'led-tv';
          return { serviceSlug: slug, quantity: 1 };
        });
        const resolved = calculateCustomizedEventPrice(items, services, 'halfDay');
        optedServices = resolved.snapshots;
        totalAmount = resolved.total;
      }

      const created = await submitBooking({
        clientName: clientName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        eventType: (selectedEvent?.name || eventId) as EventCategory,
        preferredDate: selectedDate,
        endDate: endDate && endDate >= selectedDate ? endDate : undefined,
        eventTime: eventTime || undefined,
        venue: venue.trim(),
        packageId,
        packageName: selectedPackage?.name || CUSTOM_PACKAGE_NAME,
        quotedAmount: totalAmount > 0 ? totalAmount : (selectedPackage?.price ?? 0),
        durationTier: selectedPackage?.durationTier ?? 'halfDay',
        optedServices: optedServices.length > 0 ? optedServices : undefined,
        totalAmount: totalAmount > 0 ? totalAmount : (selectedPackage?.price ?? 0),
        requestedServices,
        notes: notes.trim(),
        termsAccepted: true,
        termsAcceptedAt: new Date().toISOString(),
        termsVersion: '1.0',
      });

      setIsTermsModalOpen(false);
      setLastSubmitted(created);
      toast.success(t('booking.saved', { reference: created.referenceCode }));
      setClientName('');
      setPhone('');
      setEmail('');
      setVenue('');
      setEndDate('');
      setEventTime('');
      setRequestedServices([]);
      setNotes('');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '';
      const alreadyBookedDate = errorMessage.match(/^Selected date (.+) is already booked\.$/);
      const recognizedError =
        Boolean(alreadyBookedDate) ||
        errorMessage === 'Client name, phone, preferred date, and venue are required.' ||
        errorMessage === 'Failed to create booking';
      const msg = locale === 'ta' && errorMessage && !recognizedError
        ? t('booking.submitError')
        :
        alreadyBookedDate
          ? t('booking.dateBooked', { date: displayDate(alreadyBookedDate[1]) })
          : errorMessage === 'Client name, phone, preferred date, and venue are required.'
            ? t('booking.validationRequired')
            : errorMessage === 'Failed to create booking'
              ? t('booking.submitError')
              : errorMessage || t('booking.submitError');
      if (locale === 'ta' && errorMessage && !recognizedError) {
        console.error('Booking inquiry failed with an untranslated server error.', error);
      }
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappAcknowledgementUrl = lastSubmitted
    ? buildWhatsAppUrl(
        STUDIO_INFO.phone,
        locale === 'ta'
          ? `வணக்கம் GK STUDIOS! ${lastSubmitted.referenceCode} என்ற முன்பதிவு கோரிக்கையை அனுப்பியுள்ளேன். ${displayDate(lastSubmitted.preferredDate)} அன்று நடைபெறும் ${eventDisplayName} நிகழ்வுக்கான தொகுப்பு: ${submittedPackageName}. இடம்: ${lastSubmitted.venue}. பெயர்: ${lastSubmitted.clientName}. ${submittedRequestDetails}`
          : `Vanakkam GK Studios! I just submitted booking inquiry ${lastSubmitted.referenceCode} for ${eventDisplayName} on ${formatDateDisplay(
              lastSubmitted.preferredDate
            )} (${lastSubmitted.packageName}) at ${lastSubmitted.venue}. Name: ${lastSubmitted.clientName}. ${submittedRequestDetails}`
      )
    : '';
  const selectedPackageName = isCustomPackage
    ? t('booking.customPackageName')
    : selectedPackage
      ? getPackageCopy(selectedPackage).name
      : '';

  const inputBaseClass =
    'h-11 w-full rounded-sm border border-[#C5B378]/28 bg-[#072421] px-3.5 text-sm text-white placeholder:text-[#E6ECEB]/38 transition-[border-color,background-color,box-shadow] duration-200 focus:border-[#D8C78E] focus:bg-[#061E1C] focus:outline-none focus:ring-1 focus:ring-[#D8C78E]';

  return (
    <section
      id="availability"
      className="scroll-mt-16 sm:scroll-mt-[72px] bg-[#072421] py-16 sm:py-24 border-b border-[#C5B378]/18"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Minimal Editorial Section Header */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-xl space-y-3"
        >
          <p className="text-xs font-semibold tracking-[0.24em] text-[#D8C78E]">
            {t('booking.eyebrow')}
          </p>
          <h2 className="font-serif text-4xl sm:text-5xl font-semibold tracking-[-0.015em] text-white leading-[1.06]">
            {t('booking.heading')}
          </h2>
          <p className="text-sm sm:text-base text-[#E6ECEB]/78">
            {t('booking.subtitle')}
          </p>
        </motion.div>

        <div className="mt-12">
          <motion.div
            id="booking"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-sm border border-[#C5B378]/25 bg-[#0E423E] p-6 sm:p-8"
          >
            <div className="space-y-1 pb-5 border-b border-[#C5B378]/15">
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-white">
                {t('booking.inquiry')}
              </h3>
              <p className="text-xs text-[#E6ECEB]/72">
                {t('booking.confirmationHelp')}
              </p>
            </div>

            {lastSubmitted && (
              <div
                role="status"
                aria-live="polite"
                className="mt-6 rounded-sm border border-[#D8C78E]/45 bg-[#072421] p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#D8C78E] mt-0.5" />
                  <div className="text-sm space-y-1">
                    <p className="font-semibold text-white">
                      {t('booking.submitted', { reference: lastSubmitted.referenceCode })}{' '}
                    </p>
                    <p className="text-[#E6ECEB]/80 text-xs sm:text-sm leading-relaxed">
                      {t('booking.thankYou', {
                        name: lastSubmitted.clientName,
                        event: translateCategory(locale, lastSubmitted.eventType),
                        date: displayDate(lastSubmitted.preferredDate),
                      })}
                    </p>
                  </div>
                </div>
                <div className="pl-8">
                  <a
                    href={whatsappAcknowledgementUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#D8C78E] hover:text-white underline underline-offset-4 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    {t('booking.sendReference', { reference: lastSubmitted.referenceCode })}
                  </a>
                </div>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="mt-6 rounded-sm border border-rose-400/45 bg-rose-950/50 px-4 py-3 text-xs sm:text-sm text-rose-100"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="clientName" className="block text-xs font-medium text-[#D8C78E]">
                    {t('booking.name')} <span className="text-rose-300">*</span>
                  </label>
                  <input
                    id="clientName"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder={t('booking.namePlaceholder')}
                    className={inputBaseClass}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="phone" className="block text-xs font-medium text-[#D8C78E]">
                    {t('booking.phone')} <span className="text-rose-300">*</span>
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t('booking.phonePlaceholder')}
                    className={`${inputBaseClass} font-mono placeholder:font-sans`}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="email" className="block text-xs font-medium text-[#D8C78E]">
                    {t('booking.email')}
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('booking.emailPlaceholder')}
                    className={inputBaseClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <EventSelector
                    id="booking-event-selector"
                    label={t('booking.eventType')}
                    required
                    value={eventId}
                    onChange={(selectedId) => {
                      setEventId(selectedId);
                      const matching = activePackages.filter((p) => p.eventId === selectedId);
                      if (matching.length > 0 && !matching.some((p) => p.id === packageId)) {
                        setPackageId(matching[0].id);
                      } else if (matching.length === 0) {
                        setPackageId(CUSTOM_PACKAGE_ID);
                      }
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="packageId" className="block text-xs font-medium text-[#D8C78E]">
                    {t('booking.package')} <span className="text-rose-300">*</span>
                  </label>
                  <select
                    id="packageId"
                    value={packageId}
                    onChange={(e) => setPackageId(e.target.value)}
                    className={`${inputBaseClass} studio-select cursor-pointer`}
                  >
                    {activePackages.some((p) => p.eventId === eventId) ? (
                      <>
                        <optgroup
                          label={`Available for ${selectedEvent?.name || 'this event'}`}
                          className="bg-[#051B19] text-[#D8C78E] font-semibold"
                        >
                          {activePackages
                            .filter((p) => p.eventId === eventId)
                            .map((pkg) => (
                              <option key={pkg.id} value={pkg.id} className="bg-[#072421] text-white font-normal">
                                {getPackageCopy(pkg).name} ({formatINR(calculatePackageBasePrice(pkg, services))})
                              </option>
                            ))}
                        </optgroup>
                      </>
                    ) : (
                      <option value="" disabled className="bg-[#072421] text-white">
                        No packages currently available
                      </option>
                    )}
                    <option value={CUSTOM_PACKAGE_ID} className="bg-[#072421] text-[#D8C78E]">
                      ✨ {t('booking.customPackage')}
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-xs font-medium text-[#D8C78E]">
                    {t('booking.dateAndTime')} <span className="text-rose-300">*</span>
                    <span className="ml-1.5 font-normal text-[#E6ECEB]/50">
                      {t('booking.timeOptional')}
                    </span>
                  </legend>
                  <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(7rem,0.75fr)] gap-2">
                    <label className="sr-only" htmlFor="preferredDate">
                      {t('booking.startDate')}
                    </label>
                    <input
                      id="preferredDate"
                      type="date"
                      required
                      min={toISODate(new Date())}
                      value={selectedDate}
                      onChange={(e) => handleDateInputChange(e.target.value)}
                      className={`${inputBaseClass} min-w-0 font-mono`}
                    />
                    <label className="sr-only" htmlFor="eventTime">
                      {t('booking.eventTime')}
                    </label>
                    <input
                      id="eventTime"
                      type="time"
                      aria-label={t('booking.eventTime')}
                      value={eventTime}
                      onChange={(e) => setEventTime(e.target.value)}
                      className={`${inputBaseClass} min-w-0 font-mono`}
                    />
                  </div>
                </fieldset>
                <div className="space-y-2">
                  <label htmlFor="endDate" className="block text-xs font-medium text-[#D8C78E]">
                    {t('booking.endDate')} <span className="text-[#E6ECEB]/50 font-normal">{t('booking.optionalMultiDay')}</span>
                  </label>
                  <input
                    id="endDate"
                    type="date"
                    min={selectedDate || toISODate(new Date())}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
              </div>

              <fieldset className="space-y-3 rounded-sm border border-[#C5B378]/20 bg-[#072421]/60 p-4 sm:p-5">
                <legend className="max-w-full px-1 text-xs font-medium text-[#D8C78E]">
                  {t('booking.servicePreferences')}
                </legend>
                <p className="text-xs leading-relaxed text-[#E6ECEB]/65">
                  {isCustomPackage
                    ? t('booking.customPackageHelp')
                    : t('booking.packageServicesHelp')}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {BOOKING_SERVICE_OPTIONS.map((service) => (
                    <label
                      key={service}
                      className="flex cursor-pointer items-center gap-2.5 rounded-sm border border-[#C5B378]/12 px-3 py-2.5 text-sm text-[#E6ECEB]/85 transition-colors hover:border-[#C5B378]/35 hover:bg-[#0E423E]"
                    >
                      <input
                        type="checkbox"
                        checked={requestedServices.includes(service)}
                        onChange={(e) =>
                          setRequestedServices((current) =>
                            e.target.checked
                              ? [...current, service]
                              : current.filter((selected) => selected !== service)
                          )
                        }
                        className="h-4 w-4 accent-[#D8C78E]"
                      />
                      <span>{t(BOOKING_SERVICE_LABEL_KEYS[service])}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-2">
                <label htmlFor="venue" className="block text-xs font-medium text-[#D8C78E]">
                  {t('booking.venue')} <span className="text-rose-300">*</span>
                </label>
                <input
                  id="venue"
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder={t('booking.venuePlaceholder')}
                  className={inputBaseClass}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="notes" className="block text-xs font-medium text-[#D8C78E]">
                  {t('booking.notes')}
                </label>
                <textarea
                  id="notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('booking.notesPlaceholder')}
                  className="w-full rounded-sm border border-[#C5B378]/28 bg-[#072421] p-3.5 text-sm text-white placeholder:text-[#E6ECEB]/38 transition-[border-color,background-color,box-shadow] duration-200 focus:border-[#D8C78E] focus:bg-[#061E1C] focus:outline-none focus:ring-1 focus:ring-[#D8C78E]"
                />
              </div>

              {/* Form Footer Summary & Submit */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-[#C5B378]/18 pt-5">
                <div className="text-xs sm:text-sm text-[#E6ECEB]/80">
                  <span className="text-[#E6ECEB]/60">{t('booking.collection')} </span>
                  <span className="font-semibold text-white">{selectedPackageName}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#C5B378]/50">
                    ·
                  </span>
                  <span className="font-mono tabular-nums font-medium text-[#D8C78E]">
                    {isCustomPackage
                      ? t('booking.customQuote')
                      : selectedPackage
                        ? formatINR(calculatePackageBasePrice(selectedPackage, services))
                        : ''}
                  </span>
                </div>

                <SubmitButton
                  type="submit"
                  size="lg"
                  isLoading={isSubmitting}
                  loadingText={t('booking.submitting') || 'Submitting...'}
                  icon={<Send className="h-4 w-4" />}
                  className="w-full sm:w-auto"
                >
                  {t('booking.submit')}
                </SubmitButton>
              </div>
            </form>
          </motion.div>
        </div>
      </div>

      <TermsAndConditionsModal
        isOpen={isTermsModalOpen}
        onClose={() => setIsTermsModalOpen(false)}
        isBookingFlow={true}
        bookingSummary={{
          clientName: clientName.trim(),
          phone: phone.trim(),
          preferredDate: displayDate(selectedDate),
          packageName: selectedPackageName,
          venue: venue.trim(),
        }}
        onAcceptAndContinue={handleAcceptAndConfirmBooking}
        isSubmitting={isSubmitting}
      />
    </section>
  );
}
