-- Retire header-based owner login, including requests from older deployments.
-- Existing Google accounts and their sessions are unaffected.
DELETE FROM public.sessions WHERE user_id LIKE 'owner:%';
ALTER TABLE public.users ADD CONSTRAINT users_no_legacy_owner CHECK (id NOT LIKE 'owner:%');
ALTER TABLE public.users ADD CONSTRAINT users_google_admin_only CHECK (role <> 'admin' OR id LIKE 'supabase:%');
ALTER TABLE public.sessions ADD CONSTRAINT sessions_no_legacy_owner CHECK (user_id NOT LIKE 'owner:%');
