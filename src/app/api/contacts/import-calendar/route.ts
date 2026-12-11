import { NextResponse } from 'next/server';
import { isAuthorizedAdmin } from '@/src/server/adminAuth';
import {
  CalendarScheduleUnavailableError,
  ContactsUnavailableError,
  importCalendarContacts,
} from '@/src/server/contactsStore';
import { recordContactMetrics, type ContactMetricOutcome } from '@/src/server/contactMetrics';

export const dynamic = 'force-dynamic';

export async function POST() {
  const startedAt = performance.now();
  let outcome: ContactMetricOutcome = 'error';

  try {
    if (!(await isAuthorizedAdmin())) {
      outcome = 'unauthorized';
      return NextResponse.json(
        { error: 'Unauthorized. Studio staff authentication required.' },
        { status: 401 }
      );
    }

    const result = await importCalendarContacts();
    outcome = 'success';
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Failed to import calendar bookings into Contacts:', error);
    const unavailable =
      error instanceof ContactsUnavailableError ||
      error instanceof CalendarScheduleUnavailableError;
    return NextResponse.json(
      {
        error: unavailable
          ? error.message
          : 'Failed to import calendar bookings into Contacts.',
      },
      { status: unavailable ? 503 : 500 }
    );
  } finally {
    recordContactMetrics('calendar_import', startedAt, outcome);
  }
}
