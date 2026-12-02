CREATE TABLE survey_responses (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  respondent_hash TEXT NOT NULL,
  background TEXT NOT NULL CHECK(background IN ('student','community','business','other')),
  goal TEXT NOT NULL CHECK(goal IN ('work','help','both','explore')),
  experience TEXT NOT NULL CHECK(experience IN ('not_yet','browse','tried','completed')),
  ease INTEGER NOT NULL CHECK(ease BETWEEN 0 AND 5),
  usefulness INTEGER NOT NULL CHECK(usefulness BETWEEN 0 AND 5),
  intent TEXT NOT NULL CHECK(intent IN ('yes','maybe','no')),
  barrier TEXT NOT NULL CHECK(barrier IN ('none','not_yet','login','profile','location','verification','jobs','agreement','payment','other')),
  comment TEXT NOT NULL DEFAULT '' CHECK(length(comment)<=1000),
  created BIGINT NOT NULL,
  UNIQUE(version,respondent_hash)
);
CREATE INDEX survey_responses_created ON survey_responses(version,created DESC,id DESC);

ALTER TABLE public.survey_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.survey_responses FROM anon, authenticated;

