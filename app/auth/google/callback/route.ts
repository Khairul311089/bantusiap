import { authClient } from '../../../../lib/supabase-auth';
import { Service } from '../../../../lib/service';
import { runtimeBindings } from '../../../../lib/runtime-env';
import { acceptConsent, hashDocument } from '../../../../lib/participation';
import { TERMS_VERSION } from '../../../../lib/terms';
import type { User } from '../../../../lib/service';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  try {
    const env = runtimeBindings();
    const url = new URL(req.url),
      code = url.searchParams.get('code');
    if (!code || url.searchParams.has('error')) throw new Error('code');
    const s = new Service(env);
    const proofToken =
      (req.headers.get('cookie') || '')
        .split(';')
        .map((x) => x.trim())
        .find((x) => x.startsWith('bd_registration='))
        ?.slice(16) || '';
    const proof = /^[a-f0-9]{64}$/.test(proofToken)
      ? await s.one(
          'DELETE FROM registration_consents WHERE token_hash=? AND version=? AND expires>? RETURNING accepted_at',
          hashDocument(proofToken),
          TERMS_VERSION,
          Date.now(),
        )
      : null;
    if (!proof) throw new Error('consent');
    headers.append(
      'Set-Cookie',
      'bd_registration=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
    );
    const client = authClient(req, env, headers);
    const flowId = url.searchParams.get('sb_flow_id');
    const { error } = await client.auth.exchangeCodeForSession(
      code,
      flowId ? { flowId } : undefined,
    );
    if (error) throw error;
    const result = await client.auth.getUser();
    if (result.error || !result.data.user) throw new Error('identity');
    const uid = await s.googleAccount(result.data.user);
    const account = await s.one('SELECT * FROM users WHERE id=?', uid);
    await acceptConsent(s, account as User, {
      accepted: true,
      adult: true,
      version: TERMS_VERSION,
    });
    headers.append('Set-Cookie', await s.newSession(uid, req));
    headers.set('Location', '/?signed_in=1');
  } catch {
    headers.set('Location', '/?auth_error=callback');
  }
  return new Response(null, { status: 303, headers });
}
