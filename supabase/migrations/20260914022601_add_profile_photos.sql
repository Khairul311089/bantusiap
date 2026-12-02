-- Small, normalized profile photos are stored separately from profile queries.
-- Only the application server may write; the image route publishes opted-in photos.
CREATE TABLE public.user_avatars (
  user_id text PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  image_data text NOT NULL CHECK (length(image_data) BETWEEN 4 AND 349528),
  revision text NOT NULL CHECK (length(revision) = 36),
  updated bigint NOT NULL
);
ALTER TABLE public.user_avatars ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_avatars FROM PUBLIC, anon, authenticated;
CREATE POLICY deny_direct_access ON public.user_avatars
  FOR ALL TO public USING (false) WITH CHECK (false);
