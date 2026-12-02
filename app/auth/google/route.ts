import { authClient, googleReady } from '../../../lib/supabase-auth';
import { runtimeBindings } from '../../../lib/runtime-env';
import { Service } from '../../../lib/service';
import { TERMS_VERSION } from '../../../lib/terms';
import { hashDocument } from '../../../lib/participation';
import { randomBytes } from 'node:crypto';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  return Response.redirect(new URL('/?auth_error=consent', req.url), 303);
}
export async function POST(req: Request) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const env = runtimeBindings();
  if (!googleReady(env)) {
    headers.set('Location', '/?auth_error=setup');
    return new Response(null, { status: 303, headers });
  }
  try {
    const origin = req.headers.get('origin');
    if (origin !== new URL(req.url).origin) throw new Error('origin');
    if (Number(req.headers.get('content-length')) > 4096)
      throw new Error('size');
    const form = await req.formData();
    if (
      form.get('accepted') !== 'yes' ||
      form.get('adult') !== 'yes' ||
      form.get('version') !== TERMS_VERSION
    ) {
      headers.set('Location', '/?auth_error=consent');
      return new Response(null, { status: 303, headers });
    }
    const s = new Service(env),
      token = randomBytes(32).toString('hex'),
      t = Date.now();
    await s.q('DELETE FROM registration_consents WHERE expires<?', t).run();
    await s
      .q(
        'INSERT INTO registration_consents(token_hash,version,accepted_at,expires) VALUES (?,?,?,?)',
        hashDocument(token),
        TERMS_VERSION,
        t,
        t + 15 * 60000,
      )
      .run();
    headers.append(
      'Set-Cookie',
      `bd_registration=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=900${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`,
    );
    const client = authClient(req, env, headers);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: new URL('/auth/google/callback', req.url).href,
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error || !data.url) throw new Error('oauth');
    headers.set('Location', data.url);
    return new Response(null, { status: 303, headers });
  } catch {
    headers.set('Location', '/?auth_error=start');
    return new Response(null, { status: 303, headers });
  }
}
