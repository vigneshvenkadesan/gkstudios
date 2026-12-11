import { NextResponse } from 'next/server';
import { isAuthorizedAdmin } from '@/src/server/adminAuth';
import { ContactsUnavailableError, getContactStats } from '@/src/server/contactsStore';
import { recordContactMetrics, type ContactMetricOutcome } from '@/src/server/contactMetrics';

export const dynamic = 'force-dynamic';

export async function GET() {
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

    const stats = await getContactStats();
    outcome = 'success';
    return NextResponse.json(stats, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Failed to load admin contact statistics:', error);
    const status = error instanceof ContactsUnavailableError ? 503 : 500;
    return NextResponse.json(
      { error: status === 503 ? error.message : 'Failed to load contact statistics.' },
      { status }
    );
  } finally {
    recordContactMetrics('stats', startedAt, outcome);
  }
}
