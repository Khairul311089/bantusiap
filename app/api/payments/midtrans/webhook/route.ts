import { createHash, timingSafeEqual } from 'node:crypto';
import { runtimeBindings } from '../../../../../lib/runtime-env';
import { Service, type Bindings } from '../../../../../lib/service';
import {
  providerStatus,
  recordProviderStatus,
} from '../../../../../lib/payment-status';

export const runtime = 'nodejs';

function signature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  key: string,
) {
  return createHash('sha512')
    .update(orderId + statusCode + grossAmount + key)
    .digest('hex');
}

function sameSignature(actual: string, expected: string) {
  const a = Buffer.from(actual.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function field(payload: Record<string, unknown>, key: string) {
  const value = payload[key];
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : '';
}

export async function POST(req: Request) {
  const env = runtimeBindings() as Bindings;
  const key = env.MIDTRANS_SERVER_KEY?.trim();
  if (!key)
    return Response.json(
      { error: 'Midtrans belum diaktifkan.' },
      { status: 503 },
    );

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Payload tidak valid.' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    return Response.json({ error: 'Payload tidak valid.' }, { status: 400 });
  const orderId = field(payload, 'order_id');
  const statusCode = field(payload, 'status_code');
  const grossAmount = field(payload, 'gross_amount');
  const actual = field(payload, 'signature_key');
  if (!orderId || !statusCode || !grossAmount || !actual)
    return Response.json(
      { error: 'Data notifikasi tidak lengkap.' },
      { status: 400 },
    );
  if (!sameSignature(actual, signature(orderId, statusCode, grossAmount, key)))
    return Response.json(
      { error: 'Tanda tangan tidak valid.' },
      { status: 401 },
    );

  const service = new Service(env);
  const payment = await service.one(
    "SELECT total FROM payments WHERE reference=? AND provider='midtrans'",
    orderId,
  );
  if (!payment) return Response.json({ received: true });
  if (
    !Number.isFinite(Number(grossAmount)) ||
    Number(grossAmount) !== Number(payment.total)
  )
    return Response.json(
      { error: 'Jumlah pembayaran tidak sesuai.' },
      { status: 400 },
    );
  await recordProviderStatus(
    service,
    orderId,
    Number(payment.total),
    providerStatus(payload),
  );
  return Response.json({ received: true });
}
