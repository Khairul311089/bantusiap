import type { Service } from './service';

export function providerStatus(payload: Record<string, unknown>) {
  if (
    payload.transaction_status === 'settlement' ||
    (payload.transaction_status === 'capture' &&
      payload.fraud_status === 'accept')
  )
    return 'paid';
  if (
    ['deny', 'cancel', 'expire', 'failure'].includes(
      String(payload.transaction_status),
    )
  )
    return 'failed';
  return 'pending';
}

// Conditional writes, rather than a status read followed by an unconditional
// update, make duplicate/out-of-order notifications unable to regress payment.
export async function recordProviderStatus(
  service: Service,
  reference: string,
  total: number,
  next: string,
) {
  const token = crypto.randomUUID();
  const time = Date.now();
  await service.env.DB.batch([
    service.q(
      "UPDATE payments SET status=?,paid_at=COALESCE(paid_at,?) WHERE reference=? AND provider='midtrans' AND total=? AND (status='pending' OR (status='failed' AND ?='paid'))",
      next,
      next === 'paid' ? time : null,
      reference,
      total,
      next,
    ),
    service.q(
      "UPDATE jobs SET transition=?,payment='declared' WHERE status='completed' AND payment='unpaid' AND EXISTS(SELECT 1 FROM payments p WHERE p.job_id=jobs.id AND p.reference=? AND p.provider='midtrans' AND p.total=? AND p.status='paid')",
      token,
      reference,
      total,
    ),
    service.q(
      "INSERT INTO events(id,job_id,actor,action,note,created) SELECT ?,id,owner,'payment-paid','Pembayaran diterima penyedia; penerimaan oleh mentor masih perlu dikonfirmasi.',? FROM jobs WHERE transition=?",
      token,
      time,
      token,
    ),
  ]);
}
