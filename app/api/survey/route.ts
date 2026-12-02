import { randomBytes } from 'node:crypto';
import { Service, AppError, originCheck } from '../../../lib/service';
import { runtimeBindings } from '../../../lib/runtime-env';
import { currentUser } from '../../../lib/supabase-auth';
import {
  surveyAdmin,
  surveyCsv,
  surveyHash,
  surveySubmitted,
  submitSurvey,
} from '../../../lib/survey';
import { SURVEY_VERSION } from '../../../lib/survey-options';
export const dynamic = 'force-dynamic';
async function handle(req: Request) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  try {
    const s = new Service(runtimeBindings());
    const url = new URL(req.url);
    if (req.method === 'GET' && url.searchParams.has('admin')) {
      const user = s.require(await currentUser(req, s, headers));
      if (url.searchParams.get('format') === 'csv') {
        const csv = await surveyCsv(s, user);
        headers.set('Content-Type', 'text/csv; charset=utf-8');
        headers.set(
          'Content-Disposition',
          `attachment; filename="bantusiap-survei-${SURVEY_VERSION}.csv"`,
        );
        return new Response(csv, { headers });
      }
      const offset = Number(url.searchParams.get('offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
        throw new AppError(400, 'Halaman tidak valid.');
      return Response.json(await surveyAdmin(s, user, offset), { headers });
    }
    let token = req.headers
      .get('cookie')
      ?.match(/(?:^|;\s*)bd_survey=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (req.method === 'POST') {
      originCheck(req);
      if (!token)
        throw new AppError(
          400,
          'Muat ulang formulir agar sesi survei aktif. Izinkan cookie untuk mengirim jawaban.',
        );
      if (Number(req.headers.get('content-length') || 0) > 8000)
        throw new AppError(413, 'Permintaan terlalu besar.');
      const raw = await req.text();
      if (raw.length > 8000)
        throw new AppError(413, 'Permintaan terlalu besar.');
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new AppError(400, 'Data tidak valid.');
      }
      if (!data || Array.isArray(data) || typeof data !== 'object')
        throw new AppError(400, 'Data tidak valid.');
      const hash = surveyHash(token);
      await s.rate('survey:' + hash, 10, 600000);
      // Vercel overwrites this header. Store only a date-scoped hash for abuse prevention.
      const ip = req.headers.get('x-vercel-forwarded-for');
      if (ip)
        await s.rate(
          'survey-ip:' + surveyHash(new Date().toISOString().slice(0, 10) + ip),
          100,
          3600000,
        );
      return Response.json(await submitSurvey(s, hash, data), { headers });
    }
    if (!token) {
      token = randomBytes(32).toString('hex');
      headers.append(
        'Set-Cookie',
        `bd_survey=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${url.protocol === 'https:' ? '; Secure' : ''}`,
      );
    }
    return Response.json(
      {
        version: SURVEY_VERSION,
        submitted: await surveySubmitted(s, surveyHash(token)),
      },
      { headers },
    );
  } catch (e) {
    if (!(e instanceof AppError))
      console.error(
        'survey_request_failed',
        e instanceof Error ? e.name : 'UnknownError',
      );
    return Response.json(
      {
        error:
          e instanceof AppError
            ? e.message
            : 'Survei belum dapat diproses. Jawaban tetap ada di formulir; silakan coba lagi.',
      },
      { status: e instanceof AppError ? e.status : 500, headers },
    );
  }
}
export const GET = handle;
export const POST = handle;
