import { Types } from 'mongoose';
import {
  CONTACT_STATUSES,
  type AdminContactRecord,
  type ContactStatus,
  type ContactsListResponse,
  type ContactsStats,
  type BookingRequest,
  type CalendarDayEntry,
} from '@/src/types/studio';
import {
  getBookingModel,
  getCalendarScheduleModel,
  getContactsCollection,
  getContactsCollectionForWrite,
} from '@/src/server/mongodb';

type ContactsCollection = NonNullable<Awaited<ReturnType<typeof getContactsCollectionForWrite>>>;
type ContactFilter = Parameters<ContactsCollection['find']>[0];
type ContactDocument = Record<string, unknown>;

const CONTACT_NAME_FIELDS = ['name', 'customerName', 'clientName', 'fullName', 'contactName'];
const CONTACT_PHONE_FIELDS = ['phone', 'phoneNumber', 'mobile', 'mobileNumber', 'whatsapp'];
const CONTACT_EMAIL_FIELDS = ['email', 'emailAddress'];
const CONTACT_EVENT_FIELDS = ['bookedEvent', 'eventName', 'event', 'eventType'];
const CONTACT_DATE_FIELDS = ['eventDate', 'preferredDate', 'bookingDate', 'date'];
const CONTACT_STATUS_FIELDS = ['status', 'bookingStatus', 'enquiryStatus'];
const STUDIO_TIME_ZONE = 'Asia/Kolkata';
const CANCELLATION_STATUSES = ['Cancelled', 'Canceled', 'Declined'].map(
  (status) => new RegExp(`^${status}$`, 'i')
);

export class ContactsUnavailableError extends Error {
  constructor() {
    super('MongoDB contacts storage is unavailable.');
    this.name = 'ContactsUnavailableError';
  }
}

export class CalendarScheduleUnavailableError extends Error {
  constructor() {
    super('MongoDB calendar schedule is unavailable.');
    this.name = 'CalendarScheduleUnavailableError';
  }
}

export interface CalendarContactsImportResult {
  imported: number;
  alreadyExists: number;
  skipped: number;
  total: number;
}

export interface ContactListFilters {
  search?: string;
  event?: string;
  status?: ContactStatus;
  fromDate?: string;
  toDate?: string;
  period?: 'upcoming' | 'past';
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fieldMatch(fields: string[], value: unknown): ContactFilter {
  return {
    $or: fields.map((field) => ({ [field]: value })),
  };
}

function nextDate(date: string) {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

function getStudioDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: STUDIO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    date: `${values.year}-${values.month}-${values.day}`,
  };
}

function notCancelledCondition(): ContactFilter {
  return {
    $nor: CONTACT_STATUS_FIELDS.map(
      (field) => ({ [field]: { $in: CANCELLATION_STATUSES } })
    ),
  };
}

function dateRangeCondition(fromDate?: string, toExclusive?: string): ContactFilter {
  const stringRange: Record<string, string> = {};
  const dateRange: Record<string, Date> = {};
  if (fromDate) {
    stringRange.$gte = fromDate;
    dateRange.$gte = new Date(`${fromDate}T00:00:00.000Z`);
  }
  if (toExclusive) {
    stringRange.$lt = toExclusive;
    dateRange.$lt = new Date(`${toExclusive}T00:00:00.000Z`);
  }

  return {
    $or: CONTACT_DATE_FIELDS.flatMap((field) => [
      { [field]: stringRange },
      { [field]: dateRange },
    ]),
  };
}

function statusAliases(status: ContactStatus): string[] {
  switch (status) {
    case 'New Enquiry':
      return ['New Enquiry', 'New', 'Pending', 'Pending Enquiry', 'Pending Inquiry'];
    case 'Contacted':
      return ['Contacted', 'In Discussion', 'Acknowledged'];
    case 'Confirmed':
      return ['Confirmed'];
    case 'Completed':
      return ['Completed', 'Delivered'];
    case 'Cancelled':
      return ['Cancelled', 'Canceled', 'Declined'];
  }
}

function statusCondition(status: ContactStatus): ContactFilter {
  const aliases = statusAliases(status).map(
    (alias) => new RegExp(`^${escapeRegex(alias)}$`, 'i')
  );
  return {
    $or: CONTACT_STATUS_FIELDS.map(
      (field) => ({ [field]: { $in: aliases } })
    ),
  };
}

function buildContactQuery(filters: ContactListFilters = {}): ContactFilter {
  const conditions: ContactFilter[] = [];
  if (filters.search) {
    const search = new RegExp(escapeRegex(filters.search), 'i');
    conditions.push({
      $or: [
        ...CONTACT_NAME_FIELDS,
        ...CONTACT_PHONE_FIELDS,
        ...CONTACT_EMAIL_FIELDS,
      ].map((field) => ({ [field]: search })),
    });
  }
  if (filters.event) {
    conditions.push(
      fieldMatch(
        CONTACT_EVENT_FIELDS,
        new RegExp(`^${escapeRegex(filters.event)}$`, 'i')
      )
    );
  }
  if (filters.status) {
    conditions.push(statusCondition(filters.status));
  }
  if (filters.fromDate || filters.toDate) {
    conditions.push(
      dateRangeCondition(
        filters.fromDate,
        filters.toDate ? nextDate(filters.toDate) : undefined
      )
    );
  }
  if (filters.period === 'upcoming') {
    conditions.push(dateRangeCondition(getStudioDateParts().date));
    conditions.push(notCancelledCondition());
  } else if (filters.period === 'past') {
    conditions.push(dateRangeCondition(undefined, getStudioDateParts().date));
  }

  if (conditions.length === 0) return {};
  return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

function valueAsString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (value && typeof value === 'object' && 'toString' in value) {
    const rendered = String(value);
    return rendered === '[object Object]' ? '' : rendered;
  }
  return '';
}

function firstString(record: ContactDocument, keys: string[]): string {
  for (const key of keys) {
    const value = valueAsString(record[key]);
    if (value) return value;
  }
  return '';
}

function eventDateAsString(value: unknown): string {
  const rendered = valueAsString(value);
  if (!rendered) return '';
  const dateOnly = rendered.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (dateOnly) return dateOnly;
  const parsed = new Date(rendered);
  return Number.isNaN(parsed.getTime()) ? rendered : parsed.toISOString().slice(0, 10);
}

function statusAsContactStatus(value: unknown): ContactStatus {
  const status = valueAsString(value).toLowerCase().replace(/[_-]+/g, ' ').trim();
  if (status.includes('cancel') || status === 'declined') return 'Cancelled';
  if (status.includes('complete') || status === 'delivered') return 'Completed';
  if (status.includes('confirm')) return 'Confirmed';
  if (
    status.includes('contact') ||
    status.includes('discussion') ||
    status.includes('acknowledged')
  ) {
    return 'Contacted';
  }
  return 'New Enquiry';
}

function stringsFromArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        const record = item as Record<string, unknown>;
        return valueAsString(record.name || record.label || record.serviceName);
      }
      return '';
    })
    .filter(Boolean);
}

function normalizeContact(record: ContactDocument): AdminContactRecord {
  const fallbackName = [
    firstString(record, ['firstName']),
    firstString(record, ['lastName']),
  ]
    .filter(Boolean)
    .join(' ');
  const rawId = valueAsString(record._id || record.contactId || record.id || record.bookingId);
  const rawDate = CONTACT_DATE_FIELDS.map((field) => record[field]).find(Boolean);
  const createdAt =
    firstString(record, ['createdAt', 'created_at', 'submittedAt', 'createdOn']) ||
    (record.source !== 'calendar_import' &&
    record._id &&
    typeof record._id === 'object' &&
    'getTimestamp' in record._id &&
    typeof record._id.getTimestamp === 'function'
      ? record._id.getTimestamp().toISOString()
      : '');
  const quotedAmount = Number(record.quotedAmount ?? record.totalAmount ?? record.amount);

  return {
    id: rawId,
    bookingId: firstString(record, ['bookingId', 'bookingRequestId']),
    name:
      firstString(record, CONTACT_NAME_FIELDS) ||
      fallbackName ||
      'Unnamed contact',
    phone: firstString(record, CONTACT_PHONE_FIELDS),
    email: firstString(record, CONTACT_EMAIL_FIELDS),
    bookedEvent: firstString(record, CONTACT_EVENT_FIELDS),
    eventDate: eventDateAsString(rawDate),
    eventSubtype: firstString(record, ['eventSubtype', 'subtype', 'eventSubType']),
    status: statusAsContactStatus(
      firstString(record, CONTACT_STATUS_FIELDS)
    ),
    createdAt,
    venue: firstString(record, ['venue', 'location']),
    message: firstString(record, [
      'message',
      'notes',
      'additionalRequirements',
      'requirements',
      'comments',
    ]),
    packageName: firstString(record, ['packageName', 'selectedPackage']),
    quotedAmount:
      Number.isFinite(quotedAmount) && quotedAmount > 0 ? quotedAmount : undefined,
    eventTime: firstString(record, ['eventTime', 'eventStartTime', 'time']),
    endDate: eventDateAsString(record.endDate || record.eventEndDate),
    requestedServices: stringsFromArray(record.requestedServices),
  };
}

async function requireContactsCollection(): Promise<ContactsCollection> {
  const collection = await getContactsCollection();
  if (!collection) throw new ContactsUnavailableError();
  return collection;
}

async function requireContactsCollectionForWrite(): Promise<ContactsCollection> {
  const collection = await getContactsCollectionForWrite();
  if (!collection) throw new ContactsUnavailableError();
  return collection;
}

export async function listContacts(
  filters: ContactListFilters,
  page: number,
  pageSize: number
): Promise<ContactsListResponse> {
  const collection = await requireContactsCollection();
  const query = buildContactQuery(filters);
  const total = await collection.countDocuments(query);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const records = await collection
    .find(query)
    .sort({ createdAt: -1, _id: -1 })
    .skip((currentPage - 1) * pageSize)
    .limit(pageSize)
    .toArray();

  return {
    contacts: records.map(normalizeContact),
    page: currentPage,
    pageSize,
    total,
    totalPages,
  };
}

export async function getContactById(id: string): Promise<AdminContactRecord | null> {
  const collection = await requireContactsCollection();
  const clauses: ContactFilter[] = [
    { id },
    { contactId: id },
    { bookingId: id },
  ];
  if (Types.ObjectId.isValid(id)) {
    clauses.unshift({ _id: new Types.ObjectId(id) });
  }
  const record = await collection.findOne({ $or: clauses });
  return record ? normalizeContact(record) : null;
}

export async function updateContactStatus(
  id: string,
  status: ContactStatus
): Promise<AdminContactRecord | null> {
  const collection = await requireContactsCollection();
  const clauses: ContactFilter[] = [
    { id },
    { contactId: id },
    { bookingId: id },
  ];
  if (Types.ObjectId.isValid(id)) {
    clauses.unshift({ _id: new Types.ObjectId(id) });
  }
  const filter: ContactFilter = { $or: clauses };
  const update = await collection.updateOne(filter, {
    $set: { status, updatedAt: new Date().toISOString() },
  });
  if (update.matchedCount === 0) return null;
  const record = await collection.findOne(filter);
  return record ? normalizeContact(record) : null;
}

export async function getContactStats(): Promise<ContactsStats> {
  const collection = await requireContactsCollection();
  const now = new Date();
  const studioDate = getStudioDateParts(now);
  const today = studioDate.date;
  const monthStart = new Date(Date.UTC(studioDate.year, studioDate.month - 1, 1))
    .toISOString()
    .slice(0, 10);
  const nextMonthStart = new Date(Date.UTC(studioDate.year, studioDate.month, 1))
    .toISOString()
    .slice(0, 10);
  const [totalContacts, upcomingEvents, thisMonthsEvents, pendingEnquiries, eventValues] =
    await Promise.all([
      collection.countDocuments({}),
      collection.countDocuments({
        $and: [dateRangeCondition(today), notCancelledCondition()],
      }),
      collection.countDocuments({
        $and: [
          dateRangeCondition(monthStart, nextMonthStart),
          notCancelledCondition(),
        ],
      }),
      collection.countDocuments(statusCondition('New Enquiry')),
      Promise.all(
        CONTACT_EVENT_FIELDS.map((field) => collection.distinct(field))
      ),
    ]);

  const eventOptions = Array.from(
    new Set(
      eventValues
        .flat()
        .map(valueAsString)
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right))
    )
  );

  return {
    totalContacts,
    upcomingEvents,
    thisMonthsEvents,
    pendingEnquiries,
    eventOptions,
  };
}

export async function syncBookingToContact(booking: BookingRequest): Promise<void> {
  const collection = await requireContactsCollectionForWrite();
  const now = new Date().toISOString();
  const bookingStatus = statusAsContactStatus(booking.status);
  await collection.updateOne(
    { bookingId: booking.id },
    {
      $set: {
        bookingId: booking.id,
        name: booking.clientName,
        phone: booking.phone,
        email: booking.email || '',
        bookedEvent: booking.eventType,
        eventDate: booking.preferredDate,
        status: bookingStatus,
        venue: booking.venue,
        message: booking.notes,
        packageName: booking.packageName,
        quotedAmount: booking.quotedAmount,
        eventTime: booking.eventTime || '',
        endDate: booking.endDate || '',
        requestedServices: booking.requestedServices || [],
        updatedAt: now,
      },
      $setOnInsert: { createdAt: booking.createdAt || now },
    },
    { upsert: true }
  );
}

function isCustomerCalendarEntry(entry: CalendarDayEntry): boolean {
  const eventType = entry.eventType?.trim().toLowerCase() || '';
  const title = entry.title?.trim().toLowerCase() || '';
  return (
    (entry.status === 'Booked' || entry.status === 'Limited') &&
    eventType !== 'studio maintenance' &&
    eventType !== 'muhurtham rush' &&
    !title.includes('maintenance') &&
    Boolean(entry.phone?.trim() || entry.clientName?.trim())
  );
}

function buildCalendarContactRecord(
  entry: CalendarDayEntry,
  source: 'calendar' | 'calendar_import',
  linkedBooking?: { email: string; createdAt: string }
) {
  const rawEntry = entry as CalendarDayEntry & ContactDocument;
  const title = firstString(rawEntry, ['title']);
  const createdAt =
    linkedBooking?.createdAt ||
    firstString(rawEntry, ['createdAt']) ||
    (rawEntry._id &&
    typeof rawEntry._id === 'object' &&
    'getTimestamp' in rawEntry._id &&
    typeof rawEntry._id.getTimestamp === 'function'
      ? rawEntry._id.getTimestamp().toISOString()
      : '');

  return {
    ...(entry.bookingId ? { bookingId: entry.bookingId } : {}),
    name: firstString(rawEntry, ['clientName']) || title || 'Unnamed contact',
    phone: firstString(rawEntry, ['phone']),
    email: linkedBooking?.email || '',
    bookedEvent: firstString(rawEntry, ['eventType']) || 'Event',
    eventDate: firstString(rawEntry, ['date']),
    eventSubtype: firstString(rawEntry, ['eventSubtype', 'subtype']),
    status: entry.status === 'Booked' ? 'Confirmed' : 'Contacted',
    ...(createdAt ? { createdAt } : {}),
    venue: firstString(rawEntry, ['venue']),
    message: firstString(rawEntry, ['notes']),
    packageName: firstString(rawEntry, ['packageName']),
    quotedAmount: entry.totalPackageAmount || entry.totalAmount || 0,
    eventTime: firstString(rawEntry, ['time']),
    endDate: firstString(rawEntry, ['endDate']),
    requestedServices: Array.isArray(entry.requestedServices) ? entry.requestedServices : [],
    source,
  };
}

function calendarContactIdentity(entry: CalendarDayEntry): ContactFilter {
  return entry.bookingId
    ? {
        $or: [
          { bookingId: entry.bookingId },
          { calendarEntryId: entry.id },
        ],
      }
    : { calendarEntryId: entry.id };
}

async function saveCalendarContact(
  contacts: ContactsCollection,
  entry: CalendarDayEntry,
  source: 'calendar' | 'calendar_import',
  linkedBooking?: { email: string; createdAt: string }
) {
  if (!entry.id || !isCustomerCalendarEntry(entry)) return null;

  const result = await contacts.updateOne(
    calendarContactIdentity(entry),
    {
      $set: { calendarEntryId: entry.id },
      $setOnInsert: buildCalendarContactRecord(entry, source, linkedBooking),
    },
    { upsert: true }
  );
  return result.upsertedCount > 0;
}

export async function syncCalendarEntryToContact(entry: CalendarDayEntry): Promise<void> {
  if (!entry.id || !isCustomerCalendarEntry(entry)) return;
  const [contacts, bookingModel] = await Promise.all([
    requireContactsCollectionForWrite(),
    getBookingModel(),
  ]);
  const booking = entry.bookingId && bookingModel
    ? await bookingModel
        .findOne({ id: entry.bookingId })
        .select('email createdAt')
        .lean()
        .exec()
    : null;

  await saveCalendarContact(
    contacts,
    entry,
    'calendar',
    booking
      ? { email: booking.email || '', createdAt: booking.createdAt || '' }
      : undefined
  );
}

export async function importCalendarContacts(): Promise<CalendarContactsImportResult> {
  const [contacts, schedule, bookingModel] = await Promise.all([
    requireContactsCollectionForWrite(),
    getCalendarScheduleModel(),
    getBookingModel(),
  ]);
  if (!schedule) throw new CalendarScheduleUnavailableError();

  const entries = await schedule
    .find({ status: { $in: ['Booked', 'Limited'] } })
    .lean()
    .exec();
  const bookingIds = Array.from(
    new Set(entries.map((entry) => entry.bookingId).filter((id): id is string => Boolean(id)))
  );
  const linkedBookings =
    bookingModel && bookingIds.length
      ? await bookingModel
          .find({ id: { $in: bookingIds } })
          .select('id email createdAt')
          .lean()
          .exec()
      : [];
  const bookingById = new Map(
    linkedBookings.map((booking) => [
      booking.id,
      { email: booking.email || '', createdAt: booking.createdAt || '' },
    ])
  );

  let imported = 0;
  let alreadyExists = 0;
  let skipped = 0;

  for (const entry of entries) {
    const calendarEntry = entry as CalendarDayEntry;
    const linkedBooking = calendarEntry.bookingId
      ? bookingById.get(calendarEntry.bookingId)
      : undefined;
    const result = await saveCalendarContact(
      contacts,
      calendarEntry,
      'calendar_import',
      linkedBooking
    );
    if (result === null) skipped += 1;
    else if (result) imported += 1;
    else alreadyExists += 1;
  }

  return { imported, alreadyExists, skipped, total: entries.length };
}

export function isContactStatus(value: string): value is ContactStatus {
  return (CONTACT_STATUSES as readonly string[]).includes(value);
}

export function isValidContactDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
