import { NextResponse } from 'next/server';
import { isAuthorizedAdmin } from '@/src/server/adminAuth';
import {
  ContactsUnavailableError,
  isContactStatus,
  updateContactStatus,
} from '@/src/server/contactsStore';
import { recordContactMetrics, type ContactMetricOutcome } from '@/src/server/contactMetrics';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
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

    const payload: unknown = await request.json();
    const status =
      payload && typeof payload === 'object' && 'status' in payload
        ? payload.status
        : undefined;
    if (typeof status !== 'string' || !isContactStatus(status)) {
      outcome = 'invalid_request';
      return NextResponse.json({ error: 'Invalid contact status.' }, { status: 400 });
    }

    const contact = await updateContactStatus(id, status);
    if (!contact) {
      outcome = 'not_found';
      return NextResponse.json({ error: 'Contact not found.' }, { status: 404 });
    }

    outcome = 'success';
    return NextResponse.json({ contact });
  } catch (error) {
    console.error('Failed to update admin contact status:', error);
    const unavailable = error instanceof ContactsUnavailableError;
    outcome = error instanceof SyntaxError ? 'invalid_request' : outcome;
    return NextResponse.json(
      {
        error: unavailable
          ? error.message
          : error instanceof SyntaxError
            ? 'Invalid JSON body.'
            : 'Failed to update contact status.',
      },
      { status: unavailable ? 503 : error instanceof SyntaxError ? 400 : 500 }
    );
  } finally {
    recordContactMetrics('status_update', startedAt, outcome);
  }
}
