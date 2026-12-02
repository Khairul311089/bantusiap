alter table public.users
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists availability text not null default 'offline',
  add column if not exists location_updated bigint,
  add column if not exists service_radius integer not null default 10;

alter table public.users
  drop constraint if exists users_availability_check;

alter table public.users
  add constraint users_availability_check
  check (availability in ('offline', 'available', 'busy'));

alter table public.users
  drop constraint if exists users_service_radius_check;

alter table public.users
  add constraint users_service_radius_check
  check (service_radius between 1 and 50);

create index if not exists users_available_location
  on public.users (availability, location_updated);

comment on column public.users.latitude is
  'Private last-known latitude used only for nearby matching.';
comment on column public.users.longitude is
  'Private last-known longitude used only for nearby matching.';
comment on column public.users.location_updated is
  'Epoch milliseconds of the last opt-in location heartbeat.';
