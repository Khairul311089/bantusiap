CREATE TABLE legal_consents (user_id TEXT NOT NULL REFERENCES users(id), version TEXT NOT NULL, document_hash TEXT NOT NULL, document_text TEXT NOT NULL, signed_name TEXT NOT NULL, accepted_at BIGINT NOT NULL, PRIMARY KEY(user_id,version));
CREATE TABLE registration_consents (token_hash TEXT PRIMARY KEY, version TEXT NOT NULL, accepted_at BIGINT NOT NULL, expires BIGINT NOT NULL);
CREATE TABLE verification_appointments (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), requested_at BIGINT NOT NULL, scheduled_at BIGINT, method TEXT NOT NULL CHECK(method IN ('meet','call')), note TEXT NOT NULL, admin_note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status IN ('requested','confirmed','completed','cancelled')), created BIGINT NOT NULL, updated BIGINT NOT NULL);
CREATE UNIQUE INDEX one_active_appointment ON verification_appointments(user_id) WHERE status IN ('requested','confirmed');
CREATE INDEX appointments_queue ON verification_appointments(status,created);
CREATE TABLE job_agreements (job_id TEXT PRIMARY KEY REFERENCES jobs(id), owner_id TEXT NOT NULL REFERENCES users(id), worker_id TEXT NOT NULL REFERENCES users(id), document_hash TEXT NOT NULL, document_text TEXT NOT NULL, version TEXT NOT NULL, created BIGINT NOT NULL);
CREATE TABLE agreement_signatures (job_id TEXT NOT NULL REFERENCES job_agreements(job_id), user_id TEXT NOT NULL REFERENCES users(id), document_hash TEXT NOT NULL, signed_name TEXT NOT NULL, accepted_at BIGINT NOT NULL, PRIMARY KEY(job_id,user_id));
CREATE TABLE support_records (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), wallet TEXT NOT NULL CHECK(wallet IN ('DANA','OVO')), amount BIGINT NOT NULL CHECK(amount>0), reference TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('reported','confirmed','rejected')), admin_note TEXT NOT NULL DEFAULT '', reviewed_by TEXT REFERENCES users(id), reviewed_at BIGINT, created BIGINT NOT NULL, UNIQUE(wallet,reference));
CREATE INDEX support_queue ON support_records(status,created);

ALTER TABLE public.legal_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legal_consents FROM anon, authenticated;

ALTER TABLE public.registration_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_consents FROM anon, authenticated;

ALTER TABLE public.verification_appointments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.verification_appointments FROM anon, authenticated;

ALTER TABLE public.job_agreements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_agreements FROM anon, authenticated;

ALTER TABLE public.agreement_signatures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agreement_signatures FROM anon, authenticated;

ALTER TABLE public.support_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_records FROM anon, authenticated;

CREATE INDEX appointments_user ON verification_appointments(user_id,created);
CREATE INDEX agreements_owner ON job_agreements(owner_id);
CREATE INDEX agreements_worker ON job_agreements(worker_id);
CREATE INDEX signatures_user ON agreement_signatures(user_id);
CREATE INDEX support_user ON support_records(user_id,created);
CREATE INDEX support_reviewer ON support_records(reviewed_by);
CREATE INDEX registration_expiry ON registration_consents(expires);
