create table public.users (
  id text primary key,
  phone text unique,
  platform_id text unique,
  name text not null,
  area text not null default '',
  bio text not null default '',
  skills text not null default '',
  role text not null default 'member' check (role in ('member', 'admin')),
  verification text not null default 'unverified' check (verification in ('unverified', 'pending', 'verified', 'rejected')),
  verification_note text not null default '',
  suspended integer not null default 0 check (suspended in (0, 1)),
  created bigint not null
);

create table public.sessions (
  hash text primary key,
  user_id text not null references public.users(id),
  expires bigint not null
);
create index sessions_user on public.sessions(user_id);

create table public.challenges (
  hash text primary key,
  phone text not null,
  expires bigint not null,
  attempts integer not null default 0,
  used integer not null default 0 check (used in (0, 1))
);

create table public.rates (
  key text primary key,
  count integer not null,
  expires bigint not null
);

create table public.jobs (
  id text primary key,
  owner text not null references public.users(id),
  worker text references public.users(id),
  title text not null,
  description text not null,
  category text not null,
  area text not null,
  address text not null,
  lat double precision,
  lng double precision,
  schedule text not null,
  budget integer not null,
  price integer,
  status text not null default 'open' check (status in ('open', 'agreed', 'working', 'submitted', 'completed', 'cancelled')),
  payment text not null default 'unpaid' check (payment in ('unpaid', 'declared', 'received')),
  transition text not null,
  created bigint not null
);
create index jobs_status_category on public.jobs(status, category);
create index jobs_owner on public.jobs(owner);
create index jobs_worker on public.jobs(worker);

create table public.offers (
  id text primary key,
  job_id text not null references public.jobs(id),
  worker text not null references public.users(id),
  price integer not null,
  message text not null,
  created bigint not null,
  unique(job_id, worker)
);
create index offers_worker on public.offers(worker);

create table public.messages (
  id text primary key,
  offer_id text not null references public.offers(id),
  sender text not null references public.users(id),
  body text not null,
  created bigint not null
);
create index messages_offer on public.messages(offer_id, created);

create table public.events (
  id text primary key,
  job_id text not null references public.jobs(id),
  actor text not null references public.users(id),
  action text not null,
  note text not null default '',
  created bigint not null
);
create index events_job on public.events(job_id, created);

create table public.reviews (
  id text primary key,
  job_id text not null references public.jobs(id),
  author text not null references public.users(id),
  target text not null references public.users(id),
  rating integer not null check (rating between 1 and 5),
  body text not null,
  created bigint not null,
  unique(job_id, author)
);
create index reviews_target on public.reviews(target);

create table public.reports (
  id text primary key,
  job_id text not null references public.jobs(id),
  author text not null references public.users(id),
  reason text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text not null default '',
  created bigint not null
);
create index reports_status on public.reports(status);

create table public.admin_log (
  id text primary key,
  actor text not null references public.users(id),
  target text not null,
  action text not null,
  note text not null,
  created bigint not null
);

alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.challenges enable row level security;
alter table public.rates enable row level security;
alter table public.jobs enable row level security;
alter table public.offers enable row level security;
alter table public.messages enable row level security;
alter table public.events enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.admin_log enable row level security;

revoke all on table public.users, public.sessions, public.challenges, public.rates,
  public.jobs, public.offers, public.messages, public.events, public.reviews,
  public.reports, public.admin_log from anon, authenticated;

