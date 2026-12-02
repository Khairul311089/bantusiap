import { Service, AppError, originCheck } from '../../../lib/service';
import { runtimeBindings } from '../../../lib/runtime-env';
import { currentUser } from '../../../lib/supabase-auth';
import {
  readParticipation,
  participationAction,
} from '../../../lib/participation';
export const dynamic = 'force-dynamic';
async function handle(req: Request) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  try {
    const s = new Service(runtimeBindings()),
      u = s.require(await currentUser(req, s, headers));
    if (req.method === 'POST') {
      originCheck(req);
      const raw = await req.text();
      if (raw.length > 10000)
        throw new AppError(413, 'Permintaan terlalu besar.');
      let d;
      try {
        d = JSON.parse(raw);
      } catch {
        throw new AppError(400, 'Data tidak valid.');
      }
      if (!d || Array.isArray(d) || typeof d !== 'object')
        throw new AppError(400, 'Data tidak valid.');
      await participationAction(s, u, d);
      return Response.json({ ok: true }, { headers });
    }
    return Response.json(await readParticipation(s, u, new URL(req.url)), {
      headers,
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof AppError
            ? e.message
            : 'Layanan belum dapat memproses. Coba kembali.',
      },
      { status: e instanceof AppError ? e.status : 500, headers },
    );
  }
}
export const GET = handle;
export const POST = handle;
