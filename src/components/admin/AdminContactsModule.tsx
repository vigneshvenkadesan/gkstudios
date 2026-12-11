'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Contact,
  Mail,
  MessageCircle,
  Phone,
  Search,
  UsersRound,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CONTACT_STATUSES,
  type AdminContactRecord,
  type ContactStatus,
  type ContactsListResponse,
  type ContactsStats,
} from '@/src/types/studio';
import { formatDateDisplay, formatINR, buildWhatsAppUrl } from '@/src/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';

const EMPTY_STATS: ContactsStats = {
  totalContacts: 0,
  upcomingEvents: 0,
  thisMonthsEvents: 0,
  pendingEnquiries: 0,
  eventOptions: [],
};

const statusStyles: Record<ContactStatus, string> = {
  'New Enquiry': 'border-sky-300/30 bg-sky-400/10 text-sky-100',
  Contacted: 'border-amber-300/30 bg-amber-400/10 text-amber-100',
  Confirmed: 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100',
  Completed: 'border-violet-300/30 bg-violet-400/10 text-violet-100',
  Cancelled: 'border-rose-300/30 bg-rose-400/10 text-rose-100',
};

function displayDate(value: string) {
  if (!value) return 'Date not provided';
  return formatDateDisplay(value.slice(0, 10));
}

function displayCreatedDate(value: string) {
  if (!value) return 'Date unavailable';
  const dateOnly = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return formatDateDisplay(dateOnly);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Date unavailable'
    : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function StatusBadge({ status }: { status: ContactStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusStyles[status]}`}
    >
      {status}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: number;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-[#C5B378]/20 bg-gradient-to-br from-[#0B3430] to-[#092723] p-4 shadow-lg shadow-black/10 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#E6ECEB]/65">{label}</p>
          <p className="mt-2 font-serif text-3xl font-semibold tracking-tight text-white tabular-nums">
            {value.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-[#D8C78E]/80">{detail}</p>
        </div>
        <span className="rounded-xl border border-[#C5B378]/20 bg-[#C5B378]/10 p-2.5 text-[#D8C78E]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

export function AdminContactsModule() {
  const [stats, setStats] = useState<ContactsStats>(EMPTY_STATS);
  const [contacts, setContacts] = useState<AdminContactRecord[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [event, setEvent] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [period, setPeriod] = useState<'all' | 'upcoming' | 'past'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [listError, setListError] = useState('');
  const [selectedContact, setSelectedContact] = useState<AdminContactRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isImportingCalendar, setIsImportingCalendar] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    const loadStats = async () => {
      setStatsError('');
      try {
        const response = await fetch('/api/contacts/stats', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await response.json()) as ContactsStats & { error?: string };
        if (!response.ok) throw new Error(data.error || 'Unable to load contact statistics.');
        setStats(data);
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Unable to load contact statistics.';
        setStatsError(message);
      }
    };
    void loadStats();
    return () => controller.abort();
  }, [refreshVersion]);

  useEffect(() => {
    const controller = new AbortController();
    const loadContacts = async () => {
      setIsLoading(true);
      setListError('');
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '12',
        period,
      });
      if (search) params.set('search', search);
      if (event) params.set('event', event);
      if (status) params.set('status', status);
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);

      try {
        const response = await fetch(`/api/contacts?${params.toString()}`, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await response.json()) as ContactsListResponse & { error?: string };
        if (!response.ok) throw new Error(data.error || 'Unable to load contacts.');
        setContacts(data.contacts);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        if (data.page !== page) setPage(data.page);
      } catch (error) {
        if (controller.signal.aborted) return;
        setListError(error instanceof Error ? error.message : 'Unable to load contacts.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    void loadContacts();
    return () => controller.abort();
  }, [event, fromDate, page, period, refreshVersion, search, status, toDate]);

  const openContact = useCallback(async (contact: AdminContactRecord) => {
    setSelectedContact(contact);
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/contacts/${encodeURIComponent(contact.id)}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await response.json()) as { contact?: AdminContactRecord; error?: string };
      if (!response.ok || !data.contact) {
        throw new Error(data.error || 'Unable to load contact details.');
      }
      setSelectedContact(data.contact);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to load contact details.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleStatusChange = async (nextStatus: ContactStatus) => {
    if (!selectedContact || selectedContact.status === nextStatus) return;
    setIsSavingStatus(true);
    try {
      const response = await fetch(
        `/api/contacts/${encodeURIComponent(selectedContact.id)}/status`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = (await response.json()) as { contact?: AdminContactRecord; error?: string };
      if (!response.ok || !data.contact) {
        throw new Error(data.error || 'Unable to update contact status.');
      }
      setSelectedContact(data.contact);
      setContacts((previous) =>
        previous.map((contact) => (contact.id === data.contact?.id ? data.contact : contact))
      );
      setRefreshVersion((version) => version + 1);
      toast.success(`Status updated to ${nextStatus}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update contact status.');
    } finally {
      setIsSavingStatus(false);
    }
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setEvent('');
    setStatus('');
    setFromDate('');
    setToDate('');
    setPeriod('all');
    setPage(1);
  };

  const importCalendarHistory = async () => {
    setIsImportingCalendar(true);
    try {
      const response = await fetch('/api/contacts/import-calendar', {
        method: 'POST',
        credentials: 'include',
      });
      const result = (await response.json()) as {
        imported?: number;
        alreadyExists?: number;
        skipped?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || 'Unable to import calendar history.');
      }

      setRefreshVersion((version) => version + 1);
      toast.success(
        `Imported ${result.imported ?? 0} calendar booking(s). ${result.alreadyExists ?? 0} already existed; ${result.skipped ?? 0} non-customer entries skipped.`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to import calendar history.');
    } finally {
      setIsImportingCalendar(false);
    }
  };

  return (
    <section className="space-y-5 pb-8" aria-label="Contacts management">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total Contacts"
          value={stats.totalContacts}
          detail="All enquiries in Contacts"
          icon={UsersRound}
        />
        <SummaryCard
          label="Upcoming Events"
          value={stats.upcomingEvents}
          detail="From today onward"
          icon={CalendarDays}
        />
        <SummaryCard
          label="This Month"
          value={stats.thisMonthsEvents}
          detail="Events scheduled this month"
          icon={CalendarRange}
        />
        <SummaryCard
          label="Pending Enquiries"
          value={stats.pendingEnquiries}
          detail="Awaiting first contact"
          icon={Clock3}
        />
      </div>

      {statsError && (
        <div role="alert" className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          Statistics could not be loaded: {statsError}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#C5B378]/20 bg-[#092E2B]/75 shadow-xl shadow-black/10">
        <div className="border-b border-[#C5B378]/15 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-[#D8C78E]">CLIENT RELATIONSHIPS</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-white">Contacts</h2>
              <p className="mt-1 text-xs text-[#E6ECEB]/65">
                Enquiries and photography bookings, all in one place.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isImportingCalendar}
                onClick={() => void importCalendarHistory()}
                className="border-[#C5B378]/30 bg-[#C5B378]/10 text-[#F0D98F] hover:bg-[#C5B378]/20"
              >
                <CalendarPlus className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                {isImportingCalendar ? 'Importing…' : 'Import calendar history'}
              </Button>
              {(['all', 'upcoming', 'past'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setPeriod(value);
                    setPage(1);
                  }}
                  aria-pressed={period === value}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    period === value
                      ? 'border-[#D8C78E]/60 bg-[#C5B378]/15 text-[#F0D98F]'
                      : 'border-white/10 bg-white/[0.03] text-[#E6ECEB]/70 hover:border-[#C5B378]/35 hover:text-white'
                  }`}
                >
                  {value === 'all' ? 'All Events' : `${value} Events`}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(15rem,1.5fr)_repeat(4,minmax(9rem,1fr))_auto]">
            <label className="relative block">
              <span className="sr-only">Search name, phone, or email</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D8C78E]/70" aria-hidden="true" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name, phone, email..."
                className="h-10 w-full rounded-lg border border-[#C5B378]/20 bg-[#072421] pl-9 pr-3 text-sm text-white outline-none placeholder:text-[#E6ECEB]/35 focus:border-[#D8C78E]/60"
              />
            </label>
            <label>
              <span className="sr-only">Filter by event</span>
              <select
                value={event}
                onChange={(e) => {
                  setEvent(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-[#C5B378]/20 bg-[#072421] px-3 text-sm text-white outline-none focus:border-[#D8C78E]/60"
              >
                <option value="">All events</option>
                {stats.eventOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by booking status</span>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-[#C5B378]/20 bg-[#072421] px-3 text-sm text-white outline-none focus:border-[#D8C78E]/60"
              >
                <option value="">All statuses</option>
                {CONTACT_STATUSES.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Events from date</span>
              <input
                aria-label="Events from date"
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-[#C5B378]/20 bg-[#072421] px-3 text-sm text-white outline-none focus:border-[#D8C78E]/60"
              />
            </label>
            <label>
              <span className="sr-only">Events to date</span>
              <input
                aria-label="Events to date"
                type="date"
                min={fromDate || undefined}
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-[#C5B378]/20 bg-[#072421] px-3 text-sm text-white outline-none focus:border-[#D8C78E]/60"
              />
            </label>
            <Button
              type="button"
              variant="outline"
              onClick={clearFilters}
              className="h-10 border-[#C5B378]/25 bg-transparent text-[#E6ECEB]/80 hover:bg-[#C5B378]/10 hover:text-white"
            >
              Clear
            </Button>
          </div>
        </div>

        <div aria-live="polite" className="min-h-52 p-3 sm:p-4">
          {listError ? (
            <div role="alert" className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-rose-100">{listError}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefreshVersion((version) => version + 1)}
                className="border-[#C5B378]/30 bg-transparent text-white hover:bg-[#C5B378]/10"
              >
                Try again
              </Button>
            </div>
          ) : isLoading ? (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2" aria-label="Loading contacts">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="h-36 animate-pulse rounded-xl border border-white/5 bg-white/[0.035]" />
              ))}
            </div>
          ) : contacts.length === 0 ? (
            <div className="flex min-h-52 flex-col items-center justify-center px-4 text-center">
              <span className="rounded-2xl border border-[#C5B378]/20 bg-[#C5B378]/10 p-3 text-[#D8C78E]">
                <Contact className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-serif text-lg font-semibold text-white">
                {total === 0 && !search && !event && !status && !fromDate && !toDate && period === 'all'
                  ? 'Your contacts will appear here'
                  : 'No contacts match these filters'}
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[#E6ECEB]/60">
                {total === 0 && !search && !event && !status && !fromDate && !toDate && period === 'all'
                  ? 'New booking enquiries and leads will be added automatically. Historical bookings have not been imported.'
                  : 'Try changing your search or filters to see more contacts.'}
              </p>
              {(search || event || status || fromDate || toDate || period !== 'all') && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 text-xs font-semibold text-[#F0D98F] underline underline-offset-4 hover:text-white"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {contacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => void openContact(contact)}
                  className="group rounded-xl border border-[#C5B378]/15 bg-gradient-to-br from-[#0C3430] to-[#082723] p-4 text-left transition hover:border-[#D8C78E]/45 hover:shadow-lg hover:shadow-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C78E]/70"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-serif text-lg font-semibold text-white group-hover:text-[#F0D98F]">
                        {contact.name}
                      </p>
                      <p className="mt-1 flex items-center gap-2 text-xs text-[#E6ECEB]/65">
                        <Phone className="h-3.5 w-3.5 text-[#D8C78E]" aria-hidden="true" />
                        {contact.phone || 'Phone not provided'}
                      </p>
                      {contact.email && (
                        <p className="mt-1 flex min-w-0 items-center gap-2 truncate text-xs text-[#E6ECEB]/60">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-[#D8C78E]" aria-hidden="true" />
                          <span className="truncate">{contact.email}</span>
                        </p>
                      )}
                    </div>
                    <StatusBadge status={contact.status} />
                  </div>

                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-white/[0.07] pt-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F4E9C0]">
                        {contact.bookedEvent || 'Event not specified'}
                        {contact.eventSubtype ? ` · ${contact.eventSubtype}` : ''}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-[#E6ECEB]/65">
                        <CalendarDays className="h-3.5 w-3.5 text-[#D8C78E]" aria-hidden="true" />
                        <span className="font-medium text-white">{displayDate(contact.eventDate)}</span>
                        {contact.eventTime && <span>· {contact.eventTime}</span>}
                      </p>
                    </div>
                    <p className="text-[10px] text-[#E6ECEB]/45">
                      Added {displayCreatedDate(contact.createdAt)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {!isLoading && !listError && total > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#C5B378]/15 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#E6ECEB]/55">
              Showing {Math.min((page - 1) * 12 + 1, total)}–{Math.min(page * 12, total)} of {total} contacts
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="h-8 border-[#C5B378]/25 bg-transparent px-2 text-white hover:bg-[#C5B378]/10 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-20 text-center text-xs tabular-nums text-[#E6ECEB]/75">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                className="h-8 border-[#C5B378]/25 bg-transparent px-2 text-white hover:bg-[#C5B378]/10 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(selectedContact)}
        onOpenChange={(open) => {
          if (!open && !isSavingStatus) setSelectedContact(null);
        }}
      >
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto border-[#C5B378]/25 bg-[#092E2B] text-[#E6ECEB]">
          {selectedContact && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-start justify-between gap-3 pr-7">
                  <div>
                    <DialogTitle className="font-serif text-2xl text-white">
                      {selectedContact.name}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-[#E6ECEB]/60">
                      {selectedContact.bookedEvent || 'Photography enquiry'}
                      {selectedContact.eventSubtype ? ` · ${selectedContact.eventSubtype}` : ''}
                    </DialogDescription>
                  </div>
                  <StatusBadge status={selectedContact.status} />
                </div>
              </DialogHeader>

              {detailLoading ? (
                <div className="space-y-3 py-4" aria-label="Loading contact details">
                  <div className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
                  <div className="h-28 animate-pulse rounded-xl bg-white/[0.04]" />
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <DetailField label="Phone" value={selectedContact.phone || 'Not provided'} />
                    <DetailField label="Email" value={selectedContact.email || 'Not provided'} />
                    <DetailField
                      label="Event date"
                      value={`${displayDate(selectedContact.eventDate)}${selectedContact.eventTime ? ` · ${selectedContact.eventTime}` : ''}`}
                      prominent
                    />
                    <DetailField
                      label="Venue"
                      value={selectedContact.venue || 'Not provided'}
                    />
                    {selectedContact.endDate && (
                      <DetailField label="Event end date" value={displayDate(selectedContact.endDate)} />
                    )}
                    {selectedContact.packageName && (
                      <DetailField label="Package" value={selectedContact.packageName} />
                    )}
                    {typeof selectedContact.quotedAmount === 'number' && (
                      <DetailField label="Quoted amount" value={formatINR(selectedContact.quotedAmount)} />
                    )}
                    <DetailField
                      label="Enquiry created"
                      value={displayCreatedDate(selectedContact.createdAt)}
                    />
                  </div>

                  {selectedContact.requestedServices.length > 0 && (
                    <div className="rounded-xl border border-[#C5B378]/15 bg-[#072421]/60 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D8C78E]">
                        Requested services
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-white">
                        {selectedContact.requestedServices.join(', ')}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#C5B378]/15 bg-[#072421]/60 p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D8C78E]">
                      Additional requirements
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#E6ECEB]/85">
                      {selectedContact.message || 'No additional notes provided.'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="contact-status" className="block text-xs font-semibold text-[#D8C78E]">
                      Update booking status
                    </label>
                    <select
                      id="contact-status"
                      value={selectedContact.status}
                      disabled={isSavingStatus}
                      onChange={(e) => void handleStatusChange(e.target.value as ContactStatus)}
                      className="h-11 w-full rounded-lg border border-[#C5B378]/25 bg-[#072421] px-3 text-sm text-white outline-none focus:border-[#D8C78E]/60 disabled:opacity-60"
                    >
                      {CONTACT_STATUSES.map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-[#C5B378]/15 pt-4">
                    {selectedContact.phone && (
                      <>
                        <a
                          href={`tel:${selectedContact.phone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#C5B378]/25 bg-[#C5B378]/10 px-3 text-xs font-semibold text-[#F0D98F] hover:bg-[#C5B378]/20"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          Call
                        </a>
                        <a
                          href={buildWhatsAppUrl(selectedContact.phone, '')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 items-center gap-2 rounded-lg border border-emerald-300/20 bg-emerald-400/10 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-400/20"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          WhatsApp
                        </a>
                      </>
                    )}
                    {selectedContact.email && (
                      <a
                        href={`mailto:${encodeURIComponent(selectedContact.email)}`}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-sky-300/20 bg-sky-400/10 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-400/20"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        Email
                      </a>
                    )}
                  </div>
                  {isSavingStatus && (
                    <p className="flex items-center gap-2 text-xs text-[#E6ECEB]/55">
                      <Check className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                      Saving status…
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function DetailField({
  label,
  value,
  prominent = false,
}: {
  label: string;
  value: string;
  prominent?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-3.5 ${prominent ? 'border-[#C5B378]/30 bg-[#C5B378]/[0.07]' : 'border-white/[0.07] bg-white/[0.025]'}`}>
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#D8C78E]/80">{label}</p>
      <p className={`mt-1.5 text-sm ${prominent ? 'font-semibold text-[#F4E9C0]' : 'text-white'}`}>
        {value}
      </p>
    </div>
  );
}
