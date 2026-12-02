import { createHash, randomUUID } from 'node:crypto';
import { AppError, type Service, type User } from './service.ts';
import {
  SURVEY_FIELDS,
  SURVEY_KEYS,
  SURVEY_VERSION,
  surveyLabel,
  type SurveySummary,
  type SurveyRow,
} from './survey-options.ts';

export const surveyHash = (token: string) =>
  createHash('sha256')
    .update(`survey:${SURVEY_VERSION}:${token}`)
    .digest('hex');
export async function surveySubmitted(s: Service, hash: string) {
  return Boolean(
    await s.one(
      'SELECT id FROM survey_responses WHERE version=? AND respondent_hash=?',
      SURVEY_VERSION,
      hash,
    ),
  );
}
export async function submitSurvey(
  s: Service,
  hash: string,
  data: Record<string, unknown>,
) {
  if (data.version !== SURVEY_VERSION || data.accepted !== true)
    throw new AppError(
      400,
      'Setujui penggunaan jawaban untuk perbaikan BantuSiap.',
    );
  if (data.website) throw new AppError(400, 'Formulir tidak valid.');
  const answers = SURVEY_KEYS.map((key) => {
    const value = data[key];
    if (
      typeof value !== 'string' ||
      !Object.hasOwn(SURVEY_FIELDS[key].options, value)
    )
      throw new AppError(400, `Lengkapi pilihan: ${SURVEY_FIELDS[key].label}`);
    return value;
  });
  const comment = data.comment ?? '';
  if (typeof comment !== 'string' || comment.trim().length > 1000)
    throw new AppError(400, 'Masukan maksimal 1.000 karakter.');
  await s
    .q(
      `INSERT INTO survey_responses(id,version,respondent_hash,background,goal,experience,ease,usefulness,intent,barrier,comment,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(version,respondent_hash) DO NOTHING`,
      randomUUID(),
      SURVEY_VERSION,
      hash,
      ...answers,
      comment.trim(),
      Date.now(),
    )
    .run();
  return { ok: true, submitted: true };
}
const fields =
  'id,background,goal,experience,ease,usefulness,intent,barrier,comment,created';
export async function surveyAdmin(s: Service, user: User, offset = 0) {
  s.admin(user);
  const row = await s.one(
    `SELECT COUNT(*) AS total,AVG(CASE WHEN ease>0 THEN ease * 1.0 END) AS ease,COUNT(CASE WHEN ease>0 THEN 1 END) AS ease_count,AVG(CASE WHEN usefulness>0 THEN usefulness * 1.0 END) AS usefulness,COUNT(CASE WHEN usefulness>0 THEN 1 END) AS usefulness_count FROM survey_responses WHERE version=?`,
    SURVEY_VERSION,
  );
  const groups = {} as SurveySummary['groups'];
  for (const field of ['background', 'goal', 'intent', 'barrier'] as const) {
    groups[field] = (
      await s.all(
        `SELECT ${field} AS value,COUNT(*) AS count FROM survey_responses WHERE version=? GROUP BY ${field} ORDER BY COUNT(*) DESC,${field}`,
        SURVEY_VERSION,
      )
    ).map((r) => ({ value: String(r.value), count: Number(r.count) }));
  }
  const responses = (
    await s.all(
      `SELECT ${fields} FROM survey_responses WHERE version=? ORDER BY created DESC,id DESC LIMIT 50 OFFSET ?`,
      SURVEY_VERSION,
      offset,
    )
  ).map((r) => ({
    ...r,
    ease: String(r.ease),
    usefulness: String(r.usefulness),
    created: Number(r.created),
  }));
  const summary: SurveySummary = {
    total: Number(row?.total || 0),
    ease: row?.ease == null ? null : Number(row.ease),
    easeCount: Number(row?.ease_count || 0),
    usefulness: row?.usefulness == null ? null : Number(row.usefulness),
    usefulnessCount: Number(row?.usefulness_count || 0),
    groups,
  };
  return { summary, responses: responses as SurveyRow[], offset, limit: 50 };
}
export function csvCell(value: string | number | null | undefined) {
  let text = String(value ?? '');
  if (/^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export async function surveyCsv(s: Service, user: User) {
  s.admin(user);
  const rows = await s.all(
    `SELECT ${fields} FROM survey_responses WHERE version=? ORDER BY created DESC,id DESC LIMIT 5000`,
    SURVEY_VERSION,
  );
  return (
    '\uFEFF' +
    [
      [
        'ID jawaban',
        'Waktu UTC',
        ...SURVEY_KEYS.map((key) => SURVEY_FIELDS[key].label),
        'Saran',
      ],
      ...rows.map((row) => [
        row.id,
        new Date(Number(row.created)).toISOString(),
        ...SURVEY_KEYS.map((key) => surveyLabel(key, String(row[key]))),
        row.comment,
      ]),
    ]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n')
  );
}
