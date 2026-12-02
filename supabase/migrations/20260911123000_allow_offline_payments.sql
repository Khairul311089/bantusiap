alter table public.payments
  drop constraint if exists payments_provider_check;

alter table public.payments
  add constraint payments_provider_check
  check (provider in ('sandbox', 'midtrans', 'xendit', 'cash', 'transfer'));

alter table public.payments
  drop constraint if exists payments_mode_check;

alter table public.payments
  add constraint payments_mode_check
  check (mode in ('sandbox', 'live', 'offline'));
