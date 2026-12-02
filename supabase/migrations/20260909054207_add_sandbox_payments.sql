create table public.payments (
  id text primary key,
  job_id text not null unique references public.jobs(id),
  payer text not null references public.users(id),
  worker text not null references public.users(id),
  provider text not null default 'sandbox' check (provider in ('sandbox', 'midtrans', 'xendit')),
  mode text not null default 'sandbox' check (mode in ('sandbox', 'live')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'settled', 'failed', 'cancelled')),
  amount integer not null check (amount >= 1000),
  platform_fee integer not null check (platform_fee >= 0),
  total integer not null check (total = amount + platform_fee),
  reference text not null unique,
  created bigint not null,
  paid_at bigint,
  settled_at bigint
);

create index payments_status on public.payments(status, created);
create index payments_payer on public.payments(payer);
create index payments_worker on public.payments(worker);

alter table public.payments enable row level security;
revoke all on table public.payments from anon, authenticated;
create policy deny_direct_access on public.payments
  for all
  using (false)
  with check (false);
