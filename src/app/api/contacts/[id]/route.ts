import { NextResponse } from 'next/server';
import { isAuthorizedAdmin } from '@/src/server/adminAuth';
import { ContactsUnavailableError, getContactById } from '@/src/server/contactsStore';
import { recordContactMetrics, type ContactMetricOutcome } from '@/src/server/contactMetrics';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    if (!id.trim() || id.length > 128) {
      outcome = 'invalid_request';
      return NextResponse.json({ error: 'Invalid contact ID.' }, { status: 400 });
    }

    const contact = await getContactById(id);
    if (!contact) {
      outcome = 'not_found';
      return NextResponse.json({ error: 'Contact not found.' }, { status: 404 });
    }

    outcome = 'success';
    return NextResponse.json({ contact }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Failed to load admin contact details:', error);
    const status = error instanceof ContactsUnavailableError ? 503 : 500;
    return NextResponse.json(
      { error: status === 503 ? error.message : 'Failed to load contact details.' },
      { status }
    );
  } finally {
    recordContactMetrics('detail', startedAt, outcome);
  }
}
