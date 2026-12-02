import sharp from 'sharp';
import { AppError, Service, type User } from './service.ts';

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_STORED_BYTES = 256 * 1024;
const types = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function readPhoto(req: Request) {
  if (!types.has(req.headers.get('content-type')?.split(';')[0] || ''))
    throw new AppError(415, 'Pilih foto JPG, PNG, atau WebP.');
  if (Number(req.headers.get('content-length')) > MAX_PHOTO_BYTES)
    throw new AppError(
      413,
      'Ukuran foto maksimal 2 MB. Pilih foto yang lebih kecil.',
    );
  const reader = req.body?.getReader();
  if (!reader) throw new AppError(400, 'Pilih foto terlebih dahulu.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_PHOTO_BYTES) {
        await reader.cancel();
        throw new AppError(
          413,
          'Ukuran foto maksimal 2 MB. Pilih foto yang lebih kecil.',
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) throw new AppError(400, 'Foto kosong. Pilih foto lain.');
  return Buffer.concat(chunks);
}

export async function preparePhoto(input: Uint8Array) {
  try {
    // Decode and re-encode on the server: filenames and declared MIME types
    // are not trusted. A new JPEG also strips EXIF/GPS and other metadata.
    const photo = sharp(input, {
      limitInputPixels: 25_000_000,
      failOn: 'warning',
    });
    const metadata = await photo.metadata();
    if (
      !['jpeg', 'png', 'webp'].includes(metadata.format || '') ||
      (metadata.pages || 1) > 1
    )
      throw new Error('Unsupported image');
    const output = await photo
      .rotate()
      .resize(512, 512, { fit: 'cover', position: 'centre' })
      .flatten({ background: '#f4f7f4' })
      .jpeg({ quality: 82 })
      .toBuffer();
    if (output.length > MAX_STORED_BYTES) throw new Error('Image too large');
    return output;
  } catch {
    throw new AppError(
      400,
      'Foto tidak dapat dibaca. Gunakan JPG, PNG, atau WebP biasa, bukan animasi, lalu coba lagi.',
    );
  }
}

function photoError(error: unknown, headers: Headers) {
  if (error instanceof AppError)
    return Response.json(
      { error: error.message },
      { status: error.status, headers },
    );
  const code = (error as { code?: string })?.code;
  console.error('BantuSiap photo request failed', code || 'unknown');
  return Response.json(
    {
      error:
        'Foto belum dapat disimpan. Foto sebelumnya tetap tersedia. Coba lagi nanti.',
    },
    { status: 503, headers },
  );
}

export type PhotoAuthenticate = (
  req: Request,
  s: Service,
  headers: Headers,
) => Promise<User | null>;

export async function writeAvatar(
  req: Request,
  s: Service,
  authenticate: PhotoAuthenticate,
) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin)
      throw new AppError(403, 'Permintaan harus berasal dari aplikasi ini.');
    if (!['POST', 'DELETE'].includes(req.method))
      throw new AppError(405, 'Tindakan tidak didukung.');
    const user = s.require(await authenticate(req, s, headers));
    if (user.suspended)
      throw new AppError(403, 'Akun dinonaktifkan. Hubungi pengelola.');
    await s.rate('photo:' + user.id, 12, 10 * 60 * 1000);
    if (req.method === 'DELETE') {
      await s.q('DELETE FROM user_avatars WHERE user_id=?', user.id).run();
      return Response.json({ ok: true, avatar_version: null }, { headers });
    }
    const image = await preparePhoto(await readPhoto(req));
    const revision = crypto.randomUUID();
    // One row per account; replacement is atomic, with no orphaned files.
    const saved = await s
      .q(
        `INSERT INTO user_avatars(user_id,image_data,revision,updated)
       SELECT id,?,?,? FROM users WHERE id=? AND suspended=0
       ON CONFLICT(user_id) DO UPDATE SET image_data=excluded.image_data,revision=excluded.revision,updated=excluded.updated`,
        image.toString('base64'),
        revision,
        Date.now(),
        user.id,
      )
      .run();
    if (!saved.meta.changes)
      throw new AppError(403, 'Akun tidak dapat memperbarui foto.');
    return Response.json({ ok: true, avatar_version: revision }, { headers });
  } catch (error) {
    return photoError(error, headers);
  }
}

export async function readAvatar(req: Request, s: Service) {
  const headers = new Headers({
    'Cache-Control': 'private, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  try {
    const url = new URL(req.url),
      userId = url.searchParams.get('user');
    if (!userId || userId.length > 200)
      throw new AppError(404, 'Foto tidak ditemukan.');
    const photo = await s.one(
      'SELECT a.image_data,a.revision FROM user_avatars a JOIN users u ON u.id=a.user_id WHERE a.user_id=? AND u.suspended=0',
      userId,
    );
    if (!photo) throw new AppError(404, 'Foto tidak ditemukan.');
    headers.set('ETag', '"' + photo.revision + '"');
    if (req.headers.get('if-none-match') === headers.get('ETag'))
      return new Response(null, { status: 304, headers });
    headers.set('Content-Type', 'image/jpeg');
    headers.set('Content-Disposition', 'inline; filename="foto-profil.jpg"');
    return new Response(Buffer.from(photo.image_data, 'base64'), { headers });
  } catch (error) {
    headers.set('Cache-Control', 'no-store');
    return photoError(error, headers);
  }
}
