import { metric } from '@vercel/functions';

export type ContactMetricOutcome =
  | 'success'
  | 'error'
  | 'unauthorized'
  | 'invalid_request'
  | 'not_found';

export type ContactMetricOperation =
  | 'list'
  | 'detail'
  | 'status_update'
  | 'stats'
  | 'booking_sync'
  | 'calendar_sync'
  | 'calendar_import';

export function recordContactMetrics(
  operation: ContactMetricOperation,
  startedAt: number,
  outcome: ContactMetricOutcome
) {
  metric(`contacts.${operation}.requests`, 1, { outcome });
  metric(`contacts.${operation}.duration_ms`, performance.now() - startedAt, { outcome });
}
