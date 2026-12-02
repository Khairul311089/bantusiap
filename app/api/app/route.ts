import { runtimeBindings } from '../../../lib/runtime-env';
import { authorizeParticipationMutation } from '../../../lib/participation';
import { Service, AppError, originCheck } from '../../../lib/service';
import {
  authClient,
  currentUser,
  googleReady,
} from '../../../lib/supabase-auth';
export const dynamic = 'force-dynamic';
const responseHeaders = () =>
  new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Request-Id': crypto.randomUUID(),
  });
function error(e: unknown, headers: Headers) {
  if (e instanceof AppError)
    return Response.json({ error: e.message }, { status: e.status, headers });
  const details =
    typeof e === 'object' && e !== null
      ? {
          name: e instanceof Error ? e.name : 'unknown',
          code: 'code' in e ? String(e.code) : undefined,
          errno: 'errno' in e ? String(e.errno) : undefined,
          causeCode:
            'cause' in e &&
            typeof e.cause === 'object' &&
            e.cause !== null &&
            'code' in e.cause
              ? String(e.cause.code)
              : undefined,
        }
      : { name: 'unknown' };
  console.error(
    'BantuSiap request failed',
    JSON.stringify({ ...details, requestId: headers.get('X-Request-Id') }),
  );
  return Response.json(
    {
      error: 'Layanan belum dapat memproses permintaan. Coba lagi nanti.',
      requestId: headers.get('X-Request-Id'),
    },
    { status: 500, headers },
  );
}
export async function GET(req: Request) {
  const headers = responseHeaders();
  try {
    const s = new Service(runtimeBindings());
    const result = await s.get(
      new URL(req.url),
      await currentUser(req, s, headers),
    );
    return Response.json(
      { ...result, googleReady: googleReady(s.env) },
      { headers },
    );
  } catch (e) {
    return error(e, headers);
  }
}
export async function POST(req: Request) {
  const headers = responseHeaders();
  try {
    originCheck(req);
    if (Number(req.headers.get('content-length')) > 20000)
      throw new AppError(413, 'Permintaan terlalu besar.');
    const raw = await req.text();
    if (raw.length > 20000)
      throw new AppError(413, 'Permintaan terlalu besar.');
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new AppError(400, 'Data tidak valid.');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new AppError(400, 'Data tidak valid.');
    if (data.action === 'admin-login') {
      throw new AppError(
        410,
        'Gunakan login Google untuk masuk sebagai pengelola.',
      );
    }
    const s = new Service(runtimeBindings());
    if (data.action === 'logout') {
      const r = await s.auth('logout', {}, req, null);
      if (r!.cookie) headers.append('Set-Cookie', r!.cookie);
      if (s.env.SUPABASE_URL && s.env.SUPABASE_PUBLISHABLE_KEY) {
        const client = authClient(req, s.env, headers);
        const result = await client.auth.signOut({ scope: 'local' });
        if (result.error) {
          return Response.json(
            {
              ok: true,
              warning:
                'Sesi aplikasi sudah keluar. Sesi penyedia belum dapat dicabut; coba keluar lagi sebelum menggunakan perangkat bersama.',
            },
            { headers },
          );
        }
      }
      return Response.json({ ok: true }, { headers });
    }
    if (data.action === 'otp-start' || data.action === 'otp-check')
      throw new AppError(410, 'Gunakan login Google.');
    const user = s.require(await currentUser(req, s, headers));
    await authorizeParticipationMutation(s, user, data);
    const result = await s.mutate(data.action, data, user);
    return Response.json({ ok: true, ...result }, { headers });
  } catch (e) {
    return error(e, headers);
  }
}
