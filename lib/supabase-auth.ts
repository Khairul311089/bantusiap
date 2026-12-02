import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from '@supabase/ssr';
import { AppError, Service, type Bindings } from './service';

export function googleReady(env: Bindings) {
  return !!(
    env.SUPABASE_URL &&
    env.SUPABASE_PUBLISHABLE_KEY &&
    env.GOOGLE_AUTH_ENABLED === 'true'
  );
}
export function authClient(
  req: Request,
  env: Bindings,
  responseHeaders: Headers,
) {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY)
    throw new AppError(503, 'Login Google belum terhubung ke Supabase.');
  const jar = new Map(
    parseCookieHeader(req.headers.get('cookie') || '').map((c) => [
      c.name,
      c.value || '',
    ]),
  );
  return createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: {
      httpOnly: true,
      secure: new URL(req.url).protocol === 'https:',
      sameSite: 'lax',
      path: '/',
    },
    cookies: {
      getAll() {
        return [...jar].map(([name, value]) => ({ name, value }));
      },
      setAll(cookies, cacheHeaders) {
        for (const { name, value, options } of cookies) {
          jar.set(name, value);
          responseHeaders.append(
            'Set-Cookie',
            serializeCookieHeader(name, value, {
              ...options,
              httpOnly: true,
              secure: new URL(req.url).protocol === 'https:',
              sameSite: 'lax',
            }),
          );
        }
        for (const [key, value] of Object.entries(cacheHeaders || {}))
          responseHeaders.set(key, value);
        responseHeaders.set('Cache-Control', 'no-store');
      },
    },
  });
}
export async function currentUser(
  req: Request,
  s: Service,
  responseHeaders: Headers,
) {
  const user = await s.user(req);
  if (!user || !user.id.startsWith('supabase:')) return user;

  // The application session is the durable, HttpOnly session used by the
  // API. Supabase's browser cookie can be rotated or omitted by privacy
  // focused browsers after OAuth, so it must not make an otherwise valid
  // application session look anonymous on the next POST.
  const client = authClient(req, s.env, responseHeaders);
  const { data, error } = await client.auth.getUser();
  if (!error && data.user && user.id !== 'supabase:' + data.user.id)
    return null;
  return !error && data.user?.email
    ? s.syncGoogleRole(user, data.user.email)
    : user;
}
