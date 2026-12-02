import { AppError, categories, type Service, type User } from './service.ts';

const pageSize = 20;
// A review contributes to reputation only for the two parties of a completed job.
const validReview = `j.status='completed' AND ((r.author=j.owner AND r.target=j.worker) OR (r.author=j.worker AND r.target=j.owner)) AND r.author<>r.target`;

export async function accountSummary(s: Service, userId: string) {
  const [jobs, reviews] = await Promise.all([
    s.one(
      `SELECT
      coalesce(sum(CASE WHEN status='completed' AND owner=? THEN 1 ELSE 0 END),0) requested_completed,
      coalesce(sum(CASE WHEN status='completed' AND worker=? THEN 1 ELSE 0 END),0) helped_completed,
      coalesce(sum(CASE WHEN status='completed' THEN 1 ELSE 0 END),0) completed,
      coalesce(sum(CASE WHEN status NOT IN ('completed','cancelled') THEN 1 ELSE 0 END),0) active,
      coalesce(sum(CASE WHEN status='completed' AND payment<>'received' AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.job_id=jobs.id AND p.mode='sandbox') THEN 1 ELSE 0 END),0) awaiting_payment
      FROM jobs WHERE owner=? OR worker=?`,
      userId,
      userId,
      userId,
      userId,
    ),
    s.one(
      `SELECT count(*) review_count,avg(r.rating) rating FROM reviews r JOIN jobs j ON j.id=r.job_id WHERE r.target=? AND ${validReview}`,
      userId,
    ),
  ]);
  return {
    requestedCompleted: Number(jobs?.requested_completed || 0),
    helpedCompleted: Number(jobs?.helped_completed || 0),
    completed: Number(jobs?.completed || 0),
    active: Number(jobs?.active || 0),
    awaitingPayment: Number(jobs?.awaiting_payment || 0),
    reviewCount: Number(reviews?.review_count || 0),
    rating: reviews?.rating == null ? null : Number(reviews.rating),
  };
}

export async function activityHistory(s: Service, url: URL, u: User) {
  const role = url.searchParams.get('role') || 'all';
  const state = url.searchParams.get('state') || 'all';
  if (
    !['all', 'owner', 'worker', 'offers'].includes(role) ||
    !['all', 'active', 'completed', 'cancelled'].includes(state)
  )
    throw new AppError(400, 'Filter riwayat tidak valid.');
  const args: (string | number)[] = [];
  let where: string;
  if (role === 'owner' || role === 'worker') {
    where = `j.${role}=?`;
    args.push(u.id);
  } else if (role === 'offers') {
    where =
      'j.owner<>? AND (j.worker IS NULL OR j.worker<>?) AND EXISTS (SELECT 1 FROM offers o WHERE o.job_id=j.id AND o.worker=?)';
    args.push(u.id, u.id, u.id);
  } else {
    where =
      '(j.owner=? OR j.worker=? OR EXISTS (SELECT 1 FROM offers o WHERE o.job_id=j.id AND o.worker=?))';
    args.push(u.id, u.id, u.id);
  }
  if (state === 'active')
    where += " AND j.status NOT IN ('completed','cancelled')";
  else if (state !== 'all') {
    where += ' AND j.status=?';
    args.push(state);
  }
  const cursor = url.searchParams.get('cursor');
  if (cursor) {
    try {
      if (cursor.length > 250) throw new Error();
      const c = JSON.parse(cursor);
      if (
        !Number.isSafeInteger(c.created) ||
        c.created < 0 ||
        typeof c.id !== 'string' ||
        !c.id.length ||
        c.id.length > 120
      )
        throw new Error();
      where += ' AND (j.created<? OR (j.created=? AND j.id<?))';
      args.push(c.created, c.created, c.id);
    } catch {
      throw new AppError(400, 'Halaman riwayat tidak valid. Muat dari awal.');
    }
  }
  const rows = await s.all(
    `SELECT j.id,j.title,j.category,j.status,j.owner,j.worker,j.price,j.budget,j.schedule,j.created,
    CASE WHEN j.owner=? OR j.worker=? THEN j.payment ELSE NULL END payment,
    CASE WHEN j.owner=? OR j.worker=? THEN (SELECT p.mode FROM payments p WHERE p.job_id=j.id) ELSE NULL END payment_mode,
    CASE WHEN j.owner=? THEN 'owner' WHEN j.worker=? THEN 'worker' ELSE 'offer' END my_role
    FROM jobs j WHERE ${where} ORDER BY j.created DESC,j.id DESC LIMIT ${pageSize + 1}`,
    u.id,
    u.id,
    u.id,
    u.id,
    u.id,
    u.id,
    ...args,
  );
  const items = rows.slice(0, pageSize);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > pageSize && last
        ? JSON.stringify({ created: Number(last.created), id: last.id })
        : null,
  };
}

export async function reputation(s: Service, userId: string) {
  const profile = await s.one(
    `SELECT id,name,area,skills,verification,
    (SELECT revision FROM user_avatars a WHERE a.user_id=users.id) avatar_version
    FROM users WHERE id=? AND suspended=0`,
    userId,
  );
  if (!profile) throw new AppError(404, 'Profil tidak tersedia.');
  const [summary, categoriesCompleted, ratings] = await Promise.all([
    accountSummary(s, userId),
    s.all(
      `SELECT category,count(*) total FROM jobs WHERE worker=? AND status='completed' GROUP BY category ORDER BY total DESC,category`,
      userId,
    ),
    s.all(
      `SELECT r.rating,count(*) total FROM reviews r JOIN jobs j ON j.id=r.job_id WHERE r.target=? AND ${validReview} GROUP BY r.rating ORDER BY r.rating DESC`,
      userId,
    ),
  ]);
  // Do not disclose another user's active jobs, payments, addresses, contact or job IDs.
  return {
    profile,
    summary: {
      helpedCompleted: summary.helpedCompleted,
      requestedCompleted: summary.requestedCompleted,
      rating: summary.rating,
      reviewCount: summary.reviewCount,
    },
    categories: categoriesCompleted,
    ratings,
  };
}

export async function repeatDraft(s: Service, jobId: string, u: User) {
  const job = await s.one(
    `SELECT title,description,category,area,budget,price FROM jobs WHERE id=? AND owner=? AND status='completed'`,
    jobId,
    u.id,
  );
  if (!job)
    throw new AppError(
      403,
      'Hanya peserta yang dapat mengulang kebutuhan yang sudah selesai.',
    );
  // This is a draft: a fresh schedule, address, consent and offer selection are required.
  return {
    draft: {
      title: job.title,
      description: job.description,
      category: job.category,
      area: job.area,
      budget: job.price || job.budget,
    },
  };
}

export async function experience(s: Service, jobId: string, u: User) {
  const job = await s.one(
    `SELECT owner,worker,category FROM jobs WHERE id=? AND status='completed' AND (owner=? OR worker=?)`,
    jobId,
    u.id,
    u.id,
  );
  if (!job)
    throw new AppError(
      403,
      'Pengalaman hanya dapat dibagikan oleh pihak yang menyelesaikan sesi latihan.',
    );
  const category = categories.includes(job.category)
    ? job.category.toLowerCase()
    : 'kebutuhan sehari-hari';
  return {
    text:
      job.owner === u.id
        ? `Kebutuhan ${category} saya selesai dengan bantuan warga melalui BantuSiap. Ada yang butuh bantuan, ada yang siap membantu.`
        : `Saya telah menyelesaikan bantuan ${category} melalui BantuSiap. Ada yang butuh bantuan, ada yang siap membantu.`,
  };
}
