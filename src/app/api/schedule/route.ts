import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { isAuthorizedAdmin } from '@/src/server/adminAuth';
import { syncCalendarEntryToContact } from '@/src/server/contactsStore';
import { recordContactMetrics, type ContactMetricOutcome } from '@/src/server/contactMetrics';
import {
  removeCalendarEntryOnServer,
  upsertCalendarEntryOnServer,
} from '@/src/server/studioStore';
import { CalendarDayEntry } from '@/src/types/studio';

export async function PUT(request: Request) {
  try {
    if (!(await isAuthorizedAdmin())) {
      return NextResponse.json(
        { error: 'Unauthorized. Studio staff authentication required.' },
        { status: 401 }
      );
    }

    const entry = (await request.json()) as CalendarDayEntry;
    if (
      !entry.date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) ||
      (entry.endDate !== undefined &&
        entry.endDate !== '' &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(entry.endDate) || entry.endDate < entry.date)) ||
      !entry.title?.trim() ||
      !entry.eventType?.trim() ||
      !entry.venue?.trim() ||
      !entry.phone?.trim()
    ) {
      return NextResponse.json(
        { error: 'Date, schedule title, event category, venue, and phone number are required.' },
        { status: 400 }
      );
    }
    const normalizedEntry = {
      ...entry,
      id: entry.id || `cal-${randomUUID()}`,
    };
    const state = await upsertCalendarEntryOnServer(normalizedEntry);
    let contactSyncWarning: string | undefined;
    let contactSyncOutcome: ContactMetricOutcome = 'success';
    const contactSyncStartedAt = performance.now();
    try {
      await syncCalendarEntryToContact(normalizedEntry);
    } catch (error) {
      contactSyncOutcome = 'error';
      contactSyncWarning =
        'The calendar entry was saved, but syncing it to Contacts failed. Please review the Contacts dashboard.';
      console.error('Calendar entry saved but contact sync failed:', error);
    } finally {
      recordContactMetrics('calendar_sync', contactSyncStartedAt, contactSyncOutcome);
    }

    return NextResponse.json({
      ...state,
      ...(contactSyncWarning ? { contactSyncWarning } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update schedule';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!(await isAuthorizedAdmin())) {
      return NextResponse.json(
        { error: 'Unauthorized. Studio staff authentication required.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const entryId = searchParams.get('id') || undefined;
    if (!date) {
      return NextResponse.json({ error: 'Query param "date" is required.' }, { status: 400 });
    }
    const state = await removeCalendarEntryOnServer(date, entryId);
    return NextResponse.json(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to remove schedule entry';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
