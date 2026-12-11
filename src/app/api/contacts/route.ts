import { NextResponse } from 'next/server';
import { isAuthorizedAdmin } from '@/src/server/adminAuth';
import {
  ContactsUnavailableError,
  isContactStatus,
  isValidContactDate,
  listContacts,
} from '@/src/server/contactsStore';
import { recordContactMetrics, type ContactMetricOutcome } from '@/src/server/contactMetrics';

export const dynamic = 'force-dynamic';

function parsePositiveInteger(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : null;
}

export async function GET(request: Request) {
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

    const params = new URL(request.url).searchParams;
    const page = parsePositiveInteger(params.get('page'), 1, 100000);
    const pageSize = parsePositiveInteger(params.get('pageSize'), 12, 50);
    const search = (params.get('search') || '').trim();
    const event = (params.get('event') || '').trim();
    const statusValue = params.get('status') || '';
    const fromDate = params.get('fromDate') || '';
    const toDate = params.get('toDate') || '';
    const periodValue = params.get('period') || '';

    if (
      page === null ||
      pageSize === null ||
      search.length > 120 ||
      event.length > 120 ||
      (statusValue && !isContactStatus(statusValue)) ||
      (fromDate && !isValidContactDate(fromDate)) ||
      (toDate && !isValidContactDate(toDate)) ||
      (fromDate && toDate && fromDate > toDate) ||
      !['', 'all', 'upcoming', 'past'].includes(periodValue)
    ) {
      outcome = 'invalid_request';
      return NextResponse.json({ error: 'Invalid contacts filter.' }, { status: 400 });
    }

    const result = await listContacts(
      {
        search: search || undefined,
        event: event || undefined,
        status: statusValue && isContactStatus(statusValue) ? statusValue : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        period:
          periodValue === 'upcoming' || periodValue === 'past'
            ? periodValue
            : undefined,
      },
      page,
      pageSize
    );

    outcome = 'success';
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Failed to load admin contacts:', error);
    const status = error instanceof ContactsUnavailableError ? 503 : 500;
    return NextResponse.json(
      { error: status === 503 ? error.message : 'Failed to load contacts.' },
      { status }
    );
  } finally {
    recordContactMetrics('list', startedAt, outcome);
  }
}
